/// MCP (Model Context Protocol) server discovery and management
/// Reads server configurations from known Claude Desktop / Claude Code config paths
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::Path;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct McpServerConfig {
    pub command: String,
    pub args: Option<Vec<String>>,
    pub env: Option<HashMap<String, String>>,
}

#[derive(Debug, Serialize)]
pub struct McpServer {
    pub id: String,
    pub name: String,
    pub command: String,
    pub args: Vec<String>,
    pub source: String,    // path to config file
    pub reachable: bool,   // whether the command binary exists
}

/// Partial shape of claude_desktop_config.json that we care about
#[derive(Debug, Deserialize)]
struct ClaudeDesktopConfig {
    #[serde(rename = "mcpServers", default)]
    mcp_servers: HashMap<String, McpServerConfig>,
}

/// Discovers MCP servers configured in known Claude config locations.
#[tauri::command]
pub async fn list_mcp_servers() -> Vec<McpServer> {
    let home = std::env::var("HOME").unwrap_or_default();
    let candidates = vec![
        format!("{home}/Library/Application Support/Claude/claude_desktop_config.json"),
        format!("{home}/.claude/claude_desktop_config.json"),
        format!("{home}/.config/claude/claude_desktop_config.json"),
    ];

    let mut servers: Vec<McpServer> = Vec::new();

    for config_path in &candidates {
        let p = Path::new(config_path);
        if !p.exists() { continue; }

        let Ok(contents) = std::fs::read_to_string(p) else { continue };
        let Ok(parsed) = serde_json::from_str::<ClaudeDesktopConfig>(&contents) else { continue };

        for (name, cfg) in parsed.mcp_servers {
            let reachable = check_command_exists(&cfg.command);
            servers.push(McpServer {
                id: format!("{name}@{config_path}"),
                name: name.clone(),
                command: cfg.command,
                args: cfg.args.unwrap_or_default(),
                source: config_path.clone(),
                reachable,
            });
        }
    }

    servers
}

fn check_command_exists(cmd: &str) -> bool {
    // If it's a full path, check if the file exists
    if cmd.starts_with('/') {
        return Path::new(cmd).exists();
    }
    // Otherwise use `which`
    std::process::Command::new("which")
        .arg(cmd)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}
