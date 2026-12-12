/// MCP (Model Context Protocol) server discovery and management.
/// Reads Claude Desktop and Claude Code configs, plus Nexo Unity's own list
/// (the only one the app edits).
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use tauri::Manager;

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct McpServerConfig {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub command: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub args: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub env: Option<HashMap<String, String>>,
    /// Remote servers (Claude Code `type: "http" | "sse"`)
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(default, rename = "type", skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct McpServer {
    pub id: String,
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub source: String,  // path to config file
    pub reachable: bool, // command binary exists, or remote URL is set
    pub editable: bool,  // stored in Nexo Unity's own list
}

#[derive(Debug, Deserialize, Default)]
struct ConfigFile {
    #[serde(rename = "mcpServers", default)]
    mcp_servers: HashMap<String, serde_json::Value>,
    #[serde(default)]
    projects: HashMap<String, ConfigFile>,
}

fn nexo_config_path(app: &tauri::AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("mcp_servers.json"))
}

fn read_nexo(app: &tauri::AppHandle) -> HashMap<String, McpServerConfig> {
    nexo_config_path(app)
        .and_then(|p| std::fs::read_to_string(p).ok())
        .and_then(|s| serde_json::from_str::<ConfigFile>(&s).ok())
        .map(|c| parse_servers(c.mcp_servers))
        .unwrap_or_default()
}

/// Skips entries that do not parse instead of dropping the whole file.
fn parse_servers(raw: HashMap<String, serde_json::Value>) -> HashMap<String, McpServerConfig> {
    raw.into_iter()
        .filter_map(|(k, v)| serde_json::from_value(v).ok().map(|c| (k, c)))
        .collect()
}

fn to_server(name: String, cfg: McpServerConfig, source: &str, editable: bool) -> McpServer {
    let (command, args, reachable) = match (&cfg.command, &cfg.url) {
        (Some(cmd), _) => (cmd.clone(), cfg.args.clone().unwrap_or_default(), check_command_exists(cmd)),
        (None, Some(url)) => (url.clone(), vec![], true),
        (None, None) => (String::new(), vec![], false),
    };
    McpServer { id: format!("{name}@{source}"), name, command, args, source: source.to_string(), reachable, editable }
}

#[tauri::command]
pub async fn list_mcp_servers(app: tauri::AppHandle) -> Vec<McpServer> {
    let home = std::env::var("HOME").unwrap_or_default();
    let mut servers: Vec<McpServer> = Vec::new();

    if let Some(p) = nexo_config_path(&app) {
        let src = p.to_string_lossy().into_owned();
        for (name, cfg) in read_nexo(&app) {
            servers.push(to_server(name, cfg, &src, true));
        }
    }

    let candidates = [
        format!("{home}/Library/Application Support/Claude/claude_desktop_config.json"),
        format!("{home}/.claude.json"),
        format!("{home}/.claude/claude_desktop_config.json"),
        format!("{home}/.config/claude/claude_desktop_config.json"),
    ];
    for config_path in &candidates {
        let Ok(contents) = std::fs::read_to_string(Path::new(config_path)) else { continue };
        let Ok(parsed) = serde_json::from_str::<ConfigFile>(&contents) else { continue };
        for (name, cfg) in parse_servers(parsed.mcp_servers) {
            servers.push(to_server(name, cfg, config_path, false));
        }
        // Claude Code also keeps per-project servers in ~/.claude.json
        for (project, pc) in parsed.projects {
            let src = format!("{config_path} · {project}");
            for (name, cfg) in parse_servers(pc.mcp_servers) {
                servers.push(to_server(name, cfg, &src, false));
            }
        }
    }

    servers
}

#[derive(Debug, Serialize)]
pub struct McpSaveResult {
    pub ok: bool,
    pub error: Option<String>,
}

fn write_nexo(app: &tauri::AppHandle, servers: &HashMap<String, McpServerConfig>) -> McpSaveResult {
    let Some(p) = nexo_config_path(app) else {
        return McpSaveResult { ok: false, error: Some("Sin carpeta de datos".into()) };
    };
    if let Some(dir) = p.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let body = serde_json::json!({ "mcpServers": servers });
    match std::fs::write(&p, serde_json::to_string_pretty(&body).unwrap_or_default()) {
        Ok(_) => McpSaveResult { ok: true, error: None },
        Err(e) => McpSaveResult { ok: false, error: Some(e.to_string()) },
    }
}

/// `target` is a command line (`npx -y @scope/server arg`) or an http(s) URL.
#[tauri::command]
pub async fn add_mcp_server(app: tauri::AppHandle, name: String, target: String) -> McpSaveResult {
    let name = name.trim().to_string();
    let target = target.trim();
    if name.is_empty() || target.is_empty() {
        return McpSaveResult { ok: false, error: Some("Nombre y comando son obligatorios".into()) };
    }
    let cfg = if target.starts_with("http://") || target.starts_with("https://") {
        McpServerConfig { url: Some(target.to_string()), kind: Some("http".into()), ..Default::default() }
    } else {
        let mut parts = target.split_whitespace().map(str::to_string);
        let command = parts.next();
        McpServerConfig { command, args: Some(parts.collect()), ..Default::default() }
    };
    let mut servers = read_nexo(&app);
    servers.insert(name, cfg);
    write_nexo(&app, &servers)
}

#[tauri::command]
pub async fn remove_mcp_server(app: tauri::AppHandle, name: String) -> McpSaveResult {
    let mut servers = read_nexo(&app);
    servers.remove(&name);
    write_nexo(&app, &servers)
}

fn check_command_exists(cmd: &str) -> bool {
    if cmd.starts_with('/') {
        return Path::new(cmd).exists();
    }
    std::process::Command::new("which")
        .arg(cmd)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_stdio_http_and_skips_bad_entries() {
        let raw: HashMap<String, serde_json::Value> = serde_json::from_str(
            r#"{"a":{"command":"npx","args":["-y","x"]},"b":{"type":"http","url":"https://e.com/mcp"},"c":42}"#,
        )
        .unwrap();
        let s = parse_servers(raw);
        assert_eq!(s.len(), 2);
        assert_eq!(s["b"].url.as_deref(), Some("https://e.com/mcp"));
        let srv = to_server("b".into(), s["b"].clone(), "f", false);
        assert!(srv.reachable);
    }
}
