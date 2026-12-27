//! Owns all mutable state. Commands only mutate state and wake the engine
//! thread; that single thread performs every side effect (events, tray,
//! notifications), which keeps their order consistent and avoids deadlocks
//! with the main thread.
use crate::i18n::{AppError, Language};
use crate::model::{AppData, DataView, Settings};
use crate::notify::{self, Response};
use crate::platform::{self, PlatformInfo};
use crate::store::JsonFile;
use crate::timer::{Completion, Timer, TimerSnapshot};
use crate::tray::Tray;
use chrono::{Local, NaiveDate};
use serde::Serialize;
use std::sync::{Arc, Condvar, Mutex, MutexGuard};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

/// While idle, wake up this often to notice that the day changed.
const IDLE_POLL: Duration = Duration::from_secs(60);

#[derive(Default)]
struct Dirty {
    timer: bool,
    settings: bool,
    data: bool,
}

struct Inner {
    timer: Timer,
    settings: Settings,
    data: AppData,
    today: NaiveDate,
    dirty: Dirty,
    errors: Vec<AppError>,
    window_visible: bool,
    mini: bool,
}

pub struct Engine {
    app: AppHandle,
    platform: PlatformInfo,
    settings_file: JsonFile,
    data_file: JsonFile,
    inner: Mutex<Inner>,
    wake: Condvar,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    timer: TimerSnapshot,
    settings: Settings,
    data: DataView,
    platform: PlatformInfo,
    mini: bool,
}

