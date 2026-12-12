/// The notch: a small always-on-top window centred at the top of the main screen, over the
/// MacBook notch (or as a pill under the menu bar on Macs without one). Collapsed it is about
/// the notch's size; clicked, it grows downward into a panel.
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, WebviewUrl, WebviewWindow, WebviewWindowBuilder};

const PREFIX: &str = "notch-";
const COLLAPSED: (f64, f64) = (300.0, 37.0);
const EXPANDED: (f64, f64) = (440.0, 210.0);

/// Centre a window of `size` at the top of its screen.
fn place(win: &WebviewWindow, m: &tauri::Monitor, (w, h): (f64, f64)) {
    // Physical pixels: each screen may have its own scale (Retina laptop + external monitor).
    let scale = m.scale_factor();
    let (pw, ph) = ((w * scale).round() as u32, (h * scale).round() as u32);
    let x = m.position().x + (m.size().width as i32 - pw as i32) / 2;
    let _ = win.set_size(PhysicalSize::new(pw, ph));
    let _ = win.set_position(PhysicalPosition::new(x, m.position().y));
}

/// Above the menu bar, on every Space and next to full-screen apps, like the notch itself.
#[cfg(target_os = "macos")]
fn float_over_menu_bar(win: &WebviewWindow) {
    use objc2_app_kit::{NSWindow, NSWindowCollectionBehavior};
    let Ok(ptr) = win.ns_window() else { return };
    let ptr = ptr as usize;
    let _ = win.run_on_main_thread(move || {
        // SAFETY: Tauri hands out the live NSWindow of this window; we are on the main thread.
        let ns = unsafe { &*(ptr as *const NSWindow) };
        ns.setLevel(25 + 1); // NSStatusWindowLevel + 1: over the menu bar
        ns.setCollectionBehavior(
            NSWindowCollectionBehavior::CanJoinAllSpaces
                | NSWindowCollectionBehavior::Stationary
                | NSWindowCollectionBehavior::FullScreenAuxiliary
                | NSWindowCollectionBehavior::IgnoresCycle,
        );
        ns.setHasShadow(false);
    });
}

/// One notch per screen.
/// shortcut: screens are read when the notch is turned on; a screen plugged in later gets one
/// the next time the app starts or the notch is switched off and on.
#[tauri::command]
pub fn notch_show(app: AppHandle, visible: bool) -> Result<(), String> {
    tracing::info!(visible, "notch_show");
    for (label, w) in app.webview_windows() {
        if label.starts_with(PREFIX) {
            let _ = w.close();
        }
    }
    if !visible {
        return Ok(());
    }
    watch_cursor(app.clone());
    for (i, m) in app.available_monitors().map_err(|e| e.to_string())?.into_iter().enumerate() {
        {
            let win = WebviewWindowBuilder::new(&app, format!("{PREFIX}{i}"), WebviewUrl::App("index.html".into()))
                .title("Nexo Unity")
                .decorations(false)
                .transparent(true)
                .shadow(false)
                .resizable(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .focused(false)
                .accept_first_mouse(true)
                .visible_on_all_workspaces(true)
                .inner_size(COLLAPSED.0, COLLAPSED.1)
                .build()
                .map_err(|e| e.to_string())?;
            place(&win, &m, COLLAPSED);
            #[cfg(target_os = "macos")]
            float_over_menu_bar(&win);
        }
    }
    Ok(())
}

/// Grows or shrinks the notch that called it, on its own screen. `focus` only on a click:
/// opening on hover must not take the keyboard from the app the user is in.
#[tauri::command]
pub fn notch_expand(window: WebviewWindow, expanded: bool, focus: Option<bool>) {
    if let Ok(Some(m)) = window.current_monitor() {
        place(&window, &m, if expanded { EXPANDED } else { COLLAPSED });
    }
    if expanded && focus.unwrap_or(false) {
        let _ = window.set_focus();
    }
}

/// Tells each notch when the cursor enters or leaves it (`notch:hover`), wherever the focus is:
/// the web view only sees the mouse while its window is active.
fn watch_cursor(app: AppHandle) {
    use std::sync::atomic::{AtomicBool, Ordering};
    static STARTED: AtomicBool = AtomicBool::new(false);
    if STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    std::thread::spawn(move || {
        let mut inside: std::collections::HashMap<String, bool> = Default::default();
        loop {
            std::thread::sleep(std::time::Duration::from_millis(60));
            let Ok(c) = app.cursor_position() else { continue };
            for (label, w) in app.webview_windows() {
                if !label.starts_with(PREFIX) {
                    continue;
                }
                let (Ok(p), Ok(sz)) = (w.outer_position(), w.outer_size()) else { continue };
                let now = hit((c.x, c.y), (p.x as f64, p.y as f64, sz.width as f64, sz.height as f64));
                if inside.insert(label.clone(), now) != Some(now) {
                    let _ = w.emit_to(&label, "notch:hover", now);
                }
            }
        }
    });
}

/// Cursor inside the window's rectangle, with a few pixels of slack below it.
fn hit((cx, cy): (f64, f64), (x, y, w, h): (f64, f64, f64, f64)) -> bool {
    cx >= x && cx <= x + w && cy >= y - 2.0 && cy <= y + h + 6.0
}

#[cfg(test)]
mod tests {
    #[test]
    fn hit_test() {
        let r = (100.0, 0.0, 300.0, 37.0);
        assert!(super::hit((250.0, 0.0), r));
        assert!(super::hit((250.0, 40.0), r));
        assert!(!super::hit((50.0, 10.0), r));
        assert!(!super::hit((250.0, 60.0), r));
    }
}
