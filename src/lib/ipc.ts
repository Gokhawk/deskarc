import { invoke } from "@tauri-apps/api/core";
import type { Language } from "./i18n";

export type Mode = "work" | "shortBreak" | "longBreak";
export type Status = "idle" | "running" | "paused";
export type Theme = "system" | "dark" | "light";
export type Palette = "clay" | "ocean" | "forest" | "lavender" | "rose" | "graphite";
export type ChimeSound = "bowl" | "marimba" | "harp" | "bell";
export type Ambient = "off" | "brown" | "rain" | "library";

export interface TimerState {
  mode: Mode;
  status: Status;
  remainingMs: number;
  totalMs: number;
  cycleCompleted: number;
  cycleLength: number;
}

export interface Settings {
  workMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartWork: boolean;
  dailyGoal: number;
  closeToTray: boolean;
  alwaysOnTop: boolean;
  theme: Theme;
  palette: Palette;
  language: "system" | Language;
  chimeMuted: boolean;
  chimeVolume: number;
  chimeSound: ChimeSound;
  ambient: Ambient;
  ambientVolume: number;
}

export interface Totals {
  sessions: number;
  seconds: number;
}

export interface Data {
  activeTaskId: number | null;
  tasks: { id: number; name: string; totals: Totals }[];
  today: Totals;
  week: { date: string; totals: Totals }[];
  byTask: { name: string | null; totals: Totals }[];
}

export interface Snapshot {
  timer: TimerState;
  settings: Settings;
  data: Data;
  platform: { wayland: boolean; tray: boolean; systemLanguage: Language };
  mini: boolean;
}

/** Payload types of the events emitted by the Rust engine. */
export interface Events {
  "timer-state": TimerState;
  "settings-changed": Settings;
  "data-changed": Data;
  "mini-mode": boolean;
  "session-complete": { finished: Mode; next: Mode; autoStarted: boolean };
  "app-error": string;
}

export const api = {
  getSnapshot: () => invoke<Snapshot>("get_snapshot"),
  start: () => invoke<void>("start"),
  pause: () => invoke<void>("pause"),
  toggle: () => invoke<void>("toggle"),
  reset: () => invoke<void>("reset"),
  skip: () => invoke<void>("skip"),
  addFiveMinutes: () => invoke<void>("add_five_minutes"),
  updateSettings: (settings: Settings) => invoke<void>("update_settings", { settings }),
  setActiveTask: (name: string) => invoke<void>("set_active_task", { name }),
  selectTask: (id: number | null) => invoke<void>("select_task", { id }),
  deleteTask: (id: number) => invoke<void>("delete_task", { id }),
  setMiniMode: (mini: boolean) => invoke<void>("set_mini_mode", { mini }),
};
