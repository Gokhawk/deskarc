/** Web Audio engine: synthesized chimes and ambient loops, no audio files. */
import { chimeTones, DECAY_FLOOR } from "./chimes";
import type { Ambient, ChimeSound, Mode } from "./ipc";
import { generateLoop, NOISE_RATE } from "./noise";

type NoiseKind = Exclude<Ambient, "off">;

const FADE_IN = 1.5;
const FADE_OUT = 0.6;
/** Perceived loudness is roughly quadratic in gain. */
const toGain = (percent: number) => (percent / 100) ** 2;

class AudioEngine {
  private context: AudioContext | null = null;
  private buffers = new Map<NoiseKind, AudioBuffer>();
  private ambient: { kind: NoiseKind; source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private wanted: { kind: Ambient; volume: number } = { kind: "off", volume: 0 };
  private preview: { kind: NoiseKind; volume: number } | null = null;
  private previewTimer = 0;
  private lastChime: GainNode | null = null;
  private busyUntil = 0;
  private idleTimer = 0;
  /** Called when the system has no working audio output. */
  onUnavailable: () => void = () => {};

  /** Rings when a session ends; `next` selects the melody. Replaces a chime still ringing. */
  chime(sound: ChimeSound, next: Mode, volume: number) {
    if (volume <= 0) return;
    const ctx = this.wake();
    this.lastChime?.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    const master = ctx.createGain();
    master.gain.value = toGain(volume) * 0.7;
    master.connect(ctx.destination);
    this.lastChime = master;
    const start = ctx.currentTime + 0.05;
    let length = 0;
    for (const { frequency, level, at, attack, decay } of chimeTones(sound, next)) {
      const osc = ctx.createOscillator();
      const envelope = ctx.createGain();
      const t = start + at;
      osc.frequency.value = frequency;
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(level, t + attack);
      envelope.gain.exponentialRampToValueAtTime(level * DECAY_FLOOR, t + decay);
      osc.connect(envelope).connect(master);
      osc.start(t);
      osc.stop(t + decay);
      length = Math.max(length, at + decay);
    }
    this.keepAwake(length);
  }

  /** Declares which ambient sound should be playing right now. */
  setAmbient(kind: Ambient, volume: number) {
    this.wanted = { kind, volume };
    this.applyAmbient();
  }

  /** Plays a sound for a few seconds, then returns to the wanted state. */
  previewAmbient(kind: NoiseKind, volume: number) {
    this.preview = { kind, volume };
    this.applyAmbient();
    clearTimeout(this.previewTimer);
    this.previewTimer = window.setTimeout(() => {
      this.preview = null;
      this.applyAmbient();
    }, 6000);
  }

  private applyAmbient() {
    // Active focus sound takes precedence over a leftover preview.
    const { kind, volume } = this.wanted.kind !== "off" || !this.preview ? this.wanted : this.preview;
    if (this.ambient && this.ambient.kind !== kind) this.stopAmbient();
    if (kind === "off") return;
    const ctx = this.wake();
    if (this.ambient) {
      this.ambient.gain.gain.setTargetAtTime(toGain(volume), ctx.currentTime, 0.05);
      return;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.buffer(ctx, kind);
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.setTargetAtTime(toGain(volume), ctx.currentTime, FADE_IN / 3);
    source.connect(gain).connect(ctx.destination);
    source.start();
    this.ambient = { kind, source, gain };
  }

  private stopAmbient() {
    if (!this.ambient || !this.context) return;
    const { source, gain } = this.ambient;
    const now = this.context.currentTime;
    gain.gain.cancelScheduledValues(now);
    gain.gain.setTargetAtTime(0, now, FADE_OUT / 4);
    source.stop(now + FADE_OUT);
    this.ambient = null;
    this.keepAwake(FADE_OUT);
  }

  private buffer(ctx: AudioContext, kind: NoiseKind): AudioBuffer {
    let buffer = this.buffers.get(kind);
    if (!buffer) {
      // Independent channels give a wide, natural stereo image.
      const channels = [generateLoop(kind), generateLoop(kind)];
      buffer = ctx.createBuffer(2, channels[0]!.length, NOISE_RATE);
      channels.forEach((data, i) => buffer!.copyToChannel(data, i));
      this.buffers.clear();
      this.buffers.set(kind, buffer);
    }
    return buffer;
  }

  private wake(): AudioContext {
    this.context ??= new AudioContext();
    clearTimeout(this.idleTimer);
    if (this.context.state !== "running") {
      this.context.resume().catch(() => this.onUnavailable());
    }
    return this.context;
  }

  /** Suspends the audio device once nothing has been audible for a while. */
  private keepAwake(seconds: number) {
    const ctx = this.context!;
    this.busyUntil = Math.max(this.busyUntil, ctx.currentTime + seconds);
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(
      () => {
        if (!this.ambient) void ctx.suspend();
      },
      (this.busyUntil - ctx.currentTime + 1) * 1000,
    );
  }
}

export const audio = new AudioEngine();
