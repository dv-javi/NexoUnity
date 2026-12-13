/// Nexo Unity sign-in, built on Clerk's Frontend API in native mode (`_is_native=1`),
/// the same mode Clerk's mobile SDKs use. Every request runs here in Rust: the Clerk
/// client token lives only in the macOS Keychain and the webview only ever sees the profile.
///
/// - Email: sign-in, sign-up with emailed code, password reset — all inside the app.
/// - GitHub / Google / Microsoft: the provider page opens in macOS's secure sign-in sheet
///   (ASWebAuthenticationSession, see `web_auth`), which returns to `nexounity://oauth-callback`.
use keyring::Entry;
use serde::Serialize;
use serde_json::Value;
use std::sync::Mutex;

const CLERK_FAPI: &str = match option_env!("NEXO_CLERK_FRONTEND_API") {
    Some(v) => v,
    None => "https://epic-bream-537.clerk.accounts.dev",
};
const SERVICE: &str = "com.nexoenvironment.harness";
const CLIENT_KEY: &str = "auth:clerk-client";
pub const CALLBACK_SCHEME: &str = "nexounity";
const OAUTH_REDIRECT: &str = "nexounity://oauth-callback";

/// Client token cache (mirrors the Keychain) and the multi-step flow waiting for a code.
static CLIENT_TOKEN: Mutex<Option<String>> = Mutex::new(None);
static PENDING: Mutex<Option<Pending>> = Mutex::new(None);

#[derive(Clone, Debug)]
enum Pending {
    SignUp(String),
    Reset(String),
}

#[derive(Debug, Serialize, Clone)]
pub struct AuthUser {
    pub id: String,
    pub email: Option<String>,
    pub name: Option<String>,
    pub avatar: Option<String>,
}

/// One step of a sign-in: done (user), waiting for an emailed code, or failed.
#[derive(Debug, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct AuthStep {
    pub user: Option<AuthUser>,
    pub needs_code: bool,
    pub error: Option<String>,
}

fn done(user: AuthUser) -> AuthStep {
    AuthStep { user: Some(user), ..Default::default() }
}
fn code_sent() -> AuthStep {
    AuthStep { needs_code: true, ..Default::default() }
}
fn fail(e: impl ToString) -> AuthStep {
    AuthStep { error: Some(e.to_string()), ..Default::default() }
}

// ── Frontend API transport ─────────────────────────────────────────────────

fn keychain() -> Option<Entry> {
    Entry::new(SERVICE, CLIENT_KEY).ok()
}

fn client_token() -> Option<String> {
    let mut cache = CLIENT_TOKEN.lock().ok()?;
    if cache.is_none() {
        *cache = keychain().and_then(|e| e.get_password().ok());
    }
    cache.clone()
}

fn set_client_token(token: Option<&str>) {
    if let Ok(mut cache) = CLIENT_TOKEN.lock() {
        *cache = token.map(str::to_string);
    }
    if let Some(entry) = keychain() {
        let _ = match token {
            Some(t) => entry.set_password(t),
            None => entry.delete_credential(),
        };
    }
}

/// Calls the Frontend API; returns `response` and keeps the rotated client token.
async fn fapi(method: reqwest::Method, path: &str, form: &[(&str, &str)]) -> anyhow::Result<Value> {
    let sep = if path.contains('?') { '&' } else { '?' };
    let url = format!("{CLERK_FAPI}{path}{sep}_is_native=1");
    let client = reqwest::Client::builder().timeout(std::time::Duration::from_secs(20)).build()?;
    let mut req = client.request(method.clone(), &url);
    if let Some(t) = client_token() {
        req = req.header("Authorization", t);
    }
    if method != reqwest::Method::GET {
        req = req.form(form);
    }
    let resp = req.send().await?;
    if let Some(t) = resp.headers().get("authorization").and_then(|v| v.to_str().ok()) {
        if !t.is_empty() && client_token().as_deref() != Some(t) {
            set_client_token(Some(t));
        }
    }
    let status = resp.status();
    let body: Value = resp.json().await.unwrap_or(Value::Null);
    if let Some(e) = body["errors"].as_array().and_then(|a| a.first()) {
        let msg = e["long_message"].as_str().or(e["message"].as_str()).unwrap_or("Error de Clerk");
        anyhow::bail!("{}", translate(e["code"].as_str().unwrap_or(""), msg));
    }
    if !status.is_success() {
        anyhow::bail!("Clerk respondió HTTP {}", status.as_u16());
    }
    Ok(body["response"].clone())
}

