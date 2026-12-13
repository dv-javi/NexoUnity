//! Claude Code's own chat history (~/.claude/projects/<folder>/<id>.jsonl), so Nexo lists and
//! continues the same chats the Claude app shows.

use serde::Serialize;
use serde_json::Value;
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Chat {
    pub id: String,
    pub title: String,
    /// Unix seconds of the last write.
    pub updated: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatProject {
    pub path: String,
    pub name: String,
    pub chats: Vec<Chat>,
}

#[derive(Serialize)]
pub struct ChatMessage {
    pub role: &'static str,
    pub text: String,
}

fn projects_dir() -> Option<PathBuf> {
    Some(PathBuf::from(std::env::var("HOME").ok()?).join(".claude/projects"))
}

/// Text of a user/assistant line, or None for tool calls, tool results, meta and system-injected
/// lines (those start with "<", e.g. <command-name>, <system-reminder>).
fn text_of(v: &Value) -> Option<String> {
    if v.get("isMeta").and_then(Value::as_bool) == Some(true) || v.get("isSidechain").and_then(Value::as_bool) == Some(true) {
        return None;
    }
    let content = v.get("message")?.get("content")?;
    let text = match content {
        Value::String(s) => s.clone(),
        Value::Array(blocks) => blocks
            .iter()
            .filter(|b| b.get("type").and_then(Value::as_str) == Some("text"))
            .filter_map(|b| b.get("text").and_then(Value::as_str))
            .collect::<Vec<_>>()
            .join("\n"),
        _ => return None,
    };
    let text = text.trim();
    (!text.is_empty() && !text.starts_with('<')).then(|| text.to_string())
}

/// Head (cwd, first prompt) and tail (latest custom title) of a transcript; these files grow to
/// tens of MB, so only the ends are read.
fn summarize(file: &Path) -> Option<(String, String)> {
    let mut f = std::fs::File::open(file).ok()?;
    let len = f.metadata().ok()?.len();
    let mut head = vec![0; len.min(256 * 1024) as usize];
    f.read_exact(&mut head).ok()?;
    let (mut cwd, mut first) = (None, None);
    for line in String::from_utf8_lossy(&head).lines() {
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        if cwd.is_none() {
            cwd = v.get("cwd").and_then(Value::as_str).map(String::from);
        }
        if first.is_none() && v.get("type").and_then(Value::as_str) == Some("user") {
            first = text_of(&v);
        }
        if cwd.is_some() && first.is_some() {
            break;
        }
    }
    let tail_len = len.min(512 * 1024);
    f.seek(SeekFrom::Start(len - tail_len)).ok()?;
    let mut tail = vec![];
    f.read_to_end(&mut tail).ok()?;
    let title = String::from_utf8_lossy(&tail)
        .lines()
        .rev()
        .filter_map(|l| serde_json::from_str::<Value>(l).ok())
        .find_map(|v| match v.get("type").and_then(Value::as_str) {
            Some("custom-title") => v.get("customTitle").and_then(Value::as_str).map(String::from),
            Some("summary") => v.get("summary").and_then(Value::as_str).map(String::from),
            _ => None,
        })
        .or(first)?;
    let title: String = title.lines().next().unwrap_or_default().chars().take(80).collect();
    Some((cwd?, title))
}

#[tauri::command]
pub async fn chats_list() -> Vec<ChatProject> {
    tokio::task::spawn_blocking(|| {
        let mut projects: Vec<ChatProject> = vec![];
        let Some(root) = projects_dir() else { return projects };
        for dir in std::fs::read_dir(root).into_iter().flatten().flatten() {
            for e in std::fs::read_dir(dir.path()).into_iter().flatten().flatten() {
                let p = e.path();
                if p.extension().and_then(|x| x.to_str()) != Some("jsonl") {
                    continue;
                }
                let Some((cwd, title)) = summarize(&p) else { continue };
                if !Path::new(&cwd).is_dir() {
                    continue; // a temporary folder that is gone: nothing to reopen
                }
                let updated = e.metadata().and_then(|m| m.modified()).ok()
                    .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                    .map_or(0, |d| d.as_secs() as i64);
                let id = p.file_stem().unwrap_or_default().to_string_lossy().to_string();
                let chat = Chat { id, title, updated };
                match projects.iter_mut().find(|pr| pr.path == cwd) {
                    Some(pr) => pr.chats.push(chat),
                    None => projects.push(ChatProject {
                        name: Path::new(&cwd).file_name().map_or(cwd.clone(), |n| n.to_string_lossy().to_string()),
                        path: cwd,
                        chats: vec![chat],
                    }),
                }
            }
        }
        for p in &mut projects {
            p.chats.sort_by(|a, b| b.updated.cmp(&a.updated));
        }
        projects.sort_by(|a, b| b.chats[0].updated.cmp(&a.chats[0].updated));
        projects
    })
    .await
    .unwrap_or_default()
}

/// The visible conversation of one chat: prompts and Claude's text replies, oldest first.
#[tauri::command]
pub async fn chat_messages(id: String) -> Vec<ChatMessage> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-') {
        return vec![];
    }
    tokio::task::spawn_blocking(move || {
        let root = projects_dir()?;
        let file = std::fs::read_dir(root).ok()?.flatten()
            .map(|d| d.path().join(format!("{id}.jsonl")))
            .find(|p| p.is_file())?;
        Some(parse_messages(&std::fs::read_to_string(file).ok()?))
    })
    .await
    .ok()
    .flatten()
    .unwrap_or_default()
}

fn parse_messages(text: &str) -> Vec<ChatMessage> {
    let mut out: Vec<ChatMessage> = vec![];
    for line in text.lines() {
        let Ok(v) = serde_json::from_str::<Value>(line) else { continue };
        let role = match v.get("type").and_then(Value::as_str) {
            Some("user") => "user",
            Some("assistant") => "assistant",
            _ => continue,
        };
        let Some(t) = text_of(&v) else { continue };
        // Claude streams one reply as several lines; show it as one bubble.
        match out.last_mut() {
            Some(last) if last.role == "assistant" && role == "assistant" => {
                last.text.push_str("\n\n");
                last.text.push_str(&t);
            }
            _ => out.push(ChatMessage { role, text: t }),
        }
    }
    let skip = out.len().saturating_sub(400);
    out.split_off(skip)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_title_cwd_and_visible_messages() {
        let dir = std::env::temp_dir().join(format!("nexo-chats-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let f = dir.join("abc.jsonl");
        let lines = [
            r#"{"type":"user","cwd":"/p/app","message":{"content":"<command-name>/init</command-name>"}}"#,
            r#"{"type":"user","cwd":"/p/app","message":{"content":"arregla el login"}}"#,
            r#"{"type":"assistant","message":{"content":[{"type":"text","text":"Miro el código."},{"type":"tool_use","name":"Read"}]}}"#,
            r#"{"type":"user","message":{"content":[{"type":"tool_result","content":"..."}]}}"#,
            r#"{"type":"assistant","message":{"content":[{"type":"text","text":"Arreglado."}]}}"#,
            r#"{"type":"custom-title","customTitle":"Login roto"}"#,
        ];
        std::fs::write(&f, lines.join("\n")).unwrap();
        assert_eq!(summarize(&f), Some(("/p/app".into(), "Login roto".into())));
        let m = parse_messages(&lines.join("\n"));
        assert_eq!(m.len(), 2);
        assert_eq!((m[0].role, m[0].text.as_str()), ("user", "arregla el login"));
        assert_eq!(m[1].text, "Miro el código.\n\nArreglado.");
        std::fs::remove_dir_all(dir).ok();
    }
}
