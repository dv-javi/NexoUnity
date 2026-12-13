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
    // Claude Code only: continue an earlier conversation, and tools the user has just allowed.
    resume: Option<String>,
    allowed_tools: Option<Vec<String>>,
    // Claude Code's --permission-mode: default, acceptEdits, auto, plan or bypassPermissions.
    permission_mode: Option<String>,
) -> Result<AgentSessionResult, String> {
    if permission_mode.as_deref().is_some_and(|m| !["default", "acceptEdits", "auto", "plan", "bypassPermissions"].contains(&m)) {
        return Err("Modo de permisos no válido".into());
    }
    let token = |t: &String| !t.is_empty() && !t.starts_with('-') && t.chars().all(|c| c.is_ascii_alphanumeric() || "_-:".contains(c));
    if resume.iter().chain(allowed_tools.iter().flatten()).any(|t| !token(t)) {
        return Err("Petición no válida".into());
    }
    let (cmd_name, args) = match provider_id.as_str() {
        "claude-code" => {
            let mut a = vec![
                "--output-format".to_string(),
                "stream-json".to_string(),
                "--verbose".to_string(),
                // Print mode can't show the multiple-choice card; Claude asks in its reply instead.
                "--disallowedTools".to_string(),
                "AskUserQuestion".to_string(),
                // What the Claude app adds for a chat: the person's language, Markdown, plain questions.
                "--append-system-prompt".to_string(),
                CHAT_PROMPT.to_string(),
            ];
            if let Some(m) = permission_mode {
                a.extend(["--permission-mode".to_string(), m]);
            }
            if let Some(id) = resume {
                a.extend(["--resume".to_string(), id]);
            }
            if let Some(tools) = allowed_tools.filter(|t| !t.is_empty()) {
                a.push("--allowedTools".to_string());
                a.extend(tools);
            }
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
    let parse = provider_id == "claude-code";
    let result_provider = provider_id.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        let mut reader = reader;
        let (mut pending, mut tally) = (String::new(), Tally::default());
        // Every run ends with one agent:result carrying the whole reply; providers without a
        // result event (Codex, Gemini) get one built from their output when it ends.
        let (mut reply, mut done) = (String::new(), false);
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).into_owned();
                    if parse {
                        // stream-json: one event per line; the last one carries the summary, tokens and denials.
                        pending.push_str(&data);
                        while let Some(i) = pending.find('\n') {
                            let line: String = pending.drain(..=i).collect();
                            if let Some(text) = visible(&line) {
                                reply.push_str(&text);
                                let _ = app_clone.emit(&format!("agent:data:{emit_id}"), text);
                            }
                            if let Some(mut r) = tally.line(&line) {
                                r.session_id = emit_id.clone();
                                r.provider_id = result_provider.clone();
                                r.reply = reply.trim().to_string();
                                done = true;
                                let _ = app_clone.emit("agent:result", r);
                            }
                        }
                    } else {
                        reply.push_str(&strip_ansi(&data));
                        let _ = app_clone.emit(&format!("agent:data:{emit_id}"), data);
                    }
                }
                Err(_) => break,
            }
        }
        if !done {
            let reply = reply.trim().to_string();
            let _ = app_clone.emit("agent:result", AgentResult {
                session_id: emit_id,
                provider_id: result_provider,
                summary: reply.chars().rev().take(600).collect::<Vec<_>>().into_iter().rev().collect(),
                reply,
                ..Default::default()
            });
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


// ── Result of a Claude Code run (for the notch and the session list) ─────────

#[derive(Debug, Serialize, Clone, PartialEq)]
pub struct Denial {
    pub tool: String,
    pub detail: String,
}

#[derive(Debug, Serialize, Clone, PartialEq, Default)]
#[serde(rename_all = "camelCase")]
pub struct AgentResult {
    pub session_id: String,
    pub provider_id: String,
    /// Claude's own conversation id, to `--resume` it.
    pub agent_session_id: Option<String>,
    pub summary: String,
    pub tools: Vec<(String, u32)>,
    pub denials: Vec<Denial>,
    pub input_tokens: u64,
    pub output_tokens: u64,
    pub is_error: bool,
    /// Everything the run showed (as in the chat), to keep in the chat's history.
    pub reply: String,
}

const CHAT_PROMPT: &str = "You are talking to the user in the Nexo Unity chat. Always reply in the language the user writes in. \
Format replies in Markdown. If you need the user to choose or confirm something, ask it plainly in your reply and end your turn: they answer in the chat.";

/// Terminal output without colour/cursor escape sequences (ESC [ … letter, ESC ] … BEL) or CRs.
fn strip_ansi(s: &str) -> String {
    let (mut out, mut it) = (String::new(), s.chars().peekable());
    while let Some(c) = it.next() {
        match c {
            '\x1b' => match it.next() {
                Some('[') => { for d in it.by_ref() { if d.is_ascii_alphabetic() || d == '~' { break; } } }
                Some(']') => { for d in it.by_ref() { if d == '\x07' { break; } } }
                _ => {}
            },
            '\r' => {}
            _ => out.push(c),
        }
    }
    out
}

/// What a person should see of one stream-json line: Claude's text, a short note per tool it
/// uses, or the error it ended with. Hooks, init, usage and tool results stay hidden.
fn visible(line: &str) -> Option<String> {
    let v: serde_json::Value = serde_json::from_str(line.trim()).ok()?;
    match v.get("type")?.as_str()? {
        "assistant" => {
            let parts: Vec<String> = v.pointer("/message/content")?.as_array()?.iter().filter_map(|c| {
                match c.get("type")?.as_str()? {
                    "text" => Some(c.get("text")?.as_str()?.to_string()),
                    "tool_use" => {
                        // "› Bash · git status": the tool, then what it was for or worked on.
                        let input = c.get("input");
                        let detail = ["description", "command", "file_path", "pattern", "url", "path"].iter()
                            .find_map(|k| input?.get(*k)?.as_str())
                            .map(|d| d.lines().next().unwrap_or_default().chars().take(90).collect::<String>());
                        let name = c.get("name")?.as_str()?;
                        Some(match detail {
                            Some(d) if !d.is_empty() => format!("› {name} · {d}"),
                            _ => format!("› {name}"),
                        })
                    }
                    _ => None,
                }
            }).collect();
            (!parts.is_empty()).then(|| format!("{}\n\n", parts.join("\n\n")))
        }
        "result" if v.get("is_error").and_then(|e| e.as_bool()) == Some(true) => {
            Some(format!("Error: {}\n", v.get("result").and_then(|r| r.as_str()).unwrap_or("el agente terminó con un error")))
        }
        _ => None,
    }
}

/// Counts the tools a run used and turns its final `result` event into an AgentResult.
#[derive(Default)]
struct Tally {
    tools: Vec<(String, u32)>,
}

impl Tally {
    fn line(&mut self, line: &str) -> Option<AgentResult> {
        let v: serde_json::Value = serde_json::from_str(line.trim()).ok()?;
        let s = |v: &serde_json::Value, k: &str| v.get(k).and_then(|x| x.as_str()).map(String::from);
        match v.get("type")?.as_str()? {
            "assistant" => {
                for c in v.pointer("/message/content").and_then(|c| c.as_array()).into_iter().flatten() {
                    if c.get("type").and_then(|t| t.as_str()) == Some("tool_use") {
                        let name = s(c, "name").unwrap_or_default();
                        match self.tools.iter_mut().find(|(n, _)| *n == name) {
                            Some((_, k)) => *k += 1,
                            None => self.tools.push((name, 1)),
                        }
                    }
                }
                None
            }
            "result" => {
                let u = |k: &str| v.pointer(&format!("/usage/{k}")).and_then(|x| x.as_u64()).unwrap_or(0);
                let denials = v.get("permission_denials").and_then(|d| d.as_array()).into_iter().flatten().map(|d| {
                    let input = d.get("tool_input").cloned().unwrap_or_default();
                    // The most telling field: the command, the file, the URL…
                    let detail = ["command", "file_path", "url", "pattern", "path"].iter()
                        .find_map(|k| s(&input, k))
                        .unwrap_or_default();
                    Denial { tool: s(d, "tool_name").unwrap_or_default(), detail: detail.chars().take(160).collect() }
                }).collect();
                Some(AgentResult {
                    session_id: String::new(),
                    provider_id: String::new(),
                    agent_session_id: s(&v, "session_id"),
                    summary: s(&v, "result").unwrap_or_default().chars().take(600).collect(),
                    tools: std::mem::take(&mut self.tools),
                    denials,
                    input_tokens: u("input_tokens") + u("cache_creation_input_tokens") + u("cache_read_input_tokens"),
                    output_tokens: u("output_tokens"),
                    is_error: v.get("is_error").and_then(|x| x.as_bool()).unwrap_or(false),
                    reply: String::new(),
                })
            }
            _ => None,
        }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn strips_terminal_escapes() {
        assert_eq!(strip_ansi("\x1b[1;32mhola\x1b[0m\r\n\x1b]0;title\x07fin"), "hola\nfin");
    }

    #[test]
    fn shows_only_text_tools_and_errors() {
        assert_eq!(visible(r#"{"type":"system","subtype":"hook_started"}"#), None);
        assert_eq!(
            visible(r#"{"type":"assistant","message":{"content":[{"type":"thinking","thinking":"x"},{"type":"text","text":"Hecho."},{"type":"tool_use","name":"Bash","input":{"command":"ls -la\nmore","description":"List files"}}]}}"#).as_deref(),
            Some("Hecho.\n\n› Bash · List files\n\n")
        );
        assert_eq!(visible(r#"{"type":"user","message":{"content":[{"type":"tool_result"}]}}"#), None);
        assert_eq!(visible(r#"{"type":"result","is_error":false,"result":"ok"}"#), None);
        assert!(visible(r#"{"type":"result","is_error":true,"result":"sin saldo"}"#).unwrap().contains("sin saldo"));
    }

    use super::*;

    #[test]
    fn reads_tools_tokens_and_denials_from_stream_json() {
        let mut t = Tally::default();
        assert!(t.line(r#"{"type":"system","subtype":"init"}"#).is_none());
        assert!(t.line(r#"{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Edit"},{"type":"text","text":"x"}]}}"#).is_none());
        assert!(t.line(r#"{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Edit"},{"type":"tool_use","name":"Bash"}]}}"#).is_none());
        let r = t.line(r#"{"type":"result","is_error":false,"result":"Listo: tests verdes.","session_id":"abc-1","usage":{"input_tokens":10,"cache_read_input_tokens":90,"output_tokens":5},"permission_denials":[{"tool_name":"Bash","tool_input":{"command":"npm publish"}}]}"#).unwrap();
        assert_eq!(r.summary, "Listo: tests verdes.");
        assert_eq!(r.agent_session_id.as_deref(), Some("abc-1"));
        assert_eq!(r.tools, vec![("Edit".into(), 2), ("Bash".into(), 1)]);
        assert_eq!((r.input_tokens, r.output_tokens), (100, 5));
        assert_eq!(r.denials, vec![Denial { tool: "Bash".into(), detail: "npm publish".into() }]);
        assert!(t.line("not json").is_none());
    }
}
