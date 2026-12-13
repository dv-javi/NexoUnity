/// Several signed-in accounts per provider (up to 5). The first is the tool's normal sign-in
/// (~/.claude, ~/.codex, ~/.gemini); each extra one gets its own folder under app data, passed
/// to the official tool through its config-dir variable, so the tools keep their own tokens.
use super::connections::{account_tool, run, which, ConnectResult, MAX_PER_PROVIDER};
use super::usage::ProviderUsage;
use serde::Serialize;
use serde_json::Value;
use std::path::{Path, PathBuf};
use tauri::Manager;

pub const DEFAULT_SLOT: &str = "default";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub provider_id: String,
    pub slot: String,
    pub email: Option<String>,
    /// Plan from the sign-in itself (e.g. "Plus"), when the tool exposes it.
    pub plan: Option<String>,
    pub is_default: bool,
    pub usage: Option<ProviderUsage>,
}

fn fail(msg: impl Into<String>) -> ConnectResult {
    ConnectResult { ok: false, error: Some(msg.into()) }
}

fn home() -> PathBuf {
    PathBuf::from(std::env::var("HOME").unwrap_or_default())
}

fn slots_dir(app: &tauri::AppHandle, provider: &str) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("accounts").join(provider))
}

/// Environment that points the provider's tool at an extra account's folder.
fn slot_env(provider: &str, dir: &Path) -> Vec<(&'static str, String)> {
    let d = dir.to_string_lossy().to_string();
    match provider {
        "claude-code" => vec![("CLAUDE_CONFIG_DIR", d)],
        "codex" => vec![("CODEX_HOME", d)],
        // These tools have no config-dir variable and read their folder from HOME.
        "gemini-cli" | "qwen-code" | "augment" => vec![("HOME", d)],
        _ => vec![],
    }
}

