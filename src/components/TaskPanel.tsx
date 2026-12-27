import { useRef, useState, type FocusEvent } from "react";
import { useI18n } from "../lib/i18n";
import { api, type Data } from "../lib/ipc";
import { IconButton } from "./ui";

export function TaskPanel({ data, run }: { data: Data; run: (p: Promise<void>) => void }) {
  const { t } = useI18n();
  const active = data.tasks.find((task) => task.id === data.activeTaskId);
  const [draft, setDraft] = useState<string | null>(null);
  const list = useRef<HTMLUListElement>(null);

  const commit = (e: FocusEvent<HTMLInputElement>) => {
    // The whole window lost focus; the user is still typing here.
    if (document.activeElement === e.currentTarget) return;
    // Picking a listed task replaces the draft instead of creating a task from it.
    if (list.current?.contains(e.relatedTarget)) return setDraft(null);
    if (draft !== null && draft.trim() !== (active?.name ?? "")) run(api.setActiveTask(draft));
    setDraft(null);
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col gap-2">
      <input
        type="text"
        aria-label={t.activeTask}
        placeholder={t.taskPlaceholder}
        maxLength={120}
        value={draft ?? active?.name ?? ""}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
          if (e.key === "Escape") {
            // Discard first so that the blur has nothing to commit.
            setDraft(null);
            const input = e.currentTarget;
            requestAnimationFrame(() => input.blur());
          }
        }}
        className="h-11 shrink-0 rounded-xl border border-line bg-surface px-4 placeholder:text-muted"
      />
      {data.tasks.length > 0 && (
        <ul ref={list} aria-label={t.tasks} className="min-h-0 flex-1 overflow-y-auto">
          {data.tasks.map((task) => {
            const selected = task.id === data.activeTaskId;
            return (
              <li key={task.id} className="group flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => run(api.selectTask(selected ? null : task.id))}
                  className="flex h-10 min-w-0 flex-1 items-center gap-3 rounded-lg px-3 text-left hover:bg-line/50"
                >
                  <span
                    className={`size-2.5 shrink-0 rounded-full border-2 ${selected ? "border-accent bg-accent" : "border-muted"}`}
                  />
                  <span className={`flex-1 truncate ${selected ? "font-medium" : ""}`}>{task.name}</span>
                  <span className="text-muted tabular-nums">{t.sessions(task.totals.sessions)}</span>
                </button>
                <IconButton
                  icon="trash"
                  iconSize={16}
                  label={t.deleteTask(task.name)}
                  className="size-8 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  onClick={() => run(api.deleteTask(task.id))}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
