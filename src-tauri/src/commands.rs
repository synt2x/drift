use tauri::{AppHandle, Manager, WebviewWindow};

use crate::settings::{self, Settings};
use crate::timer;

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub version: String,
    pub name: String,
    pub config_path: String,
}

fn map_err(err: impl std::fmt::Display) -> String {
    err.to_string()
}

#[tauri::command]
pub fn get_settings() -> Result<Settings, String> {
    settings::load().map_err(map_err)
}

#[tauri::command]
pub fn save_settings(settings: Settings) -> Result<Settings, String> {
    let saved = settings::save(&settings).map_err(map_err)?;
    Ok(saved)
}

#[tauri::command]
pub fn get_app_info() -> Result<AppInfo, String> {
    let config_path = settings::config_file_path().map_err(map_err)?;
    Ok(AppInfo {
        version: env!("CARGO_PKG_VERSION").to_string(),
        name: "Drift".to_string(),
        config_path,
    })
}

#[tauri::command]
pub fn set_always_on_top(window: WebviewWindow, enabled: bool) -> Result<(), String> {
    window.set_always_on_top(enabled).map_err(map_err)
}

#[tauri::command]
pub fn show_main_window(app: AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window("main") {
        window.show().map_err(map_err)?;
        window.unminimize().map_err(map_err)?;
        window.set_focus().map_err(map_err)?;
    }
    Ok(())
}

#[tauri::command]
pub fn hide_main_window(window: WebviewWindow) -> Result<(), String> {
    window.hide().map_err(map_err)
}

#[tauri::command]
pub fn quit_app(app: AppHandle) {
    app.exit(0);
}

#[tauri::command]
pub fn normalize_duration(seconds: u32, snap_minutes: bool) -> u32 {
    timer::normalize_duration(seconds, snap_minutes)
}

#[tauri::command]
pub fn format_time(seconds: u32) -> String {
    timer::format_time(seconds)
}

#[tauri::command]
pub fn get_presets() -> Vec<u32> {
    timer::PRESETS_MINUTES.to_vec()
}
