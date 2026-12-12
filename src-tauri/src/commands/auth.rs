/// Nexo Unity sign-in through Clerk, acting as an OAuth 2.0 / OIDC provider.
///
/// Flow (RFC 8252, native app): the system browser opens Clerk's hosted sign-in
/// (Google, Microsoft, email + password, verification and password reset all live there),
/// Clerk redirects to a loopback listener on 127.0.0.1, and the code is exchanged with PKCE.
/// The client is public: no secret ships in the app. Only the refresh token is kept,
/// in the macOS Keychain; the webview only ever sees the user's profile.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
use keyring::Entry;
use rand::{distributions::Alphanumeric, Rng};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tokio::io::{AsyncReadExt, AsyncWriteExt};

/// Public values from the Clerk dashboard (safe to ship). Build-time env vars override them.
const CLERK_FRONTEND_API: &str = match option_env!("NEXO_CLERK_FRONTEND_API") {
    Some(v) => v,
    None => "https://epic-bream-537.clerk.accounts.dev",
};
const CLERK_CLIENT_ID: &str = match option_env!("NEXO_CLERK_CLIENT_ID") {
    Some(v) => v,
    None => "Zycej7s5CCzW3Ke8",
};
/// Only for a confidential Clerk OAuth app. Injected at build time from a CI secret and
/// never committed; it still ends up inside the binary, so a Public + PKCE app is preferred.
const CLERK_CLIENT_SECRET: &str = match option_env!("NEXO_CLERK_CLIENT_SECRET") {
    Some(v) => v,
    None => "",
};

/// Must be registered verbatim as a redirect URI on the Clerk OAuth application.
const CALLBACK_PORT: u16 = 47913;
const SERVICE: &str = "com.nexoenvironment.harness";
const REFRESH_KEY: &str = "auth:clerk-refresh-token";
const SIGN_IN_TIMEOUT_SECS: u64 = 300;

/// Lets the UI abandon a sign-in left open in the browser.
static CANCEL: tokio::sync::Notify = tokio::sync::Notify::const_new();

fn redirect_uri() -> String {
    format!("http://127.0.0.1:{CALLBACK_PORT}/callback")
}

fn endpoint(path: &str) -> String {
    format!("{}{path}", CLERK_FRONTEND_API.trim_end_matches('/'))
}

