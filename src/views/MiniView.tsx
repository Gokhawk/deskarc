import { Controls } from "../components/Controls";
import { IconButton } from "../components/ui";
import { formatClock } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { TimerState } from "../lib/ipc";

export function MiniView({ timer, onExpand }: { timer: TimerState; onExpand: () => void }) {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col">
      <div className="flex min-h-0 flex-1 items-center justify-between gap-2 px-4">
        <div>
          <div className="text-xs font-medium text-accent">{t.mode[timer.mode]}</div>
          <div
            role="timer"
            className={`text-3xl leading-tight font-light tabular-nums ${timer.status === "paused" ? "opacity-50" : ""}`}
          >
            {formatClock(timer.remainingMs)}
          </div>
        </div>
        <div className="flex items-center">
          <Controls timer={timer} compact />
          <IconButton
            icon="expand"
            iconSize={16}
            label={`${t.normalView} (M)`}
            className="size-8"
            onClick={onExpand}
          />
        </div>
      </div>
      <div className="h-1 bg-line">
        <div
          className="h-full bg-accent"
          style={{ width: `${Math.min(1, timer.remainingMs / timer.totalMs) * 100}%` }}
        />
      </div>
    </div>
  );
}
