import { useI18n } from "../lib/i18n";
import type { Mode, Palette } from "../lib/ipc";
import { PALETTES } from "../lib/palette";

const MODES: readonly Mode[] = ["work", "shortBreak", "longBreak"];

export function PalettePicker({ value, onChange }: { value: Palette; onChange: (palette: Palette) => void }) {
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t.palette} className="grid grid-cols-3 gap-2">
      {(Object.keys(PALETTES) as Palette[]).map((key) => (
        <button
          key={key}
          type="button"
          aria-pressed={value === key}
          onClick={() => onChange(key)}
          className={`flex flex-col items-center gap-2 rounded-xl border py-3 transition-colors ${value === key ? "border-accent font-medium ring-1 ring-accent" : "border-line text-muted hover:text-ink"}`}
        >
          <span className="flex gap-1.5" aria-hidden>
            {MODES.map((mode) => (
              <span
                key={mode}
                className="size-4 rounded-full"
                style={{
                  background: `light-dark(${PALETTES[key].light[mode]}, ${PALETTES[key].dark[mode]})`,
                }}
              />
            ))}
          </span>
          {t.palettes[key]}
        </button>
      ))}
    </div>
  );
}
