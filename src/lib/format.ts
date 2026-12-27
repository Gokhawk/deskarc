import type { Messages } from "./i18n";

/** Rounds up, so a fresh 25 minute session reads 25:00 and 00:00 means done. */
export function formatClock(ms: number): string {
  const secs = Math.ceil(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(secs / 60))}:${pad(secs % 60)}`;
}

export function formatDuration(seconds: number, t: Pick<Messages, "hours" | "minutes">): string {
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} ${t.minutes}`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)} ${t.hours}${rest ? ` ${rest} ${t.minutes}` : ""}`;
}

/** Returns the integer, or null if the text is not a whole number in range. */
export function parseInteger(text: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(text.trim())) return null;
  const value = Number(text);
  return value >= min && value <= max ? value : null;
}
