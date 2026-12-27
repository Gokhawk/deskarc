//! Window handling and platform differences.
use crate::engine::Engine;
use crate::i18n::Language;
use crate::model::{Settings, Theme};
use serde::Serialize;
use std::sync::Arc;
use tauri::{AppHandle, LogicalSize, Manager, WebviewWindow};

const NORMAL_SIZE: LogicalSize<f64> = LogicalSize::new(420.0, 740.0);
const NORMAL_MIN: LogicalSize<f64> = LogicalSize::new(360.0, 560.0);
const MINI_SIZE: LogicalSize<f64> = LogicalSize::new(300.0, 120.0);

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformInfo {
    /// Wayland clients cannot place themselves above other windows.
    pub wayland: bool,
    pub tray: bool,
    /// Used while the language setting is "system".
    pub system_language: Language,
}

/// True if GTK will pick the Wayland backend (not XWayland).
#[cfg(target_os = "linux")]
pub fn is_wayland() -> bool {
    let env = |k| std::env::var(k).unwrap_or_default();
    let wayland_session = !env("WAYLAND_DISPLAY").is_empty() || env("XDG_SESSION_TYPE") == "wayland";
    wayland_session && !env("GDK_BACKEND").starts_with("x11")
}

#[cfg(not(target_os = "linux"))]
pub fn is_wayland() -> bool {
    false
}

fn window(app: &AppHandle) -> Option<WebviewWindow> {
    app.get_webview_window("main")
}

fn log(result: tauri::Result<()>) {
    if let Err(e) = result {
        eprintln!("window operation failed: {e}");
    }
}

pub fn show_window(app: &AppHandle) {
    if let Some(w) = window(app) {
        log(w.show());
        log(w.unminimize());
        log(w.set_focus());
        app.state::<Arc<Engine>>().set_window_visible(true);
    }
}

pub fn apply_window_settings(
    app: &AppHandle,
    platform: PlatformInfo,
    new: &Settings,
    old: Option<&Settings>,
) {
    let Some(w) = window(app) else { return };
    if old.map(|o| o.theme) != Some(new.theme) {
        log(w.set_theme(match new.theme {
            Theme::System => None,
            Theme::Dark => Some(tauri::Theme::Dark),
            Theme::Light => Some(tauri::Theme::Light),
        }));
    }
    if !platform.wayland && old.map_or(new.always_on_top, |o| o.always_on_top != new.always_on_top) {
        log(w.set_always_on_top(new.always_on_top));
    }
}

pub fn resize_for_mode(app: &AppHandle, mini: bool) -> tauri::Result<()> {
    let Some(w) = window(app) else { return Ok(()) };
    if w.is_maximized()? {
        w.unmaximize()?;
    }
    let (min, size) = if mini { (MINI_SIZE, MINI_SIZE) } else { (NORMAL_MIN, NORMAL_SIZE) };
    w.set_min_size(Some(min))?;
    w.set_size(size)
}
