/// Provider connections: API keys (validated, then stored in the macOS Keychain),
/// CLI logins (opened in Terminal) and PATH repair for Finder-launched apps.
use keyring::Entry;
use serde::Serialize;
use std::path::PathBuf;
use tauri::Manager;

const SERVICE: &str = "com.nexoenvironment.harness";
pub const MAX_PER_PROVIDER: usize = 5;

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
        // NVIDIA's model list is public, so the key is checked with a 1-token completion instead.
        "nvidia-api" => ("https://integrate.api.nvidia.com/v1/chat/completions", "authorization", "Bearer "),
        "cerebras-api" => ("https://api.cerebras.ai/v1/models", "authorization", "Bearer "),
        "together-api" => ("https://api.together.xyz/v1/models", "authorization", "Bearer "),
        "fireworks-api" => ("https://api.fireworks.ai/inference/v1/models", "authorization", "Bearer "),
        "huggingface-api" => ("https://huggingface.co/api/whoami-v2", "authorization", "Bearer "),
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
    // Extra keys for the same provider are stored as "<id>:<slot>".
    let base = provider_id.split(':').next().unwrap_or_default().to_string();
    let existing = read_marker(&app);
    if !existing.contains(&provider_id)
        && existing.iter().filter(|i| i.split(':').next() == Some(base.as_str())).count() >= MAX_PER_PROVIDER
    {
        return fail(format!("Máximo {MAX_PER_PROVIDER} API keys por proveedor"));
    }
    let Some((url, header, prefix)) = api_spec(&base) else {
        return fail("Este proveedor no usa API key");
    };
    if key.is_empty() {
        return fail("La API key está vacía");
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(15))
        .build()
        .unwrap_or_default();
    let mut req = if base == "nvidia-api" {
        client.post(url).json(&serde_json::json!({
            "model": "meta/llama-3.1-8b-instruct", "max_tokens": 1,
            "messages": [{ "role": "user", "content": "hi" }]
        }))
    } else {
        client.get(url)
    }
    .header(header, format!("{prefix}{key}"));
    if base == "anthropic-api" {
        req = req.header("anthropic-version", "2023-06-01");
    }
    match req.send().await {
        Ok(r) if r.status().is_success() => {}
        // A non-auth error on the probe (model busy, rate limit) still proves the key was accepted.
        Ok(r) if base == "nvidia-api" && !matches!(r.status().as_u16(), 401 | 403) => {}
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

// ── OpenRouter OAuth (PKCE): the user signs in and approves; OpenRouter returns an API key ──

const LOOPBACK_PAGE: &str = "<!doctype html><meta charset=utf-8><title>Nexo Unity</title>\
<body style=\"background:#000;color:#e6e6e6;font:15px -apple-system,sans-serif;display:grid;place-items:center;height:100vh;margin:0\">\
<b>Conectado. Ya puedes volver a Nexo Unity.</b>";

fn pkce_pair() -> (String, String) {
    use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
    use rand::RngCore;
    use sha2::{Digest, Sha256};
    let mut bytes = [0u8; 48];
    rand::thread_rng().fill_bytes(&mut bytes);
    let verifier = URL_SAFE_NO_PAD.encode(bytes);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    (verifier, challenge)
}

/// Pulls `code` out of the loopback request path, checking `state`.
fn parse_callback(path: &str, state: &str) -> anyhow::Result<String> {
    let url = reqwest::Url::parse(&format!("http://localhost{path}"))?;
    let q: std::collections::HashMap<_, _> = url.query_pairs().into_owned().collect();
    if q.get("state").map(String::as_str) != Some(state) {
        anyhow::bail!("Respuesta de inicio de sesión no válida");
    }
    q.get("code").cloned().ok_or_else(|| anyhow::anyhow!("OpenRouter no devolvió autorización"))
}

async fn wait_for_code(listener: tokio::net::TcpListener, state: &str) -> anyhow::Result<String> {
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    loop {
        let (mut sock, _) = listener.accept().await?;
        let mut buf = vec![0u8; 8192];
        let n = sock.read(&mut buf).await.unwrap_or(0);
        let req = String::from_utf8_lossy(&buf[..n]);
        let path = req.split_whitespace().nth(1).unwrap_or("/").to_string();
        if !path.starts_with("/callback") {
            let _ = sock.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n").await;
            continue;
        }
        let resp = format!(
            "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{LOOPBACK_PAGE}",
            LOOPBACK_PAGE.len()
        );
        let _ = sock.write_all(resp.as_bytes()).await;
        return parse_callback(&path, state);
    }
}

async fn openrouter_key(app: &tauri::AppHandle) -> anyhow::Result<Option<String>> {
    let listener = tokio::net::TcpListener::bind(("127.0.0.1", 0)).await?;
    let port = listener.local_addr()?.port();
    let (verifier, challenge) = pkce_pair();
    let state = pkce_pair().0;
    let mut url = reqwest::Url::parse("https://openrouter.ai/auth")?;
    url.query_pairs_mut()
        // 127.0.0.1, not localhost: the listener is IPv4-only and localhost may resolve to ::1.
        .append_pair("callback_url", &format!("http://127.0.0.1:{port}/callback"))
        .append_pair("code_challenge", &challenge)
        .append_pair("code_challenge_method", "S256")
        .append_pair("key_label", "Nexo Unity")
        .append_pair("state", &state);

    let code = tokio::select! {
        code = wait_for_code(listener, &state) => { super::web_auth::close(app); code? }
        sheet = super::web_auth::authenticate(app, url.as_str(), super::auth::CALLBACK_SCHEME) => {
            sheet?; // the sheet only ends on its own if the user closed it
            return Ok(None);
        }
        _ = tokio::time::sleep(std::time::Duration::from_secs(600)) => {
            super::web_auth::close(app);
            anyhow::bail!("Se agotó el tiempo para iniciar sesión");
        }
    };

    let resp = reqwest::Client::new()
        .post("https://openrouter.ai/api/v1/auth/keys")
        .json(&serde_json::json!({ "code": code, "code_verifier": verifier, "code_challenge_method": "S256" }))
        .send()
        .await?;
    if !resp.status().is_success() {
        anyhow::bail!("OpenRouter rechazó la autorización ({})", resp.status());
    }
    let body: serde_json::Value = resp.json().await?;
    let key = body["key"].as_str().ok_or_else(|| anyhow::anyhow!("OpenRouter no devolvió una clave"))?;
    Ok(Some(key.to_string()))
}

/// Signs in to OpenRouter in the secure sheet and stores the issued key like a pasted one.
#[tauri::command]
pub async fn connect_openrouter_oauth(app: tauri::AppHandle, provider_id: Option<String>) -> ConnectResult {
    tracing::info!("connect_openrouter_oauth");
    let id = provider_id.filter(|i| i.split(':').next() == Some("openrouter")).unwrap_or_else(|| "openrouter".into());
    match openrouter_key(&app).await {
        Ok(Some(key)) => connect_api_key(app, id, key).await,
        Ok(None) => fail("Inicio de sesión cancelado"),
        Err(e) => fail(e.to_string()),
    }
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
/// npm package, binary and headless login args per account sign-in. Gemini CLI has no
/// headless login: it signs in on its first interactive run, so it still opens Terminal.
pub(crate) fn account_tool(id: &str) -> Option<(&'static str, &'static str, &'static [&'static str])> {
    Some(match id {
        "claude-code" => ("@anthropic-ai/claude-code", "claude", &["auth", "login"]),
        "codex" => ("@openai/codex", "codex", &["login"]),
        "gemini-cli" => ("@google/gemini-cli", "gemini", &[]),
        "qwen-code" => ("@qwen-code/qwen-code", "qwen", &[]),
        "augment" => ("@augmentcode/auggie", "auggie", &["login"]),
        _ => return None,
    })
}

pub(crate) fn which(bin: &str) -> bool {
    std::process::Command::new("which").arg(bin).output().is_ok_and(|o| o.status.success())
}

pub(crate) async fn run(program: &str, args: &[&str], envs: &[(&str, String)], timeout_secs: u64) -> Result<(), String> {
    let child = tokio::process::Command::new(program)
        .args(args)
        .envs(envs.iter().map(|(k, v)| (*k, v.as_str())))
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .kill_on_drop(true)
        .spawn()
        .map_err(|e| e.to_string())?;
    let out = tokio::time::timeout(std::time::Duration::from_secs(timeout_secs), child.wait_with_output())
        .await
        .map_err(|_| "Se agotó el tiempo de espera".to_string())?
        .map_err(|e| e.to_string())?;
    if out.status.success() {
        return Ok(());
    }
    let err = String::from_utf8_lossy(&out.stderr);
    Err(err.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("falló").trim().to_string())
}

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
    use super::{api_spec, parse_callback, pkce_pair};

    #[test]
    fn pkce_and_callback() {
        use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine};
        use sha2::{Digest, Sha256};
        let (v, c) = pkce_pair();
        assert_eq!(c, URL_SAFE_NO_PAD.encode(Sha256::digest(v.as_bytes())));
        assert_eq!(parse_callback("/callback?code=abc&state=s1", "s1").unwrap(), "abc");
        assert!(parse_callback("/callback?code=abc&state=evil", "s1").is_err());
        assert!(parse_callback("/callback?state=s1", "s1").is_err());
    }

    #[test]
    fn every_api_provider_has_a_spec() {
        for id in ["anthropic-api", "openai-api", "gemini-api", "openrouter", "deepseek-api", "xai-api", "groq-api", "mistral-api", "nvidia-api", "cerebras-api", "together-api", "fireworks-api", "huggingface-api"] {
            assert!(api_spec(id).is_some(), "{id}");
        }
        assert!(api_spec("ollama").is_none());
    }
}