impl Engine {
    pub fn new(app: &AppHandle, platform: PlatformInfo) -> tauri::Result<Arc<Self>> {
        let settings_file = JsonFile::new(app.path().app_config_dir()?.join("settings.json"));
        let data_file = JsonFile::new(app.path().app_data_dir()?.join("data.json"));
        let mut settings: Settings = settings_file.load();
        if let Err(e) = settings.validate() {
            eprintln!("ignoring invalid settings: {}", e.message(Language::En));
            settings_file.set_aside();
            settings = Settings::default();
        }
        Ok(Arc::new(Self {
            app: app.clone(),
            platform,
            settings_file,
            inner: Mutex::new(Inner {
                timer: Timer::new(&settings),
                settings,
                data: data_file.load(),
                today: Local::now().date_naive(),
                dirty: Dirty { timer: true, settings: true, data: false },
                errors: Vec::new(),
                window_visible: true,
                mini: false,
            }),
            data_file,
            wake: Condvar::new(),
        }))
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn snapshot(&self) -> Snapshot {
        let g = self.lock();
        Snapshot {
            timer: g.timer.snapshot(Instant::now(), &g.settings),
            settings: g.settings.clone(),
            data: g.data.view(g.today),
            platform: self.platform,
            mini: g.mini,
        }
    }

    pub fn language(&self) -> Language {
        self.lock().settings.language(self.platform.system_language)
    }

    pub fn close_to_tray(&self) -> bool {
        self.platform.tray && self.lock().settings.close_to_tray
    }

    pub fn with_timer(&self, f: impl FnOnce(&mut Timer, Instant, &Settings)) {
        let mut g = self.lock();
        let Inner { timer, settings, dirty, .. } = &mut *g;
        f(timer, Instant::now(), settings);
        dirty.timer = true;
        self.wake.notify_one();
    }

    pub fn with_data(
        &self,
        f: impl FnOnce(&mut AppData) -> Result<(), AppError>,
    ) -> Result<(), AppError> {
        let mut g = self.lock();
        let mut data = g.data.clone();
        f(&mut data)?;
        self.data_file.save(&data).map_err(AppError::Save)?;
        g.data = data;
        g.dirty.data = true;
        self.wake.notify_one();
        Ok(())
    }

    pub fn update_settings(&self, new: Settings) -> Result<(), AppError> {
        new.validate()?;
        let mut g = self.lock();
        if g.settings == new {
            return Ok(());
        }
        self.settings_file.save(&new).map_err(AppError::Save)?;
        let old = std::mem::replace(&mut g.settings, new.clone());
        g.timer.settings_changed(&old, &new);
        g.dirty.settings = true;
        g.dirty.timer = true;
        self.wake.notify_one();
        Ok(())
    }

    /// While hidden, per-second events are not sent to the webview.
    pub fn set_window_visible(&self, visible: bool) {
        let mut g = self.lock();
        g.window_visible = visible;
        g.dirty.timer = true;
        self.wake.notify_one();
    }

    /// Returns false if the mode was already set.
    pub fn set_mini(&self, mini: bool) -> bool {
        std::mem::replace(&mut self.lock().mini, mini) != mini
    }

    pub fn run(self: Arc<Self>, tray: Option<Tray>) {
        let mut applied: Option<Settings> = None;
        loop {
            let mut g = self.lock();
            let completion = self.step(&mut g);
            let dirty = std::mem::take(&mut g.dirty);
            let errors = std::mem::take(&mut g.errors);
            let running = g.timer.is_running();
            let session = g.timer.session();
            let timer = g.timer.snapshot(Instant::now(), &g.settings);
            let settings = dirty.settings.then(|| g.settings.clone());
            let data = dirty.data.then(|| g.data.view(g.today));
            let visible = g.window_visible;
            let palette = g.settings.palette;
            let language = g.settings.language(self.platform.system_language);
            drop(g);

            if let Some(settings) = settings {
                self.emit("settings-changed", &settings);
                platform::apply_window_settings(&self.app, self.platform, &settings, applied.as_ref());
                applied = Some(settings);
            }
            if let Some(data) = data {
                self.emit("data-changed", data);
            }
            if dirty.timer || (running && visible) {
                self.emit("timer-state", &timer);
            }
            if let Some(tray) = &tray {
                tray.update(&timer, palette, language);
            }
            if let Some(c) = completion {
                self.emit("session-complete", c);
                self.notify(c, session, language);
            }
            for e in errors {
                self.emit("app-error", e.message(language));
            }

            let g = self.lock();
            if g.dirty.timer || g.dirty.settings || g.dirty.data {
                continue;
            }
            let wait = if g.timer.is_running() {
                until_next_second(g.timer.remaining(Instant::now()))
            } else {
                IDLE_POLL
            };
            drop(self.wake.wait_timeout(g, wait));
        }
    }

    /// Advances the clock and the calendar day.
    fn step(&self, g: &mut Inner) -> Option<Completion> {
        let now = Local::now();
        if g.today != now.date_naive() {
            g.today = now.date_naive();
            g.dirty.data = true;
        }
        let completion = g.timer.tick(Instant::now(), &g.settings)?;
        g.dirty.timer = true;
        if completion.finished == crate::model::Mode::Work {
            g.data.record(now.fixed_offset(), completion.focused);
            g.dirty.data = true;
            if let Err(e) = self.data_file.save(&g.data) {
                g.errors.push(AppError::Save(e));
            }
        }
        Some(completion)
    }

    fn emit(&self, event: &str, payload: impl Serialize + Clone) {
        if let Err(e) = self.app.emit(event, payload) {
            eprintln!("cannot emit {event}: {e}");
        }
    }

    fn notify(self: &Arc<Self>, c: Completion, session: u64, language: Language) {
        let engine = Arc::clone(self);
        notify::show(c, language, move |response| match response {
            Response::Start => engine.with_timer(|t, now, _| {
                // Ignore a click on a notification from an earlier session.
                if t.session() == session && t.is_idle() {
                    t.start(now);
                }
            }),
            Response::Open => platform::show_window(&engine.app),
        });
    }
}

/// Time until the displayed (rounded up) second changes.
fn until_next_second(remaining: Duration) -> Duration {
    let sub = Duration::from_nanos(u64::from(remaining.subsec_nanos()));
    let sub = if sub.is_zero() { Duration::from_secs(1) } else { sub };
    sub + Duration::from_millis(1)
}