#[derive(Debug, Serialize, Clone)]
pub struct AuthUser {
    pub id: String,
    pub email: Option<String>,
    pub name: Option<String>,
    pub avatar: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AuthResult {
    pub user: Option<AuthUser>,
    pub error: Option<String>,
}

fn err(msg: impl Into<String>) -> AuthResult {
    AuthResult { user: None, error: Some(msg.into()) }
}

#[derive(Deserialize)]
struct TokenResponse {
    access_token: String,
    refresh_token: Option<String>,
}

#[derive(Deserialize)]
struct UserInfo {
    sub: String,
    email: Option<String>,
    name: Option<String>,
    given_name: Option<String>,
    picture: Option<String>,
}

fn configured() -> bool {
    !CLERK_FRONTEND_API.is_empty() && !CLERK_CLIENT_ID.is_empty()
}

fn keychain() -> Option<Entry> {
    Entry::new(SERVICE, REFRESH_KEY).ok()
}

fn pkce_pair() -> (String, String) {
    let verifier: String = rand::thread_rng().sample_iter(&Alphanumeric).take(64).map(char::from).collect();
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

fn http() -> reqwest::Client {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(20))
        .build()
        .unwrap_or_default()
}

async fn token_request(form: &[(&str, &str)]) -> anyhow::Result<TokenResponse> {
    let mut form = form.to_vec();
    if !CLERK_CLIENT_SECRET.is_empty() {
        form.push(("client_secret", CLERK_CLIENT_SECRET));
    }
    let r = http().post(endpoint("/oauth/token")).form(&form).send().await?;
    if !r.status().is_success() {
        anyhow::bail!("Clerk rechazó el token (HTTP {})", r.status().as_u16());
    }
    Ok(r.json().await?)
}

/// Fetches the profile and keeps the (possibly rotated) refresh token.
async fn finish(tokens: TokenResponse) -> anyhow::Result<AuthUser> {
    if let (Some(rt), Some(entry)) = (&tokens.refresh_token, keychain()) {
        entry.set_password(rt)?;
    }
    let info: UserInfo = http()
        .get(endpoint("/oauth/userinfo"))
        .bearer_auth(&tokens.access_token)
        .send()
        .await?
        .error_for_status()?
        .json()
        .await?;
    Ok(AuthUser {
        id: info.sub,
        email: info.email,
        name: info.name.or(info.given_name),
        avatar: info.picture,
    })
}

#[tauri::command]
pub fn auth_configured() -> bool {
    configured()
}

/// Restores the last session from the Keychain, if any.
#[tauri::command]
pub async fn auth_restore() -> AuthResult {
    if !configured() {
        return AuthResult { user: None, error: None };
    }
    let Some(rt) = keychain().and_then(|e| e.get_password().ok()) else {
        return AuthResult { user: None, error: None };
    };
    let tokens = match token_request(&[
        ("grant_type", "refresh_token"),
        ("refresh_token", &rt),
        ("client_id", CLERK_CLIENT_ID),
    ])
    .await
    {
        Ok(t) => t,
        Err(e) => {
            tracing::info!("Session refresh failed: {e}");
            return AuthResult { user: None, error: None };
        }
    };
    match finish(tokens).await {
        Ok(user) => AuthResult { user: Some(user), error: None },
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
pub async fn auth_sign_in() -> AuthResult {
    if !configured() {
        return err("El inicio de sesión aún no está configurado en esta versión");
    }
    let listener = match tokio::net::TcpListener::bind(("127.0.0.1", CALLBACK_PORT)).await {
        Ok(l) => l,
        Err(_) => return err("Ya hay un inicio de sesión en curso. Termínalo en el navegador."),
    };

    let (verifier, challenge) = pkce_pair();
    let state: String = rand::thread_rng().sample_iter(&Alphanumeric).take(32).map(char::from).collect();
    let mut url = match reqwest::Url::parse(&endpoint("/oauth/authorize")) {
        Ok(u) => u,
        Err(e) => return err(format!("URL de Clerk no válida: {e}")),
    };
    url.query_pairs_mut()
        .append_pair("response_type", "code")
        .append_pair("client_id", CLERK_CLIENT_ID)
        .append_pair("redirect_uri", &redirect_uri())
        .append_pair("scope", "openid profile email offline_access")
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("state", &state);

    if std::process::Command::new("open").arg(url.as_str()).status().map(|s| !s.success()).unwrap_or(true) {
        return err("No se pudo abrir el navegador");
    }

    let wait = tokio::time::timeout(
        std::time::Duration::from_secs(SIGN_IN_TIMEOUT_SECS),
        wait_for_code(listener, &state),
    );
    let code = tokio::select! {
        r = wait => match r {
            Ok(Ok(code)) => code,
            Ok(Err(e)) => return err(e.to_string()),
            Err(_) => return err("Se agotó el tiempo para iniciar sesión"),
        },
        _ = CANCEL.notified() => return err("Inicio de sesión cancelado"),
    };

    let tokens = match token_request(&[
        ("grant_type", "authorization_code"),
        ("code", &code),
        ("redirect_uri", &redirect_uri()),
        ("client_id", CLERK_CLIENT_ID),
        ("code_verifier", &verifier),
    ])
    .await
    {
        Ok(t) => t,
        Err(e) => return err(e.to_string()),
    };
    match finish(tokens).await {
        Ok(user) => {
            tracing::info!("Signed in");
            AuthResult { user: Some(user), error: None }
        }
        Err(e) => err(e.to_string()),
    }
}

#[tauri::command]
pub fn auth_cancel() {
    CANCEL.notify_waiters();
}

#[tauri::command]
pub async fn auth_sign_out() -> bool {
    match keychain().map(|e| e.delete_credential()) {
        Some(Ok(_)) | Some(Err(keyring::Error::NoEntry)) | None => true,
        Some(Err(e)) => {
            tracing::warn!("Sign-out keychain error: {e}");
            false
        }
    }
}

const PAGE: &str = "<!doctype html><meta charset=utf-8><title>Nexo Unity</title>\
<body style=\"background:#000;color:#e6e6e6;font:15px -apple-system,sans-serif;display:grid;place-items:center;height:100vh;margin:0\">\
<div style=text-align:center><b style=font-size:20px>{TITLE}</b><p style=color:#8f8f8f>{BODY}</p></div>";

/// Serves the loopback redirect until the matching callback arrives.
async fn wait_for_code(listener: tokio::net::TcpListener, state: &str) -> anyhow::Result<String> {
    loop {
        let (mut sock, _) = listener.accept().await?;
        let mut buf = vec![0u8; 8192];
        let n = sock.read(&mut buf).await.unwrap_or(0);
        let req = String::from_utf8_lossy(&buf[..n]);
        let path = req.split_whitespace().nth(1).unwrap_or("/");
        if !path.starts_with("/callback") {
            let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
            continue;
        }
        let parsed = parse_callback(path, state);
        let (title, body) = match &parsed {
            Ok(_) => ("Sesión iniciada", "Ya puedes volver a Nexo Unity."),
            Err(_) => ("No se pudo iniciar sesión", "Vuelve a Nexo Unity e inténtalo de nuevo."),
        };
        let html = PAGE.replace("{TITLE}", title).replace("{BODY}", body);
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{html}",
            html.len()
        );
        let _ = sock.write_all(resp.as_bytes()).await;
        return parsed;
    }
}

fn parse_callback(path: &str, expected_state: &str) -> anyhow::Result<String> {
    let url = reqwest::Url::parse(&format!("http://127.0.0.1{path}"))?;
    let q: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
    if let Some(e) = q.get("error") {
        anyhow::bail!("Clerk devolvió un error: {}", q.get("error_description").unwrap_or(e));
    }
    if q.get("state").map(String::as_str) != Some(expected_state) {
        anyhow::bail!("Respuesta de inicio de sesión no válida");
    }
    q.get("code").cloned().ok_or_else(|| anyhow::anyhow!("Falta el código de autorización"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_challenge_is_s256_of_verifier() {
        let (v, c) = pkce_pair();
        assert_eq!(v.len(), 64);
        assert_eq!(c, URL_SAFE_NO_PAD.encode(Sha256::digest(v.as_bytes())));
    }

    #[test]
    fn callback_checks_state_and_errors() {
        assert_eq!(parse_callback("/callback?code=abc&state=s1", "s1").unwrap(), "abc");
        assert!(parse_callback("/callback?code=abc&state=evil", "s1").is_err());
        assert!(parse_callback("/callback?error=access_denied&state=s1", "s1").is_err());
    }
}
