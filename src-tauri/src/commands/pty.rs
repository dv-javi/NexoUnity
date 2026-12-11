use portable_pty::{CommandBuilder, NativePtySystem, PtySize, PtySystem};
use serde::Serialize;
use std::collections::HashMap;
use std::io::{Read, Write};
use std::sync::{Arc, Mutex};
use tauri::{Emitter, Manager};
use uuid::Uuid;

#[derive(Debug, Serialize)]
pub struct PtySession {
    pub id: String,
}

#[derive(Debug, Serialize)]
pub struct PtyResult {
    pub success: bool,
    pub error: Option<String>,
}

pub struct PtyHandle {
    pub writer: Box<dyn Write + Send>,
    pub master: Box<dyn portable_pty::MasterPty + Send>,
}

pub type PtySessionsState = Arc<Mutex<HashMap<String, PtyHandle>>>;

#[tauri::command]
pub async fn create_pty_session(
    app: tauri::AppHandle,
    shell: Option<String>,
    cwd: Option<String>,
    rows: u16,
    cols: u16,
) -> Result<PtySession, String> {
    let session_id = Uuid::new_v4().to_string();

    let shell_path = shell
        .unwrap_or_else(|| std::env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string()));
    let cwd_path = cwd
        .unwrap_or_else(|| std::env::var("HOME").unwrap_or_else(|_| "/".to_string()));

    let pty_sys = NativePtySystem::default();
    let pair = pty_sys
        .openpty(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 })
        .map_err(|e| e.to_string())?;

    let mut cmd = CommandBuilder::new(&shell_path);
    cmd.cwd(&cwd_path);
    cmd.env("TERM", "xterm-256color");
    cmd.env("COLORTERM", "truecolor");

    let mut child = pair.slave.spawn_command(cmd).map_err(|e| e.to_string())?;
    let master = pair.master;
    let writer = master.take_writer().map_err(|e| e.to_string())?;
    let reader = master.try_clone_reader().map_err(|e| e.to_string())?;

    // Reader thread — emits data events to frontend
    let app_handle = app.clone();
    let emit_id = session_id.clone();
    std::thread::spawn(move || {
        let mut buf = [0u8; 4096];
        let mut reader = reader;
        loop {
            match reader.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => {
                    let data = String::from_utf8_lossy(&buf[..n]).into_owned();
                    let _ = app_handle.emit(&format!("pty:data:{emit_id}"), data);
                }
                Err(_) => break,
            }
        }
    });

    // Child exit monitor
    let app_handle = app.clone();
    let exit_id = session_id.clone();
    std::thread::spawn(move || {
        let _ = child.wait();
        let _ = app_handle.emit(&format!("pty:exit:{exit_id}"), ());
    });

    app.state::<PtySessionsState>()
        .lock()
        .unwrap()
        .insert(session_id.clone(), PtyHandle { writer, master });

    Ok(PtySession { id: session_id })
}

#[tauri::command]
pub async fn write_pty(
    app: tauri::AppHandle,
    session_id: String,
    data: String,
) -> PtyResult {
    let sessions = app.state::<PtySessionsState>();
    let mut guard = sessions.lock().unwrap();
    match guard.get_mut(&session_id) {
        Some(h) => match h.writer.write_all(data.as_bytes()) {
            Ok(_) => PtyResult { success: true, error: None },
            Err(e) => PtyResult { success: false, error: Some(e.to_string()) },
        },
        None => PtyResult { success: false, error: Some("session not found".to_string()) },
    }
}

#[tauri::command]
pub async fn resize_pty(
    app: tauri::AppHandle,
    session_id: String,
    rows: u16,
    cols: u16,
) -> PtyResult {
    let sessions = app.state::<PtySessionsState>();
    let guard = sessions.lock().unwrap();
    match guard.get(&session_id) {
        Some(h) => match h.master.resize(PtySize { rows, cols, pixel_width: 0, pixel_height: 0 }) {
            Ok(_) => PtyResult { success: true, error: None },
            Err(e) => PtyResult { success: false, error: Some(e.to_string()) },
        },
        None => PtyResult { success: false, error: Some("session not found".to_string()) },
    }
}

#[tauri::command]
pub async fn close_pty(app: tauri::AppHandle, session_id: String) -> PtyResult {
    let sessions = app.state::<PtySessionsState>();
    let removed = sessions.lock().unwrap().remove(&session_id);
    PtyResult {
        success: removed.is_some(),
        error: if removed.is_none() { Some("session not found".to_string()) } else { None },
    }
}
