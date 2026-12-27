import type { ReactNode } from "react";
import type { TimerState } from "../lib/ipc";

const RADIUS = 46;
const LENGTH = 2 * Math.PI * RADIUS;

export function Ring({ timer, children }: { timer: TimerState; children: ReactNode }) {
  const fraction = Math.min(1, timer.remainingMs / timer.totalMs);
  return (
    <div className="relative mx-auto size-64">
      <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--line)" strokeWidth="3" />
        <circle
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={LENGTH}
          strokeDashoffset={LENGTH * (1 - fraction)}
          // One linear step per tick looks continuous; other changes ease quickly.
          style={{
            transition: `stroke-dashoffset ${timer.status === "running" ? "1s linear" : "300ms ease"}`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">{children}</div>
    </div>
  );
}
