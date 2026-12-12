/// Agent session management — PTY-backed CLI agents + model discovery
use crate::providers;
use crate::commands::pty::PtySessionsState;
use portable_pty::{CommandBuilder, NativePtySystem, PtySize, PtySystem};
use serde::Serialize;
use std::io::Read;
use tauri::Emitter;

#[derive(Debug, Serialize)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub size_bytes: Option<u64>,
    pub provider_id: String,
}

#[derive(Debug, Serialize)]
pub struct ProviderAuthStatus {
    pub provider_id: String,
    pub authenticated: bool,
    pub method: String,
    pub detail: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct AgentSessionResult {
    pub pty_id: String,
}

/// Returns available models for providers that support model discovery.
#[tauri::command]
pub async fn list_provider_models(
    provider_id: String,
    endpoint: Option<String>,
) -> Result<Vec<ModelInfo>, String> {
    match provider_id.as_str() {
        "ollama" => {
            let ep = endpoint
                .as_deref()
                .unwrap_or(providers::ollama::DEFAULT_ENDPOINT);
            let models = providers::ollama::list_models(ep).await?;
            Ok(models
                .into_iter()
                .map(|m| ModelInfo {
                    id: m.name.clone(),
                    name: m.name,
                    size_bytes: Some(m.size),
                    provider_id: "ollama".to_string(),
                })
                .collect())
        }
        _ => Err(format!("Model discovery not supported for provider: {provider_id}")),
    }
}

/// Checks authentication status for a provider.
#[tauri::command]
pub async fn check_provider_auth(provider_id: String) -> ProviderAuthStatus {
    match provider_id.as_str() {
        "claude-code" => ProviderAuthStatus {
            provider_id: provider_id.clone(),
            authenticated: providers::claude_code::is_authenticated(),
            method: "browser_oauth".to_string(),
            detail: providers::claude_code::config_dir()
                .map(|p| p.to_string_lossy().into_owned()),
        },
        _ => ProviderAuthStatus {
            provider_id: provider_id.clone(),
            authenticated: false,
            method: "unknown".to_string(),
            detail: Some("Auth check not implemented for this provider".to_string()),
        },
    }
}

/// Spawns a CLI agent (Claude Code, Gemini CLI, Codex) in a PTY.
/// The agent runs in `--print` / JSON output mode and emits structured events
/// via `agent:data:{session_id}` and `agent:exit:{session_id}`.
#[tauri::command]
pub async fn start_agent_session(
    app: tauri::AppHandle,
    state: tauri::State<'_, PtySessionsState>,
    provider_id: String,
    session_id: String,
    cwd: Option<String>,
    prompt: Option<String>,
) -> Result<AgentSessionResult, String> {
    let (cmd_name, args) = match provider_id.as_str() {
        "claude-code" => {
            let mut a = vec![
                "--output-format".to_string(),
                "stream-json".to_string(),
                "--verbose".to_string(),
            ];
            if let Some(p) = prompt {
                a.push("--print".to_string());
                a.push(p);
            }
            ("claude", a)
        }
        "codex" => {
            let mut a = vec!["--json".to_string()];
            if let Some(p) = prompt {
                a.push(p);
            }
            ("codex", a)
        }
        "gemini-cli" => {
            let mut a = vec![];
            if let Some(p) = prompt {
                a.push(p);
            }
            ("gemini", a)
        }
        _ => return Err(format!("PTY sessions not supported for provider: {provider_id}")),
    };

    let cwd_path = cwd
        .unwrap_or_else(|| std::env::var("HOME").unwrap_or_else(|_| "/".to_string()));

    let pty_sys = NativePtySystem::default();
    let pair = pty_sys
        .openpty(PtySize { rows: 50, cols: 220, pixel_width: 0, pixel_height: 0 })
        .map_err(|e| e.to_string())?;

    let mut cmd = CommandBuilder::new(cmd_name);
    for arg in &args {
        cmd.arg(arg);
    }
    cmd.cwd(&cwd_path);
    cmd.env("TERM", "xterm-256color");
    cmd.env("NO_COLOR", "1"); // structured JSON output — suppress ANSI

    let mut child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    let master = pair.master;
    let reader = master.try_clone_reader().map_err(|e| e.to_string())?;
    let writer = master.take_writer().map_err(|e| e.to_string())?;

    // Streaming reader — emits `agent:data:{session_id}` with raw chunks
    let app_clone = app.clone();
    let emit_id = session_id.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        let mut reader = reader;
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).into_owned();
                    let _ = app_clone.emit(&format!("agent:data:{emit_id}"), data);
                }
                Err(_) => break,
            }
        }
    });

    // Exit monitor
    let app_clone = app.clone();
    let exit_id = session_id.clone();
    std::thread::spawn(move || {
        let status = child.wait();
        let code = status.map(|s| s.exit_code()).unwrap_or(1);
        let _ = app_clone.emit(&format!("agent:exit:{exit_id}"), code);
    });

    // Store in shared PTY map so resize/write/close commands can reach it
    let pty_id = format!("agent-{session_id}");
    {
        let mut map = state.lock().map_err(|e| e.to_string())?;
        map.insert(
            pty_id.clone(),
            crate::commands::pty::PtyHandle { writer, master },
        );
    }

    tracing::info!(provider = %provider_id, session = %session_id, "agent session started");
    Ok(AgentSessionResult { pty_id })
}

