/// Claude Code provider adapter
/// Uses the official Claude Code CLI via PTY and structured JSON output mode
/// Ref: https://docs.anthropic.com/en/docs/claude-code/sdk
use super::ProviderCapabilities;

pub fn capabilities() -> ProviderCapabilities {
    ProviderCapabilities {
        streaming: true,
        tool_use: true,
        file_attachments: true,
        context_management: true,
        session_resume: true,
        model_discovery: false, // models are set via config, not discovered via API
        usage_reporting: true,
        cancellation: true,
        vision: true,
        thinking: true,
    }
}

pub fn config_dir() -> Option<std::path::PathBuf> {
    let home = std::env::var("HOME").ok()?;
    let path = std::path::PathBuf::from(home).join(".claude");
    if path.exists() { Some(path) } else { None }
}

pub fn is_authenticated() -> bool {
    // Claude Code stores its auth in ~/.claude — presence of credentials file indicates auth
    config_dir()
        .map(|d| {
            d.join("credentials.json").exists() || d.join(".credentials.json").exists()
                || d.join("auth.json").exists()
        })
        .unwrap_or(false)
}
