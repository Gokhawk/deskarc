/** Procedural generators for seamlessly looping ambient sound. Pure math. */
import type { Ambient } from "./ipc";

export const NOISE_RATE = 24_000;
export const LOOP_SECONDS = 24;
const FADE_SECONDS = 2;

export type Random = () => number;
type NoiseKind = Exclude<Ambient, "off">;

const white = (random: Random) => random() * 2 - 1;

/** One-pole low-pass coefficient for a cutoff in Hz. */
const pole = (hz: number) => 1 - Math.exp((-2 * Math.PI * hz) / NOISE_RATE);

function brown(out: Float32Array, random: Random) {
  let level = 0;
  for (let i = 0; i < out.length; i++) {
    level = level * 0.996 + white(random) * 0.02;
    out[i] = level;
  }
}

function rain(out: Float32Array, random: Random) {
  // Steady hiss: band-limited noise with a slow swell.
  const lowpass = pole(5200);
  const highpass = pole(500);
  let low = 0;
  let rumble = 0;
  const phase = random() * Math.PI * 2;
  for (let i = 0; i < out.length; i++) {
    low += (white(random) - low) * lowpass;
    rumble += (low - rumble) * highpass;
    const swell = 1 + 0.15 * Math.sin((i / NOISE_RATE) * 0.9 + phase);
    out[i] = (low - rumble) * 0.35 * swell;
  }
  // Individual drops: short decaying chirps.
  const drops = Math.floor((out.length / NOISE_RATE) * 45);
  for (let d = 0; d < drops; d++) {
    const start = Math.floor(random() * out.length);
    const gain = 0.03 + 0.16 * random() ** 4;
    const freq = 900 + random() * 2800;
    const decay = 0.004 + random() * 0.012;
    const length = Math.min(Math.floor(decay * 6 * NOISE_RATE), out.length - start);
    for (let i = 0; i < length; i++) {
      const t = i / NOISE_RATE;
      out[start + i]! += Math.sin(2 * Math.PI * freq * (1 + t * 6) * t) * Math.exp(-t / decay) * gain;
    }
  }
}

function library(out: Float32Array, random: Random) {
  // Room tone: soft ventilation rumble with a little air on top.
  const deep = pole(180);
  const air = pole(1400);
  let a = 0;
  let b = 0;
  for (let i = 0; i < out.length; i++) {
    const w = white(random);
    a += (w - a) * deep;
    b += (w - b) * air;
    out[i] = a * 1.05 + b * 0.068;
  }
  const seconds = out.length / NOISE_RATE;
  // Page turns: noise bursts with a smooth, slightly fluttering envelope.
  const pages = Math.round(seconds / 6);
  for (let p = 0; p < pages; p++) {
    const start = Math.floor(((p + 0.2 + random() * 0.5) / pages) * out.length);
    const length = Math.floor((0.35 + random() * 0.4) * NOISE_RATE);
    const gain = 0.05 + random() * 0.06;
    const cut = pole(3500 + random() * 2500);
    const flutter = 14 + random() * 12;
    let low = 0;
    let base = 0;
    for (let i = 0; i < length && start + i < out.length; i++) {
      const x = i / length;
      low += (white(random) - low) * cut;
      base += (low - base) * 0.2;
      const envelope = Math.sin(Math.PI * x) ** 2 * (0.7 + 0.3 * Math.sin(x * flutter));
      out[start + i]! += (low - base) * envelope * gain;
    }
  }
  // Distant thuds: a book or chair being put down.
  const thuds = Math.round(seconds / 9);
  for (let k = 0; k < thuds; k++) {
    const start = Math.floor(random() * out.length);
    const freq = 85 + random() * 60;
    const gain = 0.05 + random() * 0.06;
    for (let i = 0; i < NOISE_RATE * 0.3 && start + i < out.length; i++) {
      const t = i / NOISE_RATE;
      const attack = Math.min(1, t / 0.004);
      out[start + i]! += Math.sin(2 * Math.PI * freq * t) * Math.exp(-t / 0.05) * attack * gain;
    }
  }
}

const GENERATORS: Record<NoiseKind, (out: Float32Array, random: Random) => void> = {
  brown,
  rain,
  library,
};

/**
 * One channel of loopable noise. The extra tail is crossfaded into the start,
 * so the end of the buffer continues into its beginning without a click.
 */
export function generateLoop(
  kind: NoiseKind,
  random: Random = Math.random,
  seconds = LOOP_SECONDS,
): Float32Array<ArrayBuffer> {
  const length = Math.floor(seconds * NOISE_RATE);
  const fade = Math.floor(Math.min(FADE_SECONDS, seconds / 2) * NOISE_RATE);
  const raw = new Float32Array(length + fade);
  GENERATORS[kind](raw, random);
  const out = raw.slice(0, length);
  for (let i = 0; i < fade; i++) {
    const x = ((i / fade) * Math.PI) / 2;
    out[i] = raw[i]! * Math.sin(x) + raw[length + i]! * Math.cos(x);
  }
  return out;
}