/// Spanish messages for the errors users actually hit; anything else passes through.
fn translate(code: &str, fallback: &str) -> String {
    match code {
        "form_password_incorrect" => "Contraseña incorrecta.".into(),
        "form_identifier_not_found" => "No existe una cuenta con ese correo.".into(),
        "form_identifier_exists" => "Ya existe una cuenta con ese correo. Inicia sesión.".into(),
        "form_password_pwned" => "Esa contraseña apareció en una filtración. Usa otra.".into(),
        "form_password_length_too_short" => "La contraseña es demasiado corta (mínimo 8 caracteres).".into(),
        "form_code_incorrect" => "El código no es correcto.".into(),
        "verification_expired" => "El código caducó. Pide uno nuevo.".into(),
        "form_param_format_invalid" => "Revisa el formato del correo.".into(),
        "too_many_requests" => "Demasiados intentos. Espera un momento.".into(),
        _ => fallback.to_string(),
    }
}

async fn post(path: &str, form: &[(&str, &str)]) -> anyhow::Result<Value> {
    fapi(reqwest::Method::POST, path, form).await
}

/// Reads the signed-in user of `session_id` (or the last active session) from the client.
async fn current_user(session_id: Option<&str>) -> anyhow::Result<Option<AuthUser>> {
    let client = fapi(reqwest::Method::GET, "/v1/client", &[]).await?;
    let wanted = session_id
        .map(str::to_string)
        .or_else(|| client["last_active_session_id"].as_str().map(str::to_string));
    let Some(wanted) = wanted else { return Ok(None) };
    let session = client["sessions"]
        .as_array()
        .and_then(|s| s.iter().find(|s| s["id"].as_str() == Some(wanted.as_str()) && s["status"] == "active"));
    Ok(session.map(|s| user_from(&s["user"])))
}

fn user_from(u: &Value) -> AuthUser {
    let primary = u["primary_email_address_id"].as_str();
    let email = u["email_addresses"]
        .as_array()
        .and_then(|a| a.iter().find(|e| e["id"].as_str() == primary).or(a.first()))
        .and_then(|e| e["email_address"].as_str())
        .map(str::to_string);
    let name = [u["first_name"].as_str(), u["last_name"].as_str()]
        .into_iter()
        .flatten()
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(" ");
    AuthUser {
        id: u["id"].as_str().unwrap_or_default().to_string(),
        email,
        name: (!name.is_empty()).then_some(name),
        avatar: u["image_url"].as_str().map(str::to_string),
    }
}

/// Turns a finished sign-in / sign-up response into the signed-in user.
async fn finish(resp: &Value) -> AuthStep {
    let Some(sid) = resp["created_session_id"].as_str() else {
        return fail(format!("Inicio de sesión incompleto ({})", resp["status"].as_str().unwrap_or("?")));
    };
    match current_user(Some(sid)).await {
        Ok(Some(u)) => {
            tracing::info!("Signed in");
            done(u)
        }
        Ok(None) => fail("Clerk no devolvió la sesión"),
        Err(e) => fail(e),
    }
}

fn set_pending(p: Option<Pending>) {
    if let Ok(mut g) = PENDING.lock() {
        *g = p;
    }
}

fn get_pending() -> Option<Pending> {
    PENDING.lock().ok().and_then(|g| g.clone())
}

// ── Commands ───────────────────────────────────────────────────────────────

/// The profile picture as a `data:` URL. The web view does not load it from Clerk directly,
/// so it is fetched here; only Clerk's image host is accepted.
#[tauri::command]
pub async fn auth_avatar(url: String) -> Option<String> {
    use base64::Engine;
    if !url.starts_with("https://img.clerk.com/") {
        return None;
    }
    let res = reqwest::get(&url).await.ok()?.error_for_status().ok()?;
    let mime = res.headers().get("content-type")?.to_str().ok()?.to_string();
    if !mime.starts_with("image/") {
        return None;
    }
    let bytes = res.bytes().await.ok()?;
    if bytes.len() > 2_000_000 {
        return None;
    }
    Some(format!("data:{mime};base64,{}", base64::engine::general_purpose::STANDARD.encode(bytes)))
}

