//! Pure session state machine. The caller passes `Instant`s in, so the logic
//! is drift-free (deadline based) and testable without sleeping.
use crate::model::{Mode, Settings};
use serde::Serialize;
use std::time::{Duration, Instant};

pub const EXTENSION: Duration = Duration::from_secs(5 * 60);
const MAX_TOTAL: Duration = Duration::from_secs(999 * 60);
/// `Instant` stops during suspend on Linux but keeps running on Windows. A gap
/// this long between ticks means the machine slept; it is not counted, so both
/// platforms resume where they left off.
const SUSPEND_GAP: Duration = Duration::from_secs(30);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Status {
    Idle,
    Running,
    Paused,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Clock {
    Idle,
    Paused,
    Running { deadline: Instant, last_seen: Instant },
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Completion {
    pub finished: Mode,
    pub next: Mode,
    pub auto_started: bool,
    #[serde(skip)]
    pub focused: Duration,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerSnapshot {
    pub mode: Mode,
    pub status: Status,
    pub remaining_ms: u64,
    pub total_ms: u64,
    pub cycle_completed: u32,
    pub cycle_length: u32,
}

impl TimerSnapshot {
    pub fn clock(&self) -> String {
        let secs = self.remaining_ms.div_ceil(1000);
        format!("{:02}:{:02}", secs / 60, secs % 60)
    }
}

#[derive(Debug)]
pub struct Timer {
    mode: Mode,
    clock: Clock,
    total: Duration,
    /// Authoritative only while not running.
    remaining: Duration,
    cycle_completed: u32,
    /// Bumped whenever a new session begins; lets stale notification
    /// actions be ignored.
    session: u64,
}

impl Timer {
    pub fn new(settings: &Settings) -> Self {
        let total = settings.duration(Mode::Work);
        Self {
            mode: Mode::Work,
            clock: Clock::Idle,
            total,
            remaining: total,
            cycle_completed: 0,
            session: 0,
        }
    }

    pub fn session(&self) -> u64 {
        self.session
    }

    pub fn is_running(&self) -> bool {
        matches!(self.clock, Clock::Running { .. })
    }

    pub fn is_idle(&self) -> bool {
        self.clock == Clock::Idle
    }

    pub fn remaining(&self, now: Instant) -> Duration {
        match self.clock {
            Clock::Running { deadline, .. } => deadline.saturating_duration_since(now),
            _ => self.remaining,
        }
    }

    pub fn snapshot(&self, now: Instant, settings: &Settings) -> TimerSnapshot {
        let interval = settings.long_break_interval;
        TimerSnapshot {
            mode: self.mode,
            status: match self.clock {
                Clock::Idle => Status::Idle,
                Clock::Paused => Status::Paused,
                Clock::Running { .. } => Status::Running,
            },
            remaining_ms: self.remaining(now).as_millis() as u64,
            total_ms: self.total.as_millis() as u64,
            cycle_completed: self.cycle_completed.min(interval),
            cycle_length: interval,
        }
    }

    pub fn start(&mut self, now: Instant) {
        if !self.is_running() {
            self.clock = Clock::Running { deadline: now + self.remaining, last_seen: now };
        }
    }

    pub fn pause(&mut self, now: Instant) {
        self.skip_suspend_gap(now);
        if self.is_running() {
            self.remaining = self.remaining(now);
            self.clock = Clock::Paused;
        }
    }

    pub fn toggle(&mut self, now: Instant) {
        if self.is_running() {
            self.pause(now);
        } else {
            self.start(now);
        }
    }

    /// Restores the current session to its configured length, stopped.
    pub fn reset(&mut self, settings: &Settings) {
        self.clock = Clock::Idle;
        self.total = settings.duration(self.mode);
        self.remaining = self.total;
    }

    /// Moves on without counting the current session as completed.
    pub fn skip(&mut self, now: Instant, settings: &Settings) {
        self.advance(now, settings);
    }

    pub fn extend(&mut self, now: Instant) {
        self.skip_suspend_gap(now);
        let extra = EXTENSION.min(MAX_TOTAL.saturating_sub(self.total));
        self.total += extra;
        match &mut self.clock {
            Clock::Running { deadline, .. } => *deadline += extra,
            _ => self.remaining += extra,
        }
    }

    /// Applies new durations. A session in progress keeps its length.
    pub fn settings_changed(&mut self, old: &Settings, new: &Settings) {
        if self.is_idle() && old.duration(self.mode) != new.duration(self.mode) {
            self.reset(new);
        }
    }

    pub fn tick(&mut self, now: Instant, settings: &Settings) -> Option<Completion> {
        self.skip_suspend_gap(now);
        if !self.is_running() || !self.remaining(now).is_zero() {
            return None;
        }
        let finished = self.mode;
        let focused = self.total;
        if finished == Mode::Work {
            self.cycle_completed += 1;
        }
        self.advance(now, settings);
        Some(Completion {
            finished,
            next: self.mode,
            auto_started: self.is_running(),
            focused,
        })
    }

    fn advance(&mut self, now: Instant, settings: &Settings) {
        self.mode = match self.mode {
            Mode::Work if self.cycle_completed >= settings.long_break_interval => Mode::LongBreak,
            Mode::Work => Mode::ShortBreak,
            Mode::ShortBreak => Mode::Work,
            Mode::LongBreak => {
                self.cycle_completed = 0;
                Mode::Work
            }
        };
        self.session += 1;
        self.reset(settings);
        let auto = match self.mode {
            Mode::Work => settings.auto_start_work,
            _ => settings.auto_start_breaks,
        };
        if auto {
            self.start(now);
        }
    }

    fn skip_suspend_gap(&mut self, now: Instant) {
        if let Clock::Running { deadline, last_seen } = &mut self.clock {
            let gap = now.saturating_duration_since(*last_seen);
            if gap >= SUSPEND_GAP {
                *deadline += gap;
            }
            *last_seen = now;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const MIN: Duration = Duration::from_secs(60);

    /// Ticks once per second like the engine does.
    fn run(t: &mut Timer, now: &mut Instant, s: &Settings, d: Duration) -> Vec<Completion> {
        (0..d.as_secs())
            .filter_map(|_| {
                *now += Duration::from_secs(1);
                t.tick(*now, s)
            })
            .collect()
    }

    #[test]
    fn full_cycle_reaches_long_break_and_resets() {
        let s = Settings { auto_start_breaks: true, auto_start_work: true, ..Default::default() };
        let (mut t, mut now) = (Timer::new(&s), Instant::now());
        t.start(now);
        let done = run(&mut t, &mut now, &s, MIN * (4 * 25 + 3 * 5));
        assert_eq!(done.len(), 7);
        let snap = t.snapshot(now, &s);
        assert_eq!((snap.mode, snap.cycle_completed), (Mode::LongBreak, 4));
        run(&mut t, &mut now, &s, MIN * 15);
        let snap = t.snapshot(now, &s);
        assert_eq!((snap.mode, snap.cycle_completed), (Mode::Work, 0));
    }

    #[test]
    fn auto_start_toggles_are_independent() {
        let s = Settings { auto_start_breaks: true, ..Default::default() };
        let (mut t, mut now) = (Timer::new(&s), Instant::now());
        t.start(now);
        assert!(run(&mut t, &mut now, &s, MIN * 25)[0].auto_started);
        assert!(!run(&mut t, &mut now, &s, MIN * 5)[0].auto_started);
        assert!(t.is_idle());
    }

    #[test]
    fn irregular_ticks_do_not_drift() {
        let s = Settings::default();
        let (mut t, start) = (Timer::new(&s), Instant::now());
        t.start(start);
        let mut now = start;
        for i in 0..100 {
            now += Duration::from_millis(1000 + i * 37 % 900);
            t.tick(now, &s);
        }
        assert_eq!(t.remaining(now), MIN * 25 - (now - start));
    }

    #[test]
    fn pause_freezes_and_resume_continues() {
        let s = Settings::default();
        let (mut t, mut now) = (Timer::new(&s), Instant::now());
        t.start(now);
        run(&mut t, &mut now, &s, MIN);
        t.pause(now);
        now += MIN * 60;
        assert!(t.tick(now, &s).is_none());
        assert_eq!(t.remaining(now), MIN * 24);
        t.start(now);
        run(&mut t, &mut now, &s, MIN);
        assert_eq!(t.remaining(now), MIN * 23);
    }

    #[test]
    fn suspend_gap_is_not_counted() {
        let s = Settings::default();
        let (mut t, mut now) = (Timer::new(&s), Instant::now());
        t.start(now);
        run(&mut t, &mut now, &s, MIN);
        now += MIN * 120;
        assert!(t.tick(now, &s).is_none());
        assert_eq!(t.remaining(now), MIN * 24);
    }

    #[test]
    fn extension_counts_toward_focus_and_reset_drops_it() {
        let s = Settings::default();
        let (mut t, mut now) = (Timer::new(&s), Instant::now());
        t.start(now);
        t.extend(now);
        let done = run(&mut t, &mut now, &s, MIN * 30);
        assert_eq!(done[0].focused, MIN * 30);
        t.extend(now);
        assert_eq!(t.remaining(now), MIN * 10);
        t.reset(&s);
        assert_eq!(t.remaining(now), MIN * 5);
    }

    #[test]
    fn extension_is_capped() {
        let s = Settings::default();
        let (mut t, now) = (Timer::new(&s), Instant::now());
        (0..1000).for_each(|_| t.extend(now));
        assert_eq!(t.remaining(now), MAX_TOTAL);
    }

    #[test]
    fn skipping_work_is_not_a_completed_session() {
        let s = Settings::default();
        let (mut t, now) = (Timer::new(&s), Instant::now());
        t.start(now);
        t.skip(now, &s);
        let snap = t.snapshot(now, &s);
        assert_eq!((snap.mode, snap.status), (Mode::ShortBreak, Status::Idle));
        assert_eq!(snap.cycle_completed, 0);
    }

    #[test]
    fn new_duration_applies_only_when_idle() {
        let old = Settings::default();
        let new = Settings { work_minutes: 50, ..Default::default() };
        let (mut t, now) = (Timer::new(&old), Instant::now());
        t.settings_changed(&old, &new);
        assert_eq!(t.remaining(now), MIN * 50);
        t.start(now);
        t.settings_changed(&new, &old);
        assert_eq!(t.remaining(now), MIN * 50);
    }
}