fn jwt_claims(token: &str) -> Option<Value> {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    let payload = token.split('.').nth(1)?;
    serde_json::from_slice(&URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')).ok()?).ok()
}

fn jwt_email(token: &str) -> Option<String> {
    jwt_claims(token)?.get("email").and_then(Value::as_str).map(String::from)
}

fn capitalize(p: &str) -> String {
    let mut c = p.chars();
    c.next().map(|f| f.to_uppercase().collect::<String>() + c.as_str()).unwrap_or_default()
}

/// ChatGPT plan ("plus", "pro", "free"…) from the Codex sign-in token.
pub(crate) fn codex_plan(codex_home: &Path) -> Option<String> {
    let v: Value = serde_json::from_str(&std::fs::read_to_string(codex_home.join("auth.json")).ok()?).ok()?;
    let claims = jwt_claims(v.pointer("/tokens/id_token")?.as_str()?)?;
    claims.pointer("/https:~1~1api.openai.com~1auth/chatgpt_plan_type")?.as_str().map(capitalize)
}

/// Some(email-or-None) when the folder holds a signed-in account, None when it does not.
async fn signed_in(provider: &str, dir: Option<&Path>) -> Option<Option<String>> {
    match provider {
        "claude-code" => {
            let envs = dir.map(|d| slot_env(provider, d)).unwrap_or_default();
            let out = tokio::process::Command::new("claude")
                .args(["auth", "status", "--json"])
                .envs(envs.iter().map(|(k, v)| (*k, v.as_str())))
                .output()
                .await
                .ok()?;
            let v: Value = serde_json::from_slice(&out.stdout).ok()?;
            v.get("loggedIn")?.as_bool()?.then(|| v.get("email").and_then(Value::as_str).map(String::from))
        }
        "codex" => {
            let base = dir.map(Path::to_path_buf).unwrap_or_else(|| home().join(".codex"));
            let v: Value = serde_json::from_str(&std::fs::read_to_string(base.join("auth.json")).ok()?).ok()?;
            let id = v.pointer("/tokens/id_token").and_then(Value::as_str);
            if id.is_none() && v.get("OPENAI_API_KEY").and_then(Value::as_str).is_none() {
                return None;
            }
            Some(id.and_then(jwt_email))
        }
        "gemini-cli" => {
            let g = dir.map(Path::to_path_buf).unwrap_or_else(home).join(".gemini");
            if !g.join("oauth_creds.json").exists() {
                return None;
            }
            let v: Option<Value> = std::fs::read_to_string(g.join("google_accounts.json")).ok().and_then(|s| serde_json::from_str(&s).ok());
            Some(v.and_then(|v| v.get("active").and_then(Value::as_str).map(String::from)))
        }
        "qwen-code" => dir.map(Path::to_path_buf).unwrap_or_else(home).join(".qwen/oauth_creds.json").exists().then_some(None),
        "augment" => dir.map(Path::to_path_buf).unwrap_or_else(home).join(".augment/session.json").exists().then_some(None),
        _ => None,
    }
}

#[tauri::command]
pub async fn list_accounts(app: tauri::AppHandle) -> Vec<Account> {
    let mut out = vec![];
    for provider in ["claude-code", "codex", "gemini-cli", "qwen-code", "augment"] {
        let (_, bin, _) = account_tool(provider).unwrap_or_default();
        if !which(bin) {
            continue;
        }
        let mut slots: Vec<(String, Option<PathBuf>)> = vec![(DEFAULT_SLOT.into(), None)];
        if let Some(dir) = slots_dir(&app, provider) {
            for e in std::fs::read_dir(dir).into_iter().flatten().flatten() {
                slots.push((e.file_name().to_string_lossy().to_string(), Some(e.path())));
            }
        }
        for (slot, dir) in slots {
            if let Some(email) = signed_in(provider, dir.as_deref()).await {
                let codex_home = dir.clone().unwrap_or_else(|| home().join(".codex"));
                let plan = (provider == "codex").then(|| codex_plan(&codex_home)).flatten();
                let live = if provider == "codex" { super::usage::codex_live(&codex_home).await } else { None };
                let fresh = live.is_some();
                let mut usage = live.or_else(|| (provider == "codex").then(|| super::usage::codex_usage_at(&codex_home)).flatten());
                if let (Some(u), Some(p)) = (usage.as_mut(), &plan) {
                    // The log is a snapshot from the last Codex run; limits from another plan no longer apply.
                    if !fresh && u.plan.as_deref().is_some_and(|lp| !lp.eq_ignore_ascii_case(p)) {
                        u.windows.clear();
                    }
                    u.plan = Some(p.clone());
                }
                out.push(Account { provider_id: provider.into(), is_default: dir.is_none(), slot, email, plan, usage });
            }
        }
    }
    out
}

/// Signs in an account. `slot` None adds a new account (up to 5 per provider); "default"
/// re-signs the tool's normal sign-in.
#[tauri::command]
pub async fn account_login(app: tauri::AppHandle, provider_id: String, slot: Option<String>) -> ConnectResult {
    tracing::info!(provider = %provider_id, "account_login");
    let Some((pkg, bin, args)) = account_tool(&provider_id) else {
        return fail("Este proveedor no tiene inicio de sesión con cuenta");
    };
    if !which(bin) {
        if !which("npm") {
            return fail("Falta Node.js para instalar el conector. Instálalo desde nodejs.org y vuelve a intentarlo.");
        }
        if let Err(e) = run("npm", &["install", "-g", pkg], &[], 300).await {
            return fail(format!("No se pudo preparar el inicio de sesión: {e}"));
        }
    }

    // First account uses the tool's normal sign-in; later ones get their own folder.
    let default_free = signed_in(&provider_id, None).await.is_none();
    let dir = match slot.as_deref() {
        Some(DEFAULT_SLOT) => None,
        Some(s) => slots_dir(&app, &provider_id).map(|d| d.join(s)),
        None if default_free => None,
        None => {
            let count = 1 + slots_dir(&app, &provider_id).and_then(|d| std::fs::read_dir(d).ok()).map(|r| r.count()).unwrap_or(0);
            if count >= MAX_PER_PROVIDER {
                return fail(format!("Máximo {MAX_PER_PROVIDER} cuentas por proveedor"));
            }
            slots_dir(&app, &provider_id).map(|d| d.join(uuid::Uuid::new_v4().simple().to_string()[..8].to_string()))
        }
    };
    let new_dir = dir.as_ref().filter(|d| !d.exists()).cloned();
    if let Some(d) = &dir {
        if let Err(e) = std::fs::create_dir_all(d) {
            return fail(e.to_string());
        }
    }
    let envs = dir.as_deref().map(|d| slot_env(&provider_id, d)).unwrap_or_default();

    let result = if args.is_empty() {
        login_in_terminal(bin, &envs)
    } else {
        run(bin, args, &envs, 600).await.map_err(|e| format!("No se completó el inicio de sesión: {e}"))
    };
    match result {
        Ok(()) => ConnectResult { ok: true, error: None },
        Err(e) => {
            if let Some(d) = new_dir {
                let _ = std::fs::remove_dir_all(d); // nothing signed in there
            }
            fail(e)
        }
    }
}

/// Gemini CLI and Qwen Code sign in on their first interactive run, so they open in Terminal.
fn login_in_terminal(bin: &str, envs: &[(&str, String)]) -> Result<(), String> {
    let exports: String = envs.iter().map(|(k, v)| format!("export {k}='{}'\n", v.replace('\'', ""))).collect();
    let path = std::env::temp_dir().join(format!("nexo-login-{bin}.command"));
    let script = format!("#!/bin/bash -l\nclear\n{exports}echo 'Nexo Unity · elige iniciar sesión con tu cuenta'\n{bin}\n");
    std::fs::write(&path, script).map_err(|e| e.to_string())?;
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755));
    }
    match std::process::Command::new("open").arg(&path).status() {
        Ok(s) if s.success() => Ok(()),
        _ => Err("No se pudo abrir Terminal".into()),
    }
}

