//! Text shown by the backend: tray, notifications and error messages.
use crate::model::Mode;
use serde::{Deserialize, Serialize};
use std::ops::RangeInclusive;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Language {
    Tr,
    En,
}

/// Turkish on a Turkish system, English everywhere else.
pub fn system_language() -> Language {
    from_locale(&sys_locale::get_locale().unwrap_or_default())
}

fn from_locale(locale: &str) -> Language {
    match locale.split(['-', '_', '.']).next() {
        Some(l) if l.eq_ignore_ascii_case("tr") => Language::Tr,
        _ => Language::En,
    }
}

pub struct Strings {
    pub work: &'static str,
    pub short_break: &'static str,
    pub long_break: &'static str,
    pub start: &'static str,
    pub pause: &'static str,
    pub resume: &'static str,
    pub paused: &'static str,
    pub show_window: &'static str,
    pub quit: &'static str,
    /// Windows toasts have no label for a click on the body.
    #[cfg_attr(windows, allow(dead_code))]
    pub open: &'static str,
    pub work_done: &'static str,
    pub break_done: &'static str,
    pub start_work: &'static str,
    pub start_break: &'static str,
}

const TR: Strings = Strings {
    work: "Çalışma",
    short_break: "Kısa Mola",
    long_break: "Uzun Mola",
    start: "Başlat",
    pause: "Duraklat",
    resume: "Devam Et",
    paused: "duraklatıldı",
    show_window: "Pencereyi Göster",
    quit: "Çıkış",
    open: "Göster",
    work_done: "Çalışma seansı tamamlandı",
    break_done: "Mola bitti",
    start_work: "Çalışmayı Başlat",
    start_break: "Molayı Başlat",
};

const EN: Strings = Strings {
    work: "Focus",
    short_break: "Short Break",
    long_break: "Long Break",
    start: "Start",
    pause: "Pause",
    resume: "Resume",
    paused: "paused",
    show_window: "Show Window",
    quit: "Quit",
    open: "Show",
    work_done: "Focus session completed",
    break_done: "Break is over",
    start_work: "Start Focus",
    start_break: "Start Break",
};

impl Language {
    pub fn strings(self) -> &'static Strings {
        match self {
            Language::Tr => &TR,
            Language::En => &EN,
        }
    }

    pub fn mode(self, mode: Mode) -> &'static str {
        let s = self.strings();
        match mode {
            Mode::Work => s.work,
            Mode::ShortBreak => s.short_break,
            Mode::LongBreak => s.long_break,
        }
    }

    pub fn mode_started(self, mode: Mode) -> String {
        let mode = self.mode(mode);
        match self {
            Language::Tr => format!("{mode} başladı."),
            Language::En => format!("{mode} has started."),
        }
    }

    pub fn up_next(self, mode: Mode) -> String {
        let mode = self.mode(mode);
        match self {
            Language::Tr => format!("Sırada: {mode}."),
            Language::En => format!("Up next: {mode}."),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Field {
    WorkMinutes,
    ShortBreakMinutes,
    LongBreakMinutes,
    LongBreakInterval,
    DailyGoal,
    ChimeVolume,
    AmbientVolume,
}

#[derive(Debug)]
pub enum AppError {
    OutOfRange(Field, RangeInclusive<u32>),
    TaskNameTooLong(usize),
    TaskNotFound,
    Save(std::io::Error),
}

impl AppError {
    pub fn message(&self, language: Language) -> String {
        let tr = language == Language::Tr;
        match self {
            Self::OutOfRange(field, range) => {
                let (name_tr, name_en) = match field {
                    Field::WorkMinutes => ("Çalışma süresi", "Focus length"),
                    Field::ShortBreakMinutes => ("Kısa mola süresi", "Short break length"),
                    Field::LongBreakMinutes => ("Uzun mola süresi", "Long break length"),
                    Field::LongBreakInterval => ("Uzun mola aralığı", "Long break interval"),
                    Field::DailyGoal => ("Günlük hedef", "Daily goal"),
                    Field::ChimeVolume => ("Bildirim sesi düzeyi", "Chime volume"),
                    Field::AmbientVolume => ("Odak sesi düzeyi", "Focus sound volume"),
                };
                let (min, max) = (range.start(), range.end());
                if tr {
                    format!("{name_tr} {min}–{max} aralığında olmalı")
                } else {
                    format!("{name_en} must be between {min} and {max}")
                }
            }
            Self::TaskNameTooLong(max) if tr => {
                format!("Görev adı en fazla {max} karakter olabilir")
            }
            Self::TaskNameTooLong(max) => format!("Task names can have at most {max} characters"),
            Self::TaskNotFound if tr => "Görev bulunamadı".into(),
            Self::TaskNotFound => "Task not found".into(),
            Self::Save(e) if tr => format!("Veriler kaydedilemedi: {e}"),
            Self::Save(e) => format!("Could not save data: {e}"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn locale_detection() {
        for tr in ["tr", "tr-TR", "tr_TR.UTF-8", "TR"] {
            assert_eq!(from_locale(tr), Language::Tr);
        }
        for en in ["", "C", "en-US", "de-DE", "trv-TW"] {
            assert_eq!(from_locale(en), Language::En);
        }
    }
}
