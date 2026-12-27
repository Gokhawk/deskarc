mod commands;
mod engine;
mod i18n;
mod model;
mod notify;
mod palette;
mod platform;
mod store;
mod timer;
mod tray;

use engine::Engine;
use platform::PlatformInfo;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::Arc;
use tauri::{Manager, WindowEvent};

pub fn run() {
    tauri::Builder::default()
        // Must be the first plugin. A second launch brings back the window,
        // which also helps on desktops without a tray.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            platform::show_window(app);
        }))
        .setup(|app| {
            let handle = app.handle();
            // libappindicator is loaded at runtime and panics if it is missing;
            // the app is still usable without a tray.
            let tray = match catch_unwind(AssertUnwindSafe(|| tray::build(handle))) {
                Ok(Ok(tray)) => Some(tray),
                Ok(Err(e)) => {
                    eprintln!("system tray unavailable: {e}");
                    None
                }
                Err(_) => {
                    eprintln!("system tray unavailable: libayatana-appindicator is missing");
                    None
                }
            };
            let info = PlatformInfo {
                wayland: platform::is_wayland(),
                tray: tray.is_some(),
                system_language: i18n::system_language(),
            };
            let engine = Engine::new(handle, info)?;
            app.manage(Arc::clone(&engine));
            std::thread::Builder::new()
                .name("engine".into())
                .spawn(move || engine.run(tray))?;
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let engine = window.state::<Arc<Engine>>();
                if engine.close_to_tray() {
                    api.prevent_close();
                    if window.hide().is_ok() {
                        engine.set_window_visible(false);
                    }
                } else {
                    window.app_handle().exit(0);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_snapshot,
            commands::start,
            commands::pause,
            commands::toggle,
            commands::reset,
            commands::skip,
            commands::add_five_minutes,
            commands::update_settings,
            commands::set_active_task,
            commands::select_task,
            commands::delete_task,
            commands::set_mini_mode,
        ])
        .run(tauri::generate_context!())
        .expect("error while running the application");
}
