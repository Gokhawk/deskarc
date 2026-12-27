import { NumberField, Section, Segmented, Slider, Toggle } from "../components/ui";
import { PalettePicker } from "../components/PalettePicker";
import { audio } from "../lib/audio";
import { useI18n } from "../lib/i18n";
import type { Settings, Snapshot } from "../lib/ipc";

const LANGUAGES = { tr: "Türkçe", en: "English" } as const;

/** Turns a label map into segmented control options, keeping its order. */
const entries = <T extends string>(labels: Record<T, string>) => Object.entries(labels) as [T, string][];

function PreviewButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="w-full px-4 py-3 text-left text-accent hover:bg-line/40 disabled:opacity-40"
    >
      {t.listen}
    </button>
  );
}

export function SettingsView({
  settings: s,
  platform,
  update,
}: {
  settings: Settings;
  platform: Snapshot["platform"];
  update: (patch: Partial<Settings>) => void;
}) {
  const { t } = useI18n();
  const shortcuts = [
    [t.space, t.shortcutToggle],
    ["R", t.shortcutReset],
    ["S", t.shortcutSkip],
    ["M", t.shortcutMini],
  ] as const;
  return (
    <div className="flex flex-col gap-6 px-5 pt-3 pb-6">
      <Section title={t.durations}>
        <NumberField
          label={t.work}
          unit={t.minuteUnit}
          min={1}
          max={180}
          value={s.workMinutes}
          onChange={(workMinutes) => update({ workMinutes })}
        />
        <NumberField
          label={t.shortBreak}
          unit={t.minuteUnit}
          min={1}
          max={180}
          value={s.shortBreakMinutes}
          onChange={(shortBreakMinutes) => update({ shortBreakMinutes })}
        />
        <NumberField
          label={t.longBreak}
          unit={t.minuteUnit}
          min={1}
          max={180}
          value={s.longBreakMinutes}
          onChange={(longBreakMinutes) => update({ longBreakMinutes })}
        />
        <NumberField
          label={t.interval}
          unit={t.sessionUnit}
          min={1}
          max={12}
          value={s.longBreakInterval}
          onChange={(longBreakInterval) => update({ longBreakInterval })}
        />
        <NumberField
          label={t.dailyGoal}
          unit={t.sessionUnit}
          min={1}
          max={48}
          value={s.dailyGoal}
          onChange={(dailyGoal) => update({ dailyGoal })}
        />
      </Section>

      <Section title={t.flow}>
        <Toggle
          label={t.autoBreaks}
          checked={s.autoStartBreaks}
          onChange={(autoStartBreaks) => update({ autoStartBreaks })}
        />
        <Toggle
          label={t.autoWork}
          checked={s.autoStartWork}
          onChange={(autoStartWork) => update({ autoStartWork })}
        />
      </Section>

      <Section title={t.chime}>
        <Toggle
          label={t.chimeMuted}
          checked={s.chimeMuted}
          onChange={(chimeMuted) => update({ chimeMuted })}
        />
        <div className="p-3">
          <Segmented
            label={t.chime}
            options={entries(t.chimes)}
            value={s.chimeSound}
            onChange={(chimeSound) => {
              update({ chimeSound });
              if (!s.chimeMuted) audio.chime(chimeSound, "shortBreak", s.chimeVolume);
            }}
          />
        </div>
        <Slider
          label={t.volume}
          value={s.chimeVolume}
          disabled={s.chimeMuted}
          onChange={(chimeVolume) => update({ chimeVolume })}
        />
        <PreviewButton
          disabled={s.chimeMuted || s.chimeVolume === 0}
          onClick={() => audio.chime(s.chimeSound, "shortBreak", s.chimeVolume)}
        />
      </Section>

      <Section title={t.ambient}>
        <div className="p-3">
          <Segmented
            label={t.ambient}
            options={entries(t.ambients)}
            value={s.ambient}
            onChange={(ambient) => update({ ambient })}
          />
          <p className="mt-2 px-1 text-xs text-muted">{t.ambientHint}</p>
        </div>
        <Slider
          label={t.volume}
          value={s.ambientVolume}
          disabled={s.ambient === "off"}
          onChange={(ambientVolume) => update({ ambientVolume })}
        />
        <PreviewButton
          disabled={s.ambient === "off" || s.ambientVolume === 0}
          onClick={() => s.ambient !== "off" && audio.previewAmbient(s.ambient, s.ambientVolume)}
        />
      </Section>

      <Section title={t.appearance}>
        <div className="p-3">
          <h3 className="mb-2 px-1">{t.theme}</h3>
          <Segmented
            label={t.theme}
            options={entries(t.themes)}
            value={s.theme}
            onChange={(theme) => update({ theme })}
          />
        </div>
        <div className="p-3">
          <h3 className="mb-2 px-1">{t.palette}</h3>
          <PalettePicker value={s.palette} onChange={(palette) => update({ palette })} />
        </div>
        <div className="p-3">
          <h3 className="mb-2 px-1">{t.language}</h3>
          <Segmented
            label={t.language}
            options={entries({ system: t.systemLanguage, ...LANGUAGES })}
            value={s.language}
            onChange={(language) => update({ language })}
          />
        </div>
      </Section>

      <Section title={t.window}>
        <Toggle
          label={t.closeToTray}
          hint={platform.tray ? undefined : t.noTray}
          disabled={!platform.tray}
          checked={platform.tray && s.closeToTray}
          onChange={(closeToTray) => update({ closeToTray })}
        />
        <Toggle
          label={t.alwaysOnTop}
          hint={platform.wayland ? t.waylandHint : undefined}
          disabled={platform.wayland}
          checked={!platform.wayland && s.alwaysOnTop}
          onChange={(alwaysOnTop) => update({ alwaysOnTop })}
        />
      </Section>

      <Section title={t.shortcuts}>
        {shortcuts.map(([key, text]) => (
          <div key={key} className="flex items-center justify-between px-4 py-2.5">
            <span>{text}</span>
            <kbd className="rounded-md border border-line bg-bg px-2 py-0.5 font-sans text-xs text-muted">
              {key}
            </kbd>
          </div>
        ))}
      </Section>
    </div>
  );
}
