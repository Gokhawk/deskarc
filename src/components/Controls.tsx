import { useI18n } from "../lib/i18n";
import { api, type TimerState } from "../lib/ipc";
import { Icon, IconButton } from "./ui";

export function Controls({ timer, compact = false }: { timer: TimerState; compact?: boolean }) {
  const { t } = useI18n();
  const running = timer.status === "running";
  const label = running ? t.pause : timer.status === "paused" ? t.resume : t.start;
  const side = compact ? "size-8" : "size-11";
  return (
    <div className={`flex items-center justify-center ${compact ? "gap-1" : "gap-4"}`}>
      <IconButton
        icon="reset"
        label={`${t.reset} (R)`}
        iconSize={compact ? 16 : 20}
        className={side}
        onClick={api.reset}
      />
      <button
        type="button"
        onClick={running ? api.pause : api.start}
        aria-label={label}
        title={`${label} (${t.space})`}
        className={`flex items-center justify-center gap-2 rounded-full bg-accent font-medium text-on-accent transition-[filter] hover:brightness-110 ${compact ? "size-9" : "h-12 w-40 text-base"}`}
      >
        <Icon name={running ? "pause" : "play"} size={compact ? 16 : 20} />
        {!compact && label}
      </button>
      <IconButton
        icon="skip"
        label={`${t.skip} (S)`}
        iconSize={compact ? 16 : 20}
        className={side}
        onClick={api.skip}
      />
    </div>
  );
}