/// Signs an account out: the tool's own logout for the default one, deleting the folder otherwise.
#[tauri::command]
pub async fn account_logout(app: tauri::AppHandle, provider_id: String, slot: String) -> ConnectResult {
    if slot != DEFAULT_SLOT {
        // Only folders Nexo created; the slot name must be a plain id.
        if slot.is_empty() || !slot.chars().all(|c| c.is_ascii_alphanumeric()) {
            return fail("Cuenta no válida");
        }
        if let Some(d) = slots_dir(&app, &provider_id).map(|d| d.join(&slot)) {
            let _ = std::fs::remove_dir_all(d);
        }
        return ConnectResult { ok: true, error: None };
    }
    let r = match provider_id.as_str() {
        "claude-code" => run("claude", &["auth", "logout"], &[], 30).await,
        "codex" => run("codex", &["logout"], &[], 30).await,
        "gemini-cli" => std::fs::remove_file(home().join(".gemini/oauth_creds.json")).map_err(|e| e.to_string()),
        "qwen-code" => std::fs::remove_file(home().join(".qwen/oauth_creds.json")).map_err(|e| e.to_string()),
        "augment" => run("auggie", &["logout"], &[], 30).await,
        _ => Err("Proveedor no válido".into()),
    };
    match r {
        Ok(()) => ConnectResult { ok: true, error: None },
        Err(e) => fail(format!("No se pudo cerrar la sesión: {e}")),
    }
}

#[cfg(test)]
mod tests {
    use super::{codex_plan, jwt_email};

    #[test]
    fn reads_email_from_id_token() {
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
        let tok = format!("h.{}.s", URL_SAFE_NO_PAD.encode(r#"{"email":"a@b.co"}"#));
        assert_eq!(jwt_email(&tok).as_deref(), Some("a@b.co"));
        assert_eq!(jwt_email("bad"), None);
    }

    #[test]
    fn reads_chatgpt_plan_from_sign_in() {
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
        let claims = URL_SAFE_NO_PAD.encode(r#"{"https://api.openai.com/auth":{"chatgpt_plan_type":"plus"}}"#);
        let dir = std::env::temp_dir().join(format!("nexo-codex-test-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(dir.join("auth.json"), format!(r#"{{"tokens":{{"id_token":"h.{claims}.s"}}}}"#)).unwrap();
        assert_eq!(codex_plan(&dir).as_deref(), Some("Plus"));
        let _ = std::fs::remove_dir_all(dir);
    }
}
