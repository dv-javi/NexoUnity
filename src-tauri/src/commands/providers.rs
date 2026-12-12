use serde::Serialize;
use std::process::Command;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DetectedProvider {
    pub id: String,
    pub name: String,
    pub provider_type: String,
    pub detected: bool,
    pub version: Option<String>,
    pub path: Option<String>,
    pub config_path: Option<String>,
    pub auth_method: String,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProviderStatus {
    pub id: String,
    pub reachable: bool,
    pub latency_ms: Option<u64>,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn detect_providers() -> Vec<DetectedProvider> {
    let home = std::env::var("HOME").unwrap_or_default();

    vec![
        detect_claude_code(&home),
        detect_ollama().await,
        detect_codex(),
        detect_gemini_cli(),
        detect_omni_route().await,
    ]
}

fn detect_claude_code(home: &str) -> DetectedProvider {
    let which = Command::new("which").arg("claude").output();
    let path = which
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string());

    let version = if path.is_some() {
        Command::new("claude")
            .arg("--version")
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .map(|s| s.lines().next().unwrap_or("").trim().to_string())
    } else {
        None
    };

    let config_path = {
        let p = format!("{home}/.claude");
        if std::path::Path::new(&p).exists() { Some(p) } else { None }
    };

    DetectedProvider {
        id: "claude-code".to_string(),
        name: "Claude Code".to_string(),
        provider_type: "cli".to_string(),
        detected: path.is_some() && claude_logged_in(),
        version,
        path,
        config_path,
        auth_method: "browser_oauth".to_string(),
        notes: Some("Uses ~/.claude for config and credentials".to_string()),
    }
}

async fn detect_ollama() -> DetectedProvider {
    let which = Command::new("which").arg("ollama").output();
    let path = which
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string());

    let version = if path.is_some() {
        Command::new("ollama")
            .arg("--version")
            .output()
            .ok()
            .and_then(|o| String::from_utf8(o.stdout).ok())
            .map(|s| s.lines().next().unwrap_or("").trim().to_string())
    } else {
        None
    };

    DetectedProvider {
        id: "ollama".to_string(),
        name: "Ollama".to_string(),
        provider_type: "local".to_string(),
        // Ollama.app ships its CLI inside the bundle; a running server counts too.
        detected: path.is_some() || is_up("http://localhost:11434").await,
        version,
        path,
        config_path: None,
        auth_method: "none".to_string(),
        notes: Some("Local REST API at http://localhost:11434".to_string()),
    }
}

fn claude_logged_in() -> bool {
    Command::new("claude")
        .args(["auth", "status", "--json"])
        .output()
        .ok()
        .and_then(|o| serde_json::from_slice::<serde_json::Value>(&o.stdout).ok())
        .and_then(|v| v.get("loggedIn").and_then(|b| b.as_bool()))
        .unwrap_or(false)
}

fn home_file(rel: &str) -> bool {
    std::env::var("HOME").map(|h| std::path::Path::new(&h).join(rel).exists()).unwrap_or(false)
}

fn detect_codex() -> DetectedProvider {
    let which = Command::new("which").arg("codex").output();
    let path = which
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string());

    DetectedProvider {
        id: "codex".to_string(),
        name: "OpenAI Codex CLI".to_string(),
        provider_type: "cli".to_string(),
        detected: path.is_some() && home_file(".codex/auth.json"),
        version: None,
        path,
        config_path: None,
        auth_method: "api_key".to_string(),
        notes: None,
    }
}

fn detect_gemini_cli() -> DetectedProvider {
    let which = Command::new("which").arg("gemini").output();
    let path = which
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string());

    DetectedProvider {
        id: "gemini-cli".to_string(),
        name: "Google Gemini CLI".to_string(),
        provider_type: "cli".to_string(),
        detected: path.is_some() && home_file(".gemini/oauth_creds.json"),
        version: None,
        path,
        config_path: None,
        auth_method: "google_oauth".to_string(),
        notes: Some("Requires Google account authentication".to_string()),
    }
}

async fn detect_omni_route() -> DetectedProvider {
    // OmniRoute is a local gateway — detected when its default port answers
    let up = is_up("http://localhost:20128").await;
    DetectedProvider {
        id: "omni-route".to_string(),
        name: "OmniRoute".to_string(),
        provider_type: "gateway".to_string(),
        detected: up,
        version: None,
        path: None,
        config_path: None,
        auth_method: "none".to_string(),
        notes: Some("Local gateway at http://localhost:20128".to_string()),
    }
}

#[tauri::command]
pub async fn get_provider_status(provider_id: String) -> ProviderStatus {
    match provider_id.as_str() {
        "ollama" => check_http_health(&provider_id, "http://localhost:11434").await,
        "omni-route" => check_http_health(&provider_id, "http://localhost:20128").await,
        _ => ProviderStatus {
            id: provider_id,
            reachable: false,
            latency_ms: None,
            error: Some("Health check not available for this provider type".to_string()),
        },
    }
}

async fn check_http_health(id: &str, url: &str) -> ProviderStatus {
    let start = std::time::Instant::now();
    match reqwest::get(url).await {
        Ok(r) if r.status().is_success() || r.status().as_u16() == 404 => ProviderStatus {
            id: id.to_string(),
            reachable: true,
            latency_ms: Some(start.elapsed().as_millis() as u64),
            error: None,
        },
        Ok(r) => ProviderStatus {
            id: id.to_string(),
            reachable: false,
            latency_ms: Some(start.elapsed().as_millis() as u64),
            error: Some(format!("HTTP {}", r.status())),
        },
        Err(e) => ProviderStatus {
            id: id.to_string(),
            reachable: false,
            latency_ms: None,
            error: Some(e.to_string()),
        },
    }
}

async fn is_up(url: &str) -> bool {
    let Ok(client) = reqwest::Client::builder()
        .timeout(std::time::Duration::from_millis(800))
        .build() else { return false };
    client.get(url).send().await.is_ok()
}
