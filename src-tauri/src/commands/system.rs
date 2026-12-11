use serde::{Deserialize, Serialize};
use std::process::Command;

#[derive(Serialize)]
pub struct SystemInfo {
    pub os: String,
    pub arch: String,
    pub version: String,
    pub hostname: String,
}

#[derive(Serialize)]
pub struct ToolStatus {
    pub name: String,
    pub available: bool,
    pub version: Option<String>,
    pub path: Option<String>,
}

#[tauri::command]
pub fn get_system_info() -> SystemInfo {
    SystemInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        version: "27.2".to_string(),
        hostname: hostname(),
    }
}

fn hostname() -> String {
    Command::new("hostname")
        .output()
        .ok()
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string())
        .unwrap_or_default()
}

#[tauri::command]
pub async fn check_tool(name: String) -> ToolStatus {
    let binary = match name.as_str() {
        "claude" => "claude",
        "codex" => "codex",
        "gemini" => "gemini",
        "ollama" => "ollama",
        "git" => "git",
        "node" => "node",
        "python" => "python3",
        _ => return ToolStatus { name, available: false, version: None, path: None },
    };

    let which = Command::new("which").arg(binary).output();
    let path = which
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string());

    let version = if path.is_some() {
        get_version(binary)
    } else {
        None
    };

    ToolStatus {
        name,
        available: path.is_some(),
        version,
        path,
    }
}

fn get_version(binary: &str) -> Option<String> {
    let args = match binary {
        "git" => vec!["--version"],
        "node" => vec!["--version"],
        "python3" => vec!["--version"],
        "ollama" => vec!["--version"],
        _ => vec!["--version"],
    };

    Command::new(binary)
        .args(&args)
        .output()
        .ok()
        .and_then(|o| {
            let out = if o.stdout.is_empty() { o.stderr } else { o.stdout };
            String::from_utf8(out).ok()
        })
        .map(|s| s.lines().next().unwrap_or("").trim().to_string())
        .filter(|s| !s.is_empty())
}
