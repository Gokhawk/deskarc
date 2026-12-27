import { useMemo, useState } from "react";
import { formatDuration } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { Data } from "../lib/ipc";

/** Axis maximum in minutes whose half is a round number too. */
function axisMax(minutes: number): number {
  return [30, 60, 120, 240, 360, 480, 720].find((step) => minutes <= step) ?? 1440;
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-3 py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="mt-1 text-lg font-medium whitespace-nowrap tabular-nums">{value}</div>
    </div>
  );
}

function WeekChart({ week }: { week: Data["week"] }) {
  const { t, language } = useI18n();
  // Dates are plain calendar days, so format them in UTC to avoid shifting.
  const [dayFormat, dateFormat] = useMemo(
    () => [
      new Intl.DateTimeFormat(language, { weekday: "short", timeZone: "UTC" }),
      new Intl.DateTimeFormat(language, { day: "numeric", month: "long", timeZone: "UTC" }),
    ],
    [language],
  );
  const [hovered, setHovered] = useState<number | null>(null);
  const max = axisMax(Math.max(...week.map((d) => d.totals.seconds / 60)));
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <div className="relative ml-12 h-40">
        {[1, 0.5, 0].map((f) => (
          <div
            key={f}
            className="absolute inset-x-0 border-t border-line"
            style={{ bottom: `${f * 100}%` }}
            aria-hidden
          >
            <span className="absolute right-full -translate-y-1/2 pr-2 text-xs whitespace-nowrap text-muted tabular-nums">
              {f === 0 ? "0" : formatDuration(max * f * 60, t)}
            </span>
          </div>
        ))}
        <ul className="absolute inset-0 flex" onPointerLeave={() => setHovered(null)}>
          {week.map((day, i) => {
            const height = (day.totals.seconds / 60 / max) * 100;
            const date = new Date(day.date);
            const summary = `${t.sessions(day.totals.sessions)}, ${formatDuration(day.totals.seconds, t)}`;
            return (
              <li
                key={day.date}
                tabIndex={0}
                aria-label={`${dateFormat.format(date)}: ${summary}`}
                onPointerEnter={() => setHovered(i)}
                onFocus={() => setHovered(i)}
                onBlur={() => setHovered(null)}
                className="relative flex flex-1 items-end justify-center"
              >
                <div
                  className={`w-5 rounded-t bg-accent transition-opacity ${hovered !== null && hovered !== i ? "opacity-50" : ""}`}
                  style={{ height: `${height}%` }}
                />
                <span
                  className={`absolute top-full mt-2 text-xs ${i === week.length - 1 ? "font-medium text-ink" : "text-muted"}`}
                  aria-hidden
                >
                  {dayFormat.format(date)}
                </span>
                {hovered === i && (
                  <div
                    aria-hidden
                    className={`pointer-events-none absolute z-10 mb-1.5 rounded-lg bg-ink px-2.5 py-1.5 text-xs whitespace-nowrap text-bg shadow ${i < 2 ? "left-0" : i > 4 ? "right-0" : ""}`}
                    style={{ bottom: `${Math.min(height, 70)}%` }}
                  >
                    <div className="font-medium">{formatDuration(day.totals.seconds, t)}</div>
                    <div>
                      {dateFormat.format(date)}, {t.sessions(day.totals.sessions)}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="h-7" />
    </div>
  );
}

export function StatsView({ data, goal }: { data: Data; goal: number }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col gap-6 px-5 pt-3 pb-6">
      <section>
        <h2 className="mb-2 px-1 font-medium text-muted">{t.today}</h2>
        <div className="grid grid-cols-3 gap-2">
          <Tile label={t.sessionsLabel} value={String(data.today.sessions)} />
          <Tile label={t.focusTime} value={formatDuration(data.today.seconds, t)} />
          <Tile label={t.goal} value={t.percent(Math.round((data.today.sessions / goal) * 100))} />
        </div>
      </section>
      <section>
        <h2 className="mb-2 px-1 font-medium text-muted">{t.week}</h2>
        <WeekChart week={data.week} />
      </section>
      <section>
        <h2 className="mb-2 px-1 font-medium text-muted">{t.byTask}</h2>
        {data.byTask.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-4 text-muted">{t.noStats}</p>
        ) : (
          <table className="w-full overflow-hidden rounded-2xl bg-surface outline outline-line">
            <thead className="text-xs text-muted">
              <tr>
                <th className="px-4 py-2 text-left font-normal">{t.task}</th>
                <th className="px-2 py-2 text-right font-normal">{t.sessionsLabel}</th>
                <th className="px-4 py-2 text-right font-normal">{t.time}</th>
              </tr>
            </thead>
            <tbody>
              {data.byTask.map((task, i) => (
                <tr key={i} className="border-t border-line">
                  <td className="w-full max-w-0 truncate px-4 py-2.5">
                    {task.name ?? <span className="text-muted">{t.noTask}</span>}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">{task.totals.sessions}</td>
                  <td className="px-4 py-2.5 text-right whitespace-nowrap tabular-nums">
                    {formatDuration(task.totals.seconds, t)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
