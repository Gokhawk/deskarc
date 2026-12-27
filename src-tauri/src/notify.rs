//! Native notifications with an optional action button. The app plays its own
//! chime, so the notification itself is always silent.
use crate::i18n::Language;
use crate::model::Mode;
use crate::timer::Completion;

pub enum Response {
    /// The action button ("start the next session").
    Start,
    /// The notification body was clicked.
    Open,
}

struct Text {
    title: &'static str,
    body: String,
    /// Absent when the next session has already started by itself.
    action: Option<&'static str>,
}

fn text(c: Completion, language: Language) -> Text {
    let s = language.strings();
    Text {
        title: if c.finished == Mode::Work { s.work_done } else { s.break_done },
        body: if c.auto_started {
            language.mode_started(c.next)
        } else {
            language.up_next(c.next)
        },
        action: (!c.auto_started)
            .then_some(if c.next == Mode::Work { s.start_work } else { s.start_break }),
    }
}

#[cfg(target_os = "linux")]
pub fn show(c: Completion, language: Language, on_response: impl Fn(Response) + Send + 'static) {
    use notify_rust::{get_capabilities, Hint, Notification};
    // D-Bus calls and waiting for the action both block.
    std::thread::spawn(move || {
        let text = text(c, language);
        let has_actions = get_capabilities().is_ok_and(|c| c.iter().any(|c| c == "actions"));
        let mut n = Notification::new();
        n.appname("DeskArc")
            .summary(text.title)
            .body(&text.body)
            .icon("deskarc")
            .hint(Hint::DesktopEntry("DeskArc".into()))
            .hint(Hint::SuppressSound(true));
        if has_actions {
            n.action("default", language.strings().open);
            if let Some(label) = text.action {
                n.action("start", label);
            }
        }
        match n.show() {
            Ok(handle) if has_actions => handle.wait_for_action(|action| match action {
                "start" => on_response(Response::Start),
                "default" => on_response(Response::Open),
                _ => {}
            }),
            Ok(_) => {}
            Err(e) => eprintln!("cannot show notification: {e}"),
        }
    });
}

#[cfg(windows)]
pub fn show(c: Completion, language: Language, on_response: impl Fn(Response) + Send + 'static) {
    use std::sync::{Arc, Mutex};
    use tauri_winrt_notification::Toast;

    let text = text(c, language);
    let on_response = Arc::new(Mutex::new(on_response));
    // The installer registers our AppUserModelID. Without it (dev builds,
    // portable exe) Windows rejects or drops the toast, so borrow PowerShell's.
    let installed = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.join("uninstall.exe").exists()))
        .unwrap_or(false);
    let own_id = installed.then_some("dev.deskarc.timer");
    for app_id in own_id.into_iter().chain([Toast::POWERSHELL_APP_ID]) {
        let callback = Arc::clone(&on_response);
        let mut toast = Toast::new(app_id)
            .title(text.title)
            .text1(&text.body)
            .sound(None)
            .on_activated(move |action| {
                let respond = callback.lock().unwrap_or_else(|e| e.into_inner());
                respond(match action.as_deref() {
                    Some("start") => Response::Start,
                    _ => Response::Open,
                });
                Ok(())
            });
        if let Some(label) = text.action {
            toast = toast.add_button(label, "start");
        }
        match toast.show() {
            Ok(()) => return,
            Err(e) => eprintln!("cannot show notification as {app_id}: {e}"),
        }
    }
}
