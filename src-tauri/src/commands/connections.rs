/// Provider connections: API keys (validated, then stored in the macOS Keychain),
/// CLI logins (opened in Terminal) and PATH repair for Finder-launched apps.
use keyring::Entry;
use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

const SERVICE: &str = "com.nexoenvironment.harness";

#[derive(Debug, Serialize)]
pub struct ConnectResult {
    pub ok: bool,
    pub error: Option<String>,
}

fn fail(msg: impl Into<String>) -> ConnectResult {
    ConnectResult { ok: false, error: Some(msg.into()) }
}

/// (validation URL, auth header name, header value prefix) per API-key provider.
fn api_spec(id: &str) -> Option<(&'static str, &'static str, &'static str)> {
    Some(match id {
        "anthropic-api" => ("https://api.anthropic.com/v1/models", "x-api-key", ""),
        "openai-api" => ("https://api.openai.com/v1/models", "authorization", "Bearer "),
        "gemini-api" => ("https://generativelanguage.googleapis.com/v1beta/models", "x-goog-api-key", ""),
        "openrouter" => ("https://openrouter.ai/api/v1/key", "authorization", "Bearer "),
        "deepseek-api" => ("https://api.deepseek.com/models", "authorization", "Bearer "),
        "xai-api" => ("https://api.x.ai/v1/models", "authorization", "Bearer "),
        "groq-api" => ("https://api.groq.com/openai/v1/models", "authorization", "Bearer "),
        "mistral-api" => ("https://api.mistral.ai/v1/models", "authorization", "Bearer "),
        _ => return None,
    })
}

/// Non-secret list of provider ids that have a key in the Keychain.
/// Kept on disk so listing connections never reads (or prompts for) the secrets.
fn marker_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("connected_providers.json"))
}

fn read_marker(app: &tauri::AppHandle) -> Vec<String> {
    marker_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

fn write_marker(app: &tauri::AppHandle, ids: &[String]) {
    if let Some(p) = marker_path(app) {
        if let Some(dir) = p.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        let _ = std::fs::write(p, serde_json::to_string(ids).unwrap_or_default());
    }
}

#[tauri::command]
pub async fn connect_api_key(app: tauri::AppHandle, provider_id: String, key: String) -> ConnectResult {
    let key = key.trim().to_string();
    let Some((url, header, prefix)) = api_spec(&provider_id) else {
        return fail("Este proveedor no usa API key");
    };
    if key.is_empty() {
        return fail("La API key está vacía");
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_default();
    let mut req = client.get(url).header(header, format!("{prefix}{key}"));
    if provider_id == "anthropic-api" {
        req = req.header("anthropic-version", "2023-06-01");
    }
    match req.send().await {
        Ok(r) if r.status().is_success() => {}
        Ok(r) if r.status().as_u16() == 401 || r.status().as_u16() == 403 => {
            return fail("La API key no es válida o no tiene permisos");
        }
        Ok(r) => return fail(format!("El proveedor respondió HTTP {}", r.status().as_u16())),
        Err(e) => return fail(format!("No se pudo contactar al proveedor: {e}")),
    }

    let stored = Entry::new(SERVICE, &format!("provider:{provider_id}"))
        .and_then(|e| e.set_password(&key));
    if let Err(e) = stored {
        return fail(format!("No se pudo guardar en el Llavero: {e}"));
    }
    let mut ids = read_marker(&app);
    if !ids.contains(&provider_id) {
        ids.push(provider_id.clone());
        write_marker(&app, &ids);
    }
    tracing::info!("Connected provider {provider_id}");
    ConnectResult { ok: true, error: None }
}

#[tauri::command]
pub async fn disconnect_provider(app: tauri::AppHandle, provider_id: String) -> ConnectResult {
    if let Ok(e) = Entry::new(SERVICE, &format!("provider:{provider_id}")) {
        match e.delete_credential() {
            Ok(_) | Err(keyring::Error::NoEntry) => {}
            Err(e) => return fail(format!("No se pudo borrar del Llavero: {e}")),
        }
    }
    let ids: Vec<String> = read_marker(&app).into_iter().filter(|i| i != &provider_id).collect();
    write_marker(&app, &ids);
    ConnectResult { ok: true, error: None }
}

#[tauri::command]
pub async fn list_connected_keys(app: tauri::AppHandle) -> Vec<String> {
    read_marker(&app)
}

/// Opens Terminal running the provider's login command (via a .command file,
/// so no Apple Events permission is needed).
#[tauri::command]
pub async fn open_cli_login(provider_id: String) -> ConnectResult {
    let cmd = match provider_id.as_str() {
        "claude-code" => "claude",
        "gemini-cli" => "gemini",
        "codex" => "codex login",
        _ => return fail("Este proveedor no tiene login por terminal"),
    };
    let path = std::env::temp_dir().join(format!("nexo-login-{provider_id}.command"));
    let script = format!("#!/bin/bash -l\nclear\necho 'Nexo Unity · {provider_id}'\n{cmd}\n");
    if let Err(e) = std::fs::write(&path, script) {
        return fail(e.to_string());
    }
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = std::fs::set_permissions(&path, std::fs::Permissions::from_mode(0o755));
    }
    match std::process::Command::new("open").arg(&path).status() {
        Ok(s) if s.success() => ConnectResult { ok: true, error: None },
        Ok(_) => fail("No se pudo abrir Terminal"),
        Err(e) => fail(e.to_string()),
    }
}

/// Apps opened from Finder get launchd's PATH (/usr/bin:/bin:...), which hides
/// Homebrew, npm and ~/.local CLIs. Take the user's login-shell PATH instead.
pub fn fix_path_env() {
    let shell = std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".into());
    let from_shell = std::process::Command::new(&shell)
        .args(["-ilc", "printf '__P__%s__P__' \"$PATH\""])
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .and_then(|s| s.split("__P__").nth(1).map(str::to_string))
        .filter(|p| !p.is_empty());

    let home = std::env::var("HOME").unwrap_or_default();
    let mut parts: Vec<String> = from_shell
        .unwrap_or_else(|| std::env::var("PATH").unwrap_or_default())
        .split(':')
        .map(str::to_string)
        .collect();
    for extra in [
        "/opt/homebrew/bin".to_string(),
        "/usr/local/bin".to_string(),
        format!("{home}/.local/bin"),
        format!("{home}/.npm-global/bin"),
        format!("{home}/.bun/bin"),
        "/usr/bin".to_string(),
        "/bin".to_string(),
    ] {
        if !parts.contains(&extra) {
            parts.push(extra);
        }
    }
    std::env::set_var("PATH", parts.join(":"));
}

#[cfg(test)]
mod tests {
    use super::api_spec;

    #[test]
    fn every_api_provider_has_a_spec() {
        for id in ["anthropic-api", "openai-api", "gemini-api", "openrouter", "deepseek-api", "xai-api", "groq-api", "mistral-api"] {
            assert!(api_spec(id).is_some(), "{id}");
        }
        assert!(api_spec("ollama").is_none());
    }
}
