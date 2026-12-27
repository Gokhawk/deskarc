import { Controls } from "../components/Controls";
import { Ring } from "../components/Ring";
import { TaskPanel } from "../components/TaskPanel";
import { formatClock } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { api, type Data, type TimerState } from "../lib/ipc";

function CycleDots({ timer }: { timer: TimerState }) {
  const { t } = useI18n();
  const { cycleCompleted: done, cycleLength: length } = timer;
  return (
    <div className="flex items-center gap-2 text-muted" title={t.cycleHint}>
      <span className="flex gap-1.5" aria-hidden>
        {Array.from({ length }, (_, i) => (
          <span
            key={i}
            className={`size-2 rounded-full ${i < done ? "bg-accent" : i === done && timer.mode === "work" ? "ring-2 ring-accent ring-inset" : "bg-line"}`}
          />
        ))}
      </span>
      <span className="text-xs tabular-nums">
        <span className="sr-only">{t.cycle} </span>
        {done}/{length}
      </span>
    </div>
  );
}

function DailyGoal({ done, goal }: { done: number; goal: number }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center gap-3 text-xs text-muted">
      <span>{t.dailyGoal}</span>
      <div
        role="progressbar"
        aria-label={t.dailyGoal}
        aria-valuenow={Math.min(done, goal)}
        aria-valuemax={goal}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-line"
      >
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-500"
          style={{ width: `${Math.min(1, done / goal) * 100}%` }}
        />
      </div>
      <span className="tabular-nums">
        {done}/{goal}
      </span>
    </div>
  );
}

export function TimerView({
  timer,
  data,
  goal,
  run,
}: {
  timer: TimerState;
  data: Data;
  goal: number;
  run: (p: Promise<void>) => void;
}) {
  const { t } = useI18n();
  const clock = formatClock(timer.remainingMs);
  return (
    <div className="flex h-full flex-col gap-5 px-5 pt-3 pb-4">
      <Ring timer={timer}>
        <span className="font-medium text-accent">{t.mode[timer.mode]}</span>
        <span
          role="timer"
          className={`leading-tight font-light tabular-nums ${clock.length > 5 ? "text-5xl" : "text-6xl"} ${timer.status === "paused" ? "opacity-50" : ""}`}
        >
          {clock}
        </span>
        <button
          type="button"
          onClick={api.addFiveMinutes}
          className="mt-1 h-7 rounded-full border border-line px-3 text-xs text-muted transition-colors hover:border-accent hover:text-ink"
        >
          {t.addFive}
        </button>
      </Ring>
      <div className="flex justify-center">
        <CycleDots timer={timer} />
      </div>
      <Controls timer={timer} />
      <DailyGoal done={data.today.sessions} goal={goal} />
      <TaskPanel data={data} run={run} />
    </div>
  );
}
