mod commands;
mod settings;
mod timer;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager};

pub fn run() {
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            let _ = commands::show_main_window(app.clone());
        }))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show Drift", true, None::<&str>)?;
            let toggle =
                MenuItem::with_id(app, "toggle", "Start / Pause", true, Some("Ctrl+Shift+D"))?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &toggle, &quit])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .show_menu_on_left_click(false)
                .tooltip("Drift")
                .on_menu_event(|app, event| match event.id().as_ref() {
                    "show" => {
                        let _ = commands::show_main_window(app.clone());
                    }
                    "toggle" => {
                        let _ = app.emit("tray-toggle-timer", ());
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(window) = app.get_webview_window("main") {
                            let is_visible = window.is_visible().unwrap_or(false);
                            let is_focused = window.is_focused().unwrap_or(false);
                            if is_visible && is_focused {
                                let _ = window.hide();
                            } else {
                                let _ = window.show();
                                let _ = window.unminimize();
                                let _ = window.set_focus();
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }

            tray_builder.build(app)?;

            // Apply saved always-on-top setting on startup.
            if let Ok(saved) = settings::load() {
                if let Some(window) = app.get_webview_window("main") {
                    let _ = window.set_always_on_top(saved.always_on_top);
                }
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let close_to_tray = settings::load().map(|s| s.close_to_tray).unwrap_or(true);
                if close_to_tray {
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_settings,
            commands::save_settings,
            commands::get_app_info,
            commands::set_always_on_top,
            commands::show_main_window,
            commands::hide_main_window,
            commands::quit_app,
            commands::normalize_duration,
            commands::format_time,
            commands::get_presets,
        ]);

    builder
        .run(tauri::generate_context!())
        .expect("error while running Drift");
}
