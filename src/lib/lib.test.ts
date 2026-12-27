import { describe, expect, it } from "vitest";
import { chimeTones, envelopeAt } from "./chimes";
import { formatClock, formatDuration, parseInteger } from "./format";
import { MESSAGES } from "./i18n";
import { generateLoop } from "./noise";
import { resolveShortcut, type KeyInfo } from "./shortcuts";

const key = (code: string, extra: Partial<KeyInfo> = {}): KeyInfo => ({
  code,
  repeat: false,
  ctrlKey: false,
  altKey: false,
  metaKey: false,
  ...extra,
});
/** Deterministic random source (mulberry32), so audio tests are repeatable. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const free = { typing: false, button: false };

describe("shortcuts", () => {
  it("maps keys to actions", () => {
    expect(["Space", "KeyR", "KeyS", "KeyM", "KeyX"].map((c) => resolveShortcut(key(c), free))).toEqual([
      "toggle",
      "reset",
      "skip",
      "mini",
      null,
    ]);
  });
  it("stays silent while typing, on key repeat and with modifiers", () => {
    expect(resolveShortcut(key("KeyR"), { typing: true, button: false })).toBeNull();
    expect(resolveShortcut(key("KeyS", { repeat: true }), free)).toBeNull();
    expect(resolveShortcut(key("KeyR", { ctrlKey: true }), free)).toBeNull();
  });
  it("leaves Space to a focused button", () => {
    const button = { typing: false, button: true };
    expect(resolveShortcut(key("Space"), button)).toBeNull();
    expect(resolveShortcut(key("KeyM"), button)).toBe("mini");
  });
});

describe("format", () => {
  it("formats clocks and durations", () => {
    expect(formatClock(1_500_000)).toBe("25:00");
    expect(formatClock(59_001)).toBe("01:00");
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(7_200_000)).toBe("120:00");
    expect(formatDuration(1500, MESSAGES.tr)).toBe("25 dk");
    expect(formatDuration(3600, MESSAGES.tr)).toBe("1 sa");
    expect(formatDuration(5400, MESSAGES.tr)).toBe("1 sa 30 dk");
    expect(formatDuration(5400, MESSAGES.en)).toBe("1 h 30 min");
  });
  it("rejects invalid numbers", () => {
    for (const bad of ["", "0", "-5", "2.5", "181", "abc", "1e2"]) {
      expect(parseInteger(bad, 1, 180)).toBeNull();
    }
    expect(parseInteger(" 25 ", 1, 180)).toBe(25);
  });
});

describe("noise", () => {
  it.each(["brown", "rain", "library"] as const)("%s is audible, unclipped and loops smoothly", (kind) => {
    const loop = generateLoop(kind, seeded(1), 6);
    let peak = 0;
    let energy = 0;
    let maxStep = 0;
    for (let i = 0; i < loop.length; i++) {
      peak = Math.max(peak, Math.abs(loop[i]!));
      energy += loop[i]! ** 2;
      if (i) maxStep = Math.max(maxStep, Math.abs(loop[i]! - loop[i - 1]!));
    }
    const rms = Math.sqrt(energy / loop.length);
    expect(peak).toBeLessThan(1);
    expect(rms).toBeGreaterThan(0.02);
    expect(rms).toBeLessThan(0.4);
    expect(Math.abs(loop[0]! - loop[loop.length - 1]!)).toBeLessThanOrEqual(maxStep * 1.1);
  });
});

describe("chimes", () => {
  it.each(["bowl", "marimba", "harp", "bell"] as const)("%s uses the full level without clipping", (sound) => {
    for (const next of ["work", "shortBreak"] as const) {
      const tones = chimeTones(sound, next);
      const levels = Array.from({ length: 8000 }, (_, ms) => envelopeAt(tones, ms / 1000));
      expect(Math.max(...levels)).toBeGreaterThan(0.95);
      expect(Math.max(...levels)).toBeLessThanOrEqual(1.0001);
    }
  });
});