#[tauri::command]
pub async fn auth_restore() -> AuthStep {
    if client_token().is_none() {
        return AuthStep::default();
    }
    match current_user(None).await {
        Ok(Some(u)) => done(u),
        Ok(None) => AuthStep::default(),
        Err(e) => {
            tracing::info!("Session restore failed: {e}");
            AuthStep::default()
        }
    }
}

#[tauri::command]
pub async fn auth_email_sign_in(email: String, password: String) -> AuthStep {
    set_pending(None);
    let resp = match post(
        "/v1/client/sign_ins",
        &[("identifier", email.trim()), ("password", password.as_str()), ("strategy", "password")],
    )
    .await
    {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    match resp["status"].as_str() {
        Some("complete") => finish(&resp).await,
        Some("needs_second_factor") => fail("Tu cuenta tiene verificación en dos pasos, que Nexo aún no admite."),
        other => fail(format!("No se pudo iniciar sesión ({})", other.unwrap_or("?"))),
    }
}

#[tauri::command]
pub async fn auth_email_sign_up(email: String, password: String, name: Option<String>) -> AuthStep {
    set_pending(None);
    let name = name.unwrap_or_default();
    let mut parts = name.trim().splitn(2, ' ');
    let first = parts.next().unwrap_or("").to_string();
    let last = parts.next().unwrap_or("").to_string();
    let mut form = vec![("email_address", email.trim()), ("password", password.as_str())];
    if !first.is_empty() {
        form.push(("first_name", first.as_str()));
    }
    if !last.is_empty() {
        form.push(("last_name", last.as_str()));
    }
    let resp = match post("/v1/client/sign_ups", &form).await {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    let Some(id) = resp["id"].as_str() else { return fail("Clerk no creó el registro") };
    if resp["status"] == "complete" {
        return finish(&resp).await;
    }
    if let Err(e) = post(&format!("/v1/client/sign_ups/{id}/prepare_verification"), &[("strategy", "email_code")]).await {
        return fail(e);
    }
    set_pending(Some(Pending::SignUp(id.to_string())));
    code_sent()
}

#[tauri::command]
pub async fn auth_reset_start(email: String) -> AuthStep {
    set_pending(None);
    let resp = match post("/v1/client/sign_ins", &[("identifier", email.trim())]).await {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    let Some(id) = resp["id"].as_str() else { return fail("Clerk no inició el restablecimiento") };
    let factor = resp["supported_first_factors"]
        .as_array()
        .and_then(|f| f.iter().find(|f| f["strategy"] == "reset_password_email_code"));
    let Some(email_id) = factor.and_then(|f| f["email_address_id"].as_str()) else {
        return fail("Esta cuenta no tiene contraseña: entra con GitHub, Google o Microsoft.");
    };
    if let Err(e) = post(
        &format!("/v1/client/sign_ins/{id}/prepare_first_factor"),
        &[("strategy", "reset_password_email_code"), ("email_address_id", email_id)],
    )
    .await
    {
        return fail(e);
    }
    set_pending(Some(Pending::Reset(id.to_string())));
    code_sent()
}

/// Completes the flow waiting for an emailed code. `new_password` is used by password reset.
#[tauri::command]
pub async fn auth_verify_code(code: String, new_password: Option<String>) -> AuthStep {
    let code = code.trim().to_string();
    match get_pending() {
        Some(Pending::SignUp(id)) => {
            match post(
                &format!("/v1/client/sign_ups/{id}/attempt_verification"),
                &[("strategy", "email_code"), ("code", code.as_str())],
            )
            .await
            {
                Ok(r) if r["status"] == "complete" => {
                    set_pending(None);
                    finish(&r).await
                }
                Ok(r) => fail(format!("Faltan datos para crear la cuenta: {}", r["missing_fields"])),
                Err(e) => fail(e),
            }
        }
        Some(Pending::Reset(id)) => {
            let Some(pw) = new_password.filter(|p| !p.is_empty()) else { return fail("Escribe la nueva contraseña") };
            let r = match post(
                &format!("/v1/client/sign_ins/{id}/attempt_first_factor"),
                &[("strategy", "reset_password_email_code"), ("code", code.as_str()), ("password", pw.as_str())],
            )
            .await
            {
                Ok(r) => r,
                Err(e) => return fail(e),
            };
            let r = if r["status"] == "needs_new_password" {
                match post(&format!("/v1/client/sign_ins/{id}/reset_password"), &[("password", pw.as_str())]).await {
                    Ok(r) => r,
                    Err(e) => return fail(e),
                }
            } else {
                r
            };
            if r["status"] == "complete" {
                set_pending(None);
                finish(&r).await
            } else {
                fail(format!("No se pudo cambiar la contraseña ({})", r["status"].as_str().unwrap_or("?")))
            }
        }
        None => fail("No hay ningún código pendiente. Empieza de nuevo."),
    }
}

#[tauri::command]
pub async fn auth_resend_code() -> AuthStep {
    let r = match get_pending() {
        Some(Pending::SignUp(id)) => {
            post(&format!("/v1/client/sign_ups/{id}/prepare_verification"), &[("strategy", "email_code")]).await
        }
        Some(Pending::Reset(_)) => return fail("Vuelve a pedir el restablecimiento para recibir otro código"),
        None => return fail("No hay ningún código pendiente"),
    };
    match r {
        Ok(_) => code_sent(),
        Err(e) => fail(e),
    }
}

/// GitHub / Google / Microsoft through macOS's secure sign-in sheet.
#[tauri::command]
pub async fn auth_oauth(app: tauri::AppHandle, provider: String) -> AuthStep {
    set_pending(None);
    let strategy = match provider.as_str() {
        "github" | "google" | "microsoft" => format!("oauth_{provider}"),
        _ => return fail("Proveedor no admitido"),
    };
    let resp = match post("/v1/client/sign_ins", &[("strategy", strategy.as_str()), ("redirect_url", OAUTH_REDIRECT)]).await {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    let (Some(id), Some(url)) = (
        resp["id"].as_str(),
        resp["first_factor_verification"]["external_verification_redirect_url"].as_str(),
    ) else {
        return fail("Clerk no devolvió la página del proveedor");
    };

    let callback = match super::web_auth::authenticate(&app, url, CALLBACK_SCHEME).await {
        Ok(Some(cb)) => cb,
        Ok(None) => return fail("Inicio de sesión cancelado"),
        Err(e) => return fail(e),
    };
    let nonce = reqwest::Url::parse(&callback)
        .ok()
        .and_then(|u| u.query_pairs().find(|(k, _)| k == "rotating_token_nonce").map(|(_, v)| v.into_owned()))
        .unwrap_or_default();

    let r = match fapi(reqwest::Method::GET, &format!("/v1/client/sign_ins/{id}?rotating_token_nonce={nonce}"), &[]).await {
        Ok(r) => r,
        Err(e) => return fail(e),
    };
    if r["status"] == "complete" {
        return finish(&r).await;
    }
    // First time with this provider: Clerk hands the verified identity over to a sign-up.
    if r["first_factor_verification"]["status"] == "transferable" {
        return match post("/v1/client/sign_ups", &[("transfer", "true")]).await {
            Ok(s) if s["status"] == "complete" => finish(&s).await,
            Ok(s) => fail(format!("Faltan datos para crear la cuenta: {}", s["missing_fields"])),
            Err(e) => fail(e),
        };
    }
    let err = r["first_factor_verification"]["error"]["long_message"]
        .as_str()
        .unwrap_or("El proveedor no completó el inicio de sesión");
    fail(err)
}

#[tauri::command]
pub async fn auth_sign_out() -> bool {
    set_pending(None);
    if client_token().is_some() {
        if let Err(e) = fapi(reqwest::Method::DELETE, "/v1/client", &[]).await {
            tracing::info!("Remote sign-out failed: {e}");
        }
    }
    set_client_token(None);
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn user_prefers_primary_email_and_joins_name() {
        let u = serde_json::json!({
            "id": "user_1", "first_name": "Ada", "last_name": "Lovelace", "image_url": "https://img.clerk.com/a",
            "primary_email_address_id": "e2",
            "email_addresses": [{"id": "e1", "email_address": "old@x.com"}, {"id": "e2", "email_address": "ada@x.com"}]
        });
        let user = user_from(&u);
        assert_eq!(user.email.as_deref(), Some("ada@x.com"));
        assert_eq!(user.name.as_deref(), Some("Ada Lovelace"));
    }

    #[test]
    fn known_errors_are_translated() {
        assert_eq!(translate("form_password_incorrect", "x"), "Contraseña incorrecta.");
        assert_eq!(translate("something_new", "raw"), "raw");
    }
}
