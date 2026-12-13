use tauri::{AppHandle, Manager, WebviewWindowBuilder};

/// Close the transparent splash window and reveal the main window.
/// Idempotent: also called by the startup fallback timer in lib.rs.
pub fn reveal_main(app: &AppHandle) {
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.show();
        let _ = main.set_focus();
    }
    if let Some(splash) = app.get_webview_window("splash") {
        let _ = splash.close();
    }
}

#[tauri::command]
pub fn show_main(app: AppHandle) {
    reveal_main(&app);
}

#[tauri::command]
pub fn finish_splash(app: AppHandle) {
    tracing::info!("finish_splash");
    reveal_main(&app);
}

/// Re-open the splash window (Settings → Replay) and hide the main window.
#[tauri::command]
pub fn replay_splash(app: AppHandle) -> Result<(), String> {
    tracing::info!("replay_splash");
    if app.get_webview_window("splash").is_some() {
        return Ok(());
    }
    let cfg = app
        .config()
        .app
        .windows
        .iter()
        .find(|w| w.label == "splash")
        .cloned()
        .ok_or("splash window config missing")?;
    WebviewWindowBuilder::from_config(&app, &cfg)
        .and_then(|b| b.build())
        .map_err(|e| e.to_string())?;
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.hide();
    }
    Ok(())
}
