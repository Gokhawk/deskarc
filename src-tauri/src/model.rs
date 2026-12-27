//! Persistent data types, validation and statistics. No I/O here.
use crate::i18n::{AppError, Field, Language};
use crate::palette::Palette;
use chrono::{DateTime, Days, FixedOffset, NaiveDate};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::ops::RangeInclusive;
use std::time::Duration;

pub const MINUTES: RangeInclusive<u32> = 1..=180;
pub const INTERVAL: RangeInclusive<u32> = 1..=12;
pub const GOAL: RangeInclusive<u32> = 1..=48;
pub const TASK_NAME_MAX: usize = 120;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Mode {
    Work,
    ShortBreak,
    LongBreak,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Theme {
    System,
    Dark,
    Light,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LanguageChoice {
    System,
    Tr,
    En,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ChimeSound {
    Bowl,
    Marimba,
    Harp,
    Bell,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Ambient {
    Off,
    Brown,
    Rain,
    Library,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub work_minutes: u32,
    pub short_break_minutes: u32,
    pub long_break_minutes: u32,
    pub long_break_interval: u32,
    pub auto_start_breaks: bool,
    pub auto_start_work: bool,
    pub daily_goal: u32,
    pub close_to_tray: bool,
    pub always_on_top: bool,
    pub theme: Theme,
    pub palette: Palette,
    pub language: LanguageChoice,
    pub chime_muted: bool,
    pub chime_volume: u32,
    pub chime_sound: ChimeSound,
    pub ambient: Ambient,
    pub ambient_volume: u32,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            work_minutes: 25,
            short_break_minutes: 5,
            long_break_minutes: 15,
            long_break_interval: 4,
            auto_start_breaks: false,
            auto_start_work: false,
            daily_goal: 8,
            close_to_tray: true,
            always_on_top: false,
            theme: Theme::System,
            palette: Palette::Clay,
            language: LanguageChoice::System,
            chime_muted: false,
            chime_volume: 60,
            chime_sound: ChimeSound::Bowl,
            ambient: Ambient::Off,
            ambient_volume: 40,
        }
    }
}

impl Settings {
    pub fn validate(&self) -> Result<(), AppError> {
        let checks = [
            (Field::WorkMinutes, self.work_minutes, MINUTES),
            (Field::ShortBreakMinutes, self.short_break_minutes, MINUTES),
            (Field::LongBreakMinutes, self.long_break_minutes, MINUTES),
            (Field::LongBreakInterval, self.long_break_interval, INTERVAL),
            (Field::DailyGoal, self.daily_goal, GOAL),
            (Field::ChimeVolume, self.chime_volume, 0..=100),
            (Field::AmbientVolume, self.ambient_volume, 0..=100),
        ];
        match checks.into_iter().find(|(_, value, range)| !range.contains(value)) {
            Some((field, _, range)) => Err(AppError::OutOfRange(field, range)),
            None => Ok(()),
        }
    }

    pub fn language(&self, system: Language) -> Language {
        match self.language {
            LanguageChoice::System => system,
            LanguageChoice::Tr => Language::Tr,
            LanguageChoice::En => Language::En,
        }
    }

    pub fn duration(&self, mode: Mode) -> Duration {
        let minutes = match mode {
            Mode::Work => self.work_minutes,
            Mode::ShortBreak => self.short_break_minutes,
            Mode::LongBreak => self.long_break_minutes,
        };
        Duration::from_secs(u64::from(minutes) * 60)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: u64,
    pub name: String,
}

/// One completed focus session. The task name is a snapshot, so history survives
/// deletion of the task itself.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub task_id: Option<u64>,
    pub task_name: Option<String>,
    pub ended_at: DateTime<FixedOffset>,
    pub seconds: u64,
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppData {
    /// Never reused, so sessions of a deleted task cannot leak into a new one.
    pub last_task_id: u64,
    pub active_task_id: Option<u64>,
    pub tasks: Vec<Task>,
    pub sessions: Vec<Session>,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct Totals {
    pub sessions: u32,
    pub seconds: u64,
}

impl Totals {
    fn add(&mut self, seconds: u64) {
        self.sessions += 1;
        self.seconds += seconds;
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskView {
    pub id: u64,
    pub name: String,
    pub totals: Totals,
}

#[derive(Debug, Clone, Serialize)]
pub struct DayView {
    pub date: NaiveDate,
    pub totals: Totals,
}

#[derive(Debug, Clone, Serialize)]
pub struct TaskSummary {
    /// `None` groups sessions completed without an active task.
    pub name: Option<String>,
    pub totals: Totals,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DataView {
    pub active_task_id: Option<u64>,
    pub tasks: Vec<TaskView>,
    pub today: Totals,
    pub week: Vec<DayView>,
    pub by_task: Vec<TaskSummary>,
}

/// Case-insensitive under either English (I = i) or Turkish (I = ı, İ = i) rules.
fn same_name(a: &str, b: &str) -> bool {
    let english = |s: &str| s.replace('İ', "i").to_lowercase();
    let turkish = |s: &str| s.replace('İ', "i").replace('I', "ı").to_lowercase();
    english(a) == english(b) || turkish(a) == turkish(b)
}

impl AppData {
    /// Activates the task with this name, creating it if needed.
    /// An empty name clears the active task.
    pub fn set_active_by_name(&mut self, name: &str) -> Result<(), AppError> {
        let name = name.split_whitespace().collect::<Vec<_>>().join(" ");
        if name.is_empty() {
            self.active_task_id = None;
            return Ok(());
        }
        if name.chars().count() > TASK_NAME_MAX {
            return Err(AppError::TaskNameTooLong(TASK_NAME_MAX));
        }
        let existing = self.tasks.iter().find(|t| same_name(&t.name, &name));
        let id = match existing {
            Some(task) => task.id,
            None => {
                let highest = self.tasks.iter().map(|t| t.id).max().unwrap_or(0);
                self.last_task_id = self.last_task_id.max(highest) + 1;
                self.tasks.push(Task { id: self.last_task_id, name });
                self.last_task_id
            }
        };
        self.active_task_id = Some(id);
        Ok(())
    }

    pub fn select_task(&mut self, id: Option<u64>) -> Result<(), AppError> {
        if let Some(id) = id {
            if !self.tasks.iter().any(|t| t.id == id) {
                return Err(AppError::TaskNotFound);
            }
        }
        self.active_task_id = id;
        Ok(())
    }

    pub fn delete_task(&mut self, id: u64) {
        self.tasks.retain(|t| t.id != id);
        if self.active_task_id == Some(id) {
            self.active_task_id = None;
        }
    }

    pub fn record(&mut self, ended_at: DateTime<FixedOffset>, focused: Duration) {
        let task = self
            .active_task_id
            .and_then(|id| self.tasks.iter().find(|t| t.id == id));
        self.sessions.push(Session {
            task_id: task.map(|t| t.id),
            task_name: task.map(|t| t.name.clone()),
            ended_at,
            seconds: focused.as_secs(),
        });
    }

    pub fn view(&self, today: NaiveDate) -> DataView {
        let mut days: BTreeMap<NaiveDate, Totals> = BTreeMap::new();
        let mut tasks: BTreeMap<Option<u64>, (Option<String>, Totals)> = BTreeMap::new();
        for s in &self.sessions {
            days.entry(s.ended_at.date_naive()).or_default().add(s.seconds);
            let entry = tasks.entry(s.task_id).or_default();
            entry.0.clone_from(&s.task_name);
            entry.1.add(s.seconds);
        }
        let on = |date| days.get(&date).copied().unwrap_or_default();
        let week = (0..7)
            .rev()
            .filter_map(|back| today.checked_sub_days(Days::new(back)))
            .map(|date| DayView { date, totals: on(date) })
            .collect();
        let task_views = self
            .tasks
            .iter()
            .rev()
            .map(|t| TaskView {
                id: t.id,
                name: t.name.clone(),
                totals: tasks.get(&Some(t.id)).map(|e| e.1).unwrap_or_default(),
            })
            .collect();
        let mut by_task: Vec<_> = tasks
            .into_values()
            .map(|(name, totals)| TaskSummary { name, totals })
            .collect();
        by_task.sort_by_key(|t| std::cmp::Reverse(t.totals.seconds));
        DataView {
            active_task_id: self.active_task_id,
            tasks: task_views,
            today: on(today),
            week,
            by_task,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn at(s: &str) -> DateTime<FixedOffset> {
        DateTime::parse_from_rfc3339(s).unwrap()
    }

    #[test]
    fn rejects_out_of_range_settings() {
        assert!(Settings::default().validate().is_ok());
        assert!(Settings { work_minutes: 0, ..Default::default() }.validate().is_err());
        assert!(Settings { long_break_interval: 0, ..Default::default() }.validate().is_err());
        assert!(Settings { chime_volume: 101, ..Default::default() }.validate().is_err());
    }

    #[test]
    fn missing_settings_fields_fall_back_to_defaults() {
        let s: Settings = serde_json::from_str(r#"{"workMinutes":50}"#).unwrap();
        assert_eq!(s, Settings { work_minutes: 50, ..Default::default() });
    }

    #[test]
    fn task_names_are_deduplicated_and_ids_never_reused() {
        let mut d = AppData::default();
        d.set_active_by_name("  Rapor   yazımı ").unwrap();
        assert_eq!(d.tasks[0].name, "Rapor yazımı");
        d.set_active_by_name("rapor yazımı").unwrap();
        assert_eq!(d.tasks.len(), 1);
        d.delete_task(1);
        assert_eq!(d.active_task_id, None);
        d.set_active_by_name("Yeni").unwrap();
        assert_eq!(d.active_task_id, Some(2));
        d.set_active_by_name(" ").unwrap();
        assert_eq!(d.active_task_id, None);
        assert!(d.select_task(Some(99)).is_err());
    }

    #[test]
    fn task_names_match_in_turkish_and_english_case() {
        for (a, b) in [("FİZİK", "fizik"), ("IŞIK", "ışık"), ("KIR", "kır"), ("BIOLOGY", "biology")] {
            assert!(same_name(a, b), "{a} {b}");
        }
        assert!(!same_name("kır", "kir"));
    }

    #[test]
    fn new_task_id_is_unique_even_if_the_counter_is_stale() {
        let task = Task { id: 5, name: "A".into() };
        let mut d = AppData { tasks: vec![task], ..Default::default() };
        d.set_active_by_name("B").unwrap();
        assert_eq!(d.active_task_id, Some(6));
    }

    #[test]
    fn statistics_group_by_local_day_and_task() {
        let mut d = AppData::default();
        let m25 = Duration::from_secs(1500);
        d.record(at("2026-03-01T23:59:00+03:00"), m25);
        d.set_active_by_name("A").unwrap();
        d.record(at("2026-03-02T00:01:00+03:00"), m25);
        d.record(at("2026-03-02T10:00:00+03:00"), m25 * 2);
        d.record(at("2026-02-01T10:00:00+03:00"), m25);
        d.delete_task(1);
        let v = d.view(NaiveDate::from_ymd_opt(2026, 3, 2).unwrap());
        assert_eq!(v.today, Totals { sessions: 2, seconds: 4500 });
        assert_eq!(v.week.len(), 7);
        assert_eq!(v.week[5].totals.sessions, 1);
        assert_eq!(v.week[6].totals.sessions, 2);
        assert!(v.tasks.is_empty());
        assert_eq!(v.by_task[0].name.as_deref(), Some("A"));
        assert_eq!(v.by_task[0].totals.sessions, 3);
        assert_eq!(v.by_task[1].name, None);
    }
}
