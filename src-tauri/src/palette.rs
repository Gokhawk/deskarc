//! Color palettes, shared with the frontend through `src/palettes.json`.
use crate::model::Mode;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::sync::LazyLock;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Palette {
    Clay,
    Ocean,
    Forest,
    Lavender,
    Rose,
    Graphite,
}

#[derive(Deserialize)]
struct Variants {
    dark: Colors,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Colors {
    work: String,
    short_break: String,
    long_break: String,
}

static PALETTES: LazyLock<HashMap<Palette, Variants>> = LazyLock::new(|| {
    serde_json::from_str(include_str!("../../src/palettes.json")).expect("valid palettes.json")
});

impl Palette {
    /// The dark-theme shade; it is light enough for both light and dark panels.
    pub fn color(self, mode: Mode) -> [u8; 3] {
        let colors = &PALETTES[&self].dark;
        parse_hex(match mode {
            Mode::Work => &colors.work,
            Mode::ShortBreak => &colors.short_break,
            Mode::LongBreak => &colors.long_break,
        })
    }
}

fn parse_hex(hex: &str) -> [u8; 3] {
    let value = u32::from_str_radix(hex.trim_start_matches('#'), 16).expect("#rrggbb color");
    let [_, r, g, b] = value.to_be_bytes();
    [r, g, b]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_palette_has_valid_colors() {
        use Palette::*;
        let all = [Clay, Ocean, Forest, Lavender, Rose, Graphite];
        assert_eq!(PALETTES.len(), all.len());
        for palette in all {
            for mode in [Mode::Work, Mode::ShortBreak, Mode::LongBreak] {
                palette.color(mode);
            }
        }
        assert_eq!(Clay.color(Mode::Work), [0xd4, 0x9a, 0x87]);
    }
}
