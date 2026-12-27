//! System tray. On Linux this is a StatusNotifierItem (libayatana-appindicator).
use crate::engine::Engine;
use crate::i18n::Language;
use crate::model::Mode;
use crate::palette::Palette;
use crate::platform;
use crate::timer::{Status, TimerSnapshot};
use std::cell::RefCell;
use std::sync::Arc;
use tauri::image::Image;
use tauri::menu::{MenuBuilder, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

const ICON_SIZE: u32 = 64;
/// The icon is redrawn only when the ring visibly changes.
const RING_STEPS: u64 = 48;

type IconKey = (Palette, Mode, Status, u64);

pub struct Tray {
    icon: TrayIcon,
    status: MenuItem<Wry>,
    toggle: MenuItem<Wry>,
    show: MenuItem<Wry>,
    quit: MenuItem<Wry>,
    shown: RefCell<Shown>,
}

#[derive(Default)]
struct Shown {
    status: String,
    toggle: &'static str,
    language: Option<Language>,
    icon: Option<IconKey>,
}

pub fn build(app: &AppHandle) -> tauri::Result<Tray> {
    // Labels are filled in by the first `update`.
    let status = MenuItem::with_id(app, "status", "DeskArc", false, None::<&str>)?;
    let toggle = MenuItem::with_id(app, "toggle", "", true, None::<&str>)?;
    let show = MenuItem::with_id(app, "show", "", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "", true, None::<&str>)?;
    let menu = MenuBuilder::new(app)
        .item(&status)
        .item(&PredefinedMenuItem::separator(app)?)
        .items(&[&toggle, &show])
        .item(&PredefinedMenuItem::separator(app)?)
        .item(&quit)
        .build()?;
    let icon = TrayIconBuilder::with_id("main")
        .icon(draw_icon((Palette::Clay, Mode::Work, Status::Idle, RING_STEPS)))
        .tooltip("DeskArc")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "toggle" => app.state::<Arc<Engine>>().with_timer(|t, now, _| t.toggle(now)),
            "show" => platform::show_window(app),
            "quit" => app.exit(0),
            _ => {}
        })
        // Not delivered on Linux, where a click always opens the menu.
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                platform::show_window(tray.app_handle());
            }
        })
        .build(app)?;
    Ok(Tray { icon, status, toggle, show, quit, shown: RefCell::default() })
}

impl Tray {
    pub fn update(&self, t: &TimerSnapshot, palette: Palette, language: Language) {
        if let Err(e) = self.try_update(t, palette, language) {
            eprintln!("cannot update tray: {e}");
        }
    }

    fn try_update(
        &self,
        t: &TimerSnapshot,
        palette: Palette,
        language: Language,
    ) -> tauri::Result<()> {
        let mut shown = self.shown.borrow_mut();
        let s = language.strings();
        if shown.language != Some(language) {
            self.show.set_text(s.show_window)?;
            self.quit.set_text(s.quit)?;
            shown.language = Some(language);
        }
        let mut status = format!("{} · {}", language.mode(t.mode), t.clock());
        if t.status == Status::Paused {
            status += &format!(" ({})", s.paused);
        }
        if shown.status != status {
            self.status.set_text(&status)?;
            self.icon.set_tooltip(Some(&status))?;
            shown.status = status;
        }
        let toggle = match t.status {
            Status::Idle => s.start,
            Status::Running => s.pause,
            Status::Paused => s.resume,
        };
        if shown.toggle != toggle {
            self.toggle.set_text(toggle)?;
            shown.toggle = toggle;
        }
        let step = (t.remaining_ms * RING_STEPS).div_ceil(t.total_ms.max(1));
        let key = (palette, t.mode, t.status, step);
        if shown.icon != Some(key) {
            self.icon.set_icon(Some(draw_icon(key)))?;
            shown.icon = Some(key);
        }
        Ok(())
    }
}

/// Remaining-time ring in the mode color; the center shows a dot while
/// running and pause bars while paused.
fn draw_icon((palette, mode, status, step): IconKey) -> Image<'static> {
    let color = palette.color(mode);
    let center = f32::from(ICON_SIZE as u16) / 2.0;
    let fraction = step as f32 / RING_STEPS as f32;
    let mut rgba = Vec::with_capacity((ICON_SIZE * ICON_SIZE * 4) as usize);
    for y in 0..ICON_SIZE {
        for x in 0..ICON_SIZE {
            let dx = x as f32 + 0.5 - center;
            let dy = y as f32 + 0.5 - center;
            let r = dx.hypot(dy);
            // Coverage from the signed distance to each shape's edge.
            let ring = (5.5 - (r - 23.5).abs()).clamp(0.0, 1.0);
            let glyph = match status {
                Status::Idle => 0.0,
                Status::Running => (9.0 - r).clamp(0.0, 1.0),
                Status::Paused => {
                    let bar = (3.5 - (dx.abs() - 6.0).abs()).min(10.0 - dy.abs());
                    bar.clamp(0.0, 1.0)
                }
            };
            // Clockwise angle from 12 o'clock, 0..1.
            let angle = dx.atan2(-dy).rem_euclid(std::f32::consts::TAU) / std::f32::consts::TAU;
            let (rgb, alpha) = if glyph > 0.0 {
                (color, glyph)
            } else if angle <= fraction {
                (color, ring)
            } else {
                ([140, 140, 140], ring * 0.45)
            };
            rgba.extend_from_slice(&rgb);
            rgba.push((alpha * 255.0) as u8);
        }
    }
    Image::new_owned(rgba, ICON_SIZE, ICON_SIZE)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ring_drains_clockwise() {
        let alpha = |img: &Image, x: u32, y: u32| img.rgba()[((y * ICON_SIZE + x) * 4 + 3) as usize];
        let img = draw_icon((Palette::Clay, Mode::Work, Status::Idle, RING_STEPS / 2));
        assert_eq!(alpha(&img, 55, 32), 255);
        assert!(alpha(&img, 8, 32) < 128);
        assert_eq!(alpha(&img, 32, 32), 0);
    }
}
