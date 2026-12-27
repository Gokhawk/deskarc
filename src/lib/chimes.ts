/** Definitions of the synthesized notification sounds. Pure data and math. */
import type { ChimeSound, Mode } from "./ipc";

export interface Tone {
  frequency: number;
  level: number;
  /** Seconds after the start of the chime. */
  at: number;
  attack: number;
  decay: number;
}

interface Voice {
  /** Rising notes call back to work, falling ones announce a break. */
  work: readonly number[];
  break: readonly number[];
  spacing: number;
  attack: number;
  /** Frequency ratio, level and decay in seconds of each partial. */
  partials: readonly (readonly [number, number, number])[];
}

const VOICES: Record<ChimeSound, Voice> = {
  // Paired, slightly detuned partials beat slowly like a singing bowl.
  bowl: {
    work: [261.63, 349.23],
    break: [349.23, 261.63],
    spacing: 1.3,
    attack: 0.03,
    partials: [
      [1, 0.6, 4.5],
      [1.005, 0.5, 4.5],
      [2.71, 0.25, 3],
      [2.72, 0.2, 3],
      [5.15, 0.07, 1.4],
    ],
  },
  marimba: {
    work: [392, 523.25, 659.25, 783.99],
    break: [783.99, 659.25, 523.25, 392],
    spacing: 0.17,
    attack: 0.004,
    partials: [
      [1, 1, 0.9],
      [3.93, 0.2, 0.25],
      [9.2, 0.04, 0.08],
    ],
  },
  harp: {
    work: [293.66, 369.99, 440, 587.33, 739.99],
    break: [739.99, 587.33, 440, 369.99, 293.66],
    spacing: 0.12,
    attack: 0.006,
    partials: [
      [1, 1, 2],
      [2, 0.35, 1.3],
      [3, 0.14, 0.8],
      [4, 0.06, 0.5],
    ],
  },
  bell: {
    work: [440, 554.37, 659.25],
    break: [659.25, 523.25, 392],
    spacing: 0.38,
    attack: 0.008,
    partials: [
      [1, 1, 2.6],
      [2, 0.45, 1.7],
      [2.76, 0.22, 1],
      [5.4, 0.08, 0.45],
    ],
  },
};

/** End level of the exponential decay, relative to the tone's level. */
export const DECAY_FLOOR = 0.001;

/** Upper bound of the combined amplitude of all tones at a point in time. */
export function envelopeAt(tones: readonly Tone[], time: number): number {
  return tones.reduce((sum, { at, attack, decay, level }) => {
    const t = time - at;
    if (t < 0 || t > decay) return sum;
    const shape = t < attack ? t / attack : DECAY_FLOOR ** ((t - attack) / (decay - attack));
    return sum + level * shape;
  }, 0);
}

/** All tones of a chime, scaled so that they never add up to more than 1. */
export function chimeTones(sound: ChimeSound, next: Mode): Tone[] {
  const voice = VOICES[sound];
  const notes = next === "work" ? voice.work : voice.break;
  const tones = notes.flatMap((note, i) =>
    voice.partials.map(([ratio, level, decay]) => ({
      frequency: note * ratio,
      level,
      at: i * voice.spacing,
      attack: voice.attack,
      decay,
    })),
  );
  // The envelope peaks at the end of one of the attacks.
  const peak = Math.max(...notes.map((_, i) => envelopeAt(tones, i * voice.spacing + voice.attack)));
  return tones.map((tone) => ({ ...tone, level: tone.level / peak }));
}
