//! In-game overlay: a separate small window on top of the game. It does not touch the game process
//! (no injection, no memory reads): it is an ordinary always-on-top, transparent, click-through window.
//! The game must run in borderless mode for any window to show above it.
//! The main window sends it the data to show through Tauri events; the overlay never polls anything.

use tauri::{AppHandle, LogicalPosition, LogicalSize, Manager, WebviewUrl, WebviewWindowBuilder};

const LABEL: &str = "overlay";
const WIDTH: f64 = 300.0;
const HEIGHT: f64 = 250.0;
const MARGIN: f64 = 16.0;

/// Top-left corner of the overlay for a placement name, in logical pixels of the primary monitor.
fn position(app: &AppHandle, place: &str) -> LogicalPosition<f64> {
    let (w, h) = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| {
            let s = m.size().to_logical::<f64>(m.scale_factor());
            (s.width, s.height)
        })
        .unwrap_or((1920.0, 1080.0));
    match place {
        // Above the minimap and the shop button, away from the scoreboard.
        "right" => LogicalPosition::new(w - WIDTH - MARGIN, (h - HEIGHT) / 2.0 - 60.0),
        "top-right" => LogicalPosition::new(w - WIDTH - MARGIN, 120.0),
        _ => LogicalPosition::new(MARGIN, 140.0), // "left": under the team portraits
    }
}

#[tauri::command]
pub fn overlay_show(app: AppHandle, place: String) -> Result<(), String> {
    let pos = position(&app, &place);
    if let Some(w) = app.get_webview_window(LABEL) {
        w.set_position(pos).map_err(|e| e.to_string())?;
        return w.show().map_err(|e| e.to_string());
    }
    let w = WebviewWindowBuilder::new(&app, LABEL, WebviewUrl::App("index.html?overlay".into()))
        .title("lolstats overlay")
        .inner_size(WIDTH, HEIGHT)
        .position(pos.x, pos.y)
        .decorations(false)
        .transparent(true)
        .shadow(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .focused(false)
        .build()
        .map_err(|e| e.to_string())?;
    // Clicks go through to the game.
    w.set_ignore_cursor_events(true).map_err(|e| e.to_string())?;
    let _ = w.set_size(LogicalSize::new(WIDTH, HEIGHT));
    Ok(())
}

#[tauri::command]
pub fn overlay_hide(app: AppHandle) -> Result<(), String> {
    if let Some(w) = app.get_webview_window(LABEL) {
        w.close().map_err(|e| e.to_string())?;
    }
    Ok(())
}
