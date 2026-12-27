import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { parseInteger } from "../lib/format";
import { useI18n } from "../lib/i18n";

const ICONS = {
  play: <path d="M8 5.5v13l11-6.5z" fill="currentColor" stroke="none" />,
  pause: <path d="M8 5v14M16 5v14" strokeWidth="3.5" />,
  reset: <path d="M4 12a8 8 0 1 0 2.6-5.9M4 4v4.5h4.5" />,
  skip: <path d="M6 6l8 6-8 6zM18 6v12" />,
  shrink: <path d="M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5" />,
  expand: <path d="M14 10l6-6M15 4h5v5M10 14l-6 6M9 20H4v-5" />,
  trash: <path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7" />,
} satisfies Record<string, ReactNode>;

export function Icon({ name, size = 20 }: { name: keyof typeof ICONS; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {ICONS[name]}
    </svg>
  );
}

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: keyof typeof ICONS;
  label: string;
  iconSize?: number;
}

export function IconButton({ icon, label, iconSize, className = "", ...rest }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`grid shrink-0 place-items-center rounded-full text-muted transition-colors hover:bg-line/60 hover:text-ink ${className}`}
      {...rest}
    >
      <Icon name={icon} size={iconSize} />
    </button>
  );
}

export function Row({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <div className="px-4 py-3">
      <div className="flex min-h-8 items-center justify-between gap-4">
        <label htmlFor={htmlFor}>{label}</label>
        {children}
      </div>
      {hint && <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>}
      {error && (
        <p role="alert" className="mt-1 text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function Toggle({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) {
  const id = useId();
  return (
    <Row label={label} hint={hint} htmlFor={id}>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-6 w-10 shrink-0 rounded-full transition-colors disabled:opacity-40 ${checked ? "bg-accent" : "bg-muted/50"}`}
      >
        <span
          className={`absolute top-1 left-1 size-4 rounded-full bg-surface transition-transform ${checked ? "translate-x-4" : ""}`}
        />
      </button>
    </Row>
  );
}

/**
 * Saves on Enter or blur, so half-typed values never take effect. Escape and
 * invalid input keep the old value.
 */
export function NumberField({
  label,
  unit,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  unit: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const { t } = useI18n();
  const id = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft === null ? null : parseInteger(draft, min, max);
  const invalid = draft !== null && parsed === null;
  const commit = () => {
    if (parsed !== null && parsed !== value) onChange(parsed);
    setDraft(null);
  };
  return (
    <Row label={label} htmlFor={id} error={invalid ? t.numberError(min, max) : null}>
      <span className="flex items-center gap-2 text-muted">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          value={draft ?? String(value)}
          aria-invalid={invalid}
          onFocus={(e) => {
            // WebKit places the caret after the focus event, so select later.
            const input = e.currentTarget;
            setTimeout(() => input.select(), 0);
          }}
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
          className={`h-8 w-16 rounded-lg border bg-bg px-2 text-right text-ink tabular-nums ${invalid ? "border-danger" : "border-line"}`}
        />
        <span className="w-14">{unit}</span>
      </span>
    </Row>
  );
}

export function Slider({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  const { t } = useI18n();
  const id = useId();
  // Dragging fires many events; save shortly after the last one.
  const [draft, setDraft] = useState<number | null>(null);
  const save = useRef(onChange);
  save.current = onChange;
  const unsaved = useRef<number | null>(null);
  useEffect(() => {
    unsaved.current = draft;
    if (draft === null) return;
    const timer = setTimeout(() => {
      unsaved.current = null;
      save.current(draft);
      setDraft(null);
    }, 150);
    return () => clearTimeout(timer);
  }, [draft]);
  // Leaving the settings within that delay must not lose the value.
  useEffect(
    () => () => {
      if (unsaved.current !== null) save.current(unsaved.current);
    },
    [],
  );
  const shown = draft ?? value;
  return (
    <Row label={label} htmlFor={id}>
      <span className={`flex items-center gap-3 ${disabled ? "opacity-40" : ""}`}>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={5}
          value={shown}
          disabled={disabled}
          onChange={(e) => setDraft(Number(e.target.value))}
          className="w-32"
        />
        <span className="w-10 text-right text-muted tabular-nums">{t.percent(shown)}</span>
      </span>
    </Row>
  );
}

export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex rounded-xl bg-line/50 p-1">
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`h-7 flex-1 rounded-lg px-3 whitespace-nowrap transition-colors ${value === key ? "bg-raised text-ink shadow-sm" : "text-muted hover:text-ink"}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 px-1 font-medium text-muted">{title}</h2>
      <div className="divide-y divide-line rounded-2xl border border-line bg-surface">{children}</div>
    </section>
  );
}
