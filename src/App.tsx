import { listen } from "@tauri-apps/api/event";
import { useCallback, useEffect, useRef, useState } from "react";
import { IconButton, Segmented } from "./components/ui";
import { audio } from "./lib/audio";
import { LanguageContext, MESSAGES } from "./lib/i18n";
import {
  api,
  type Events,
  type Mode,
  type Palette,
  type Settings,
  type Snapshot,
  type Theme,
} from "./lib/ipc";
import { PALETTES } from "./lib/palette";
import { describeFocus, resolveShortcut } from "./lib/shortcuts";
import { MiniView } from "./views/MiniView";
import { SettingsView } from "./views/SettingsView";
import { StatsView } from "./views/StatsView";
import { TimerView } from "./views/TimerView";

type Tab = "timer" | "stats" | "settings";
const TABS: readonly Tab[] = ["timer", "stats", "settings"];

/** Mirrors the backend state: one snapshot, then incremental events. */
function useBackend(onError: (e: unknown) => void) {
  const [state, setState] = useState<Snapshot | null>(null);
  const settings = useRef<Settings | null>(null);
  settings.current = state?.settings ?? null;
  /**
   * Commands run concurrently in the backend, so only one save is in flight.
   * Changes made meanwhile are merged into a single follow-up save.
   */
  const saving = useRef(false);

  useEffect(() => {
    let disposed = false;
    const on = <K extends keyof Events>(name: K, handler: (payload: Events[K]) => void) =>
      listen<Events[K]>(name, (e) => {
        if (!disposed) handler(e.payload);
      });
    const patch = (p: Partial<Snapshot>) => setState((s) => s && { ...s, ...p });
    // Subscribe before taking the snapshot so that no change is missed.
    const subscriptions = Promise.all([
      on("timer-state", (timer) => patch({ timer })),
      on("settings-changed", (settings) => {
        // Ignore the echo of an older save while a newer one is on its way.
        if (!saving.current) patch({ settings });
      }),
      on("data-changed", (data) => patch({ data })),
      on("mini-mode", (mini) => patch({ mini })),
      on("app-error", onError),
      on("session-complete", ({ next }) => {
        const s = settings.current;
        if (s && !s.chimeMuted) audio.chime(s.chimeSound, next, s.chimeVolume);
      }),
    ]);
    subscriptions
      .then(() => api.getSnapshot())
      .then((snapshot) => {
        if (!disposed) setState(snapshot);
      })
      .catch(onError);
    return () => {
      disposed = true;
      void subscriptions.then((stops) => stops.forEach((stop) => stop()));
    };
  }, [onError]);

  const save = useCallback(async () => {
    saving.current = true;
    try {
      let sent: Settings | null = null;
      while (settings.current && settings.current !== sent) {
        sent = settings.current;
        await api.updateSettings(sent);
      }
    } catch (e) {
      onError(e);
      const snapshot = await api.getSnapshot().catch(() => null);
      if (snapshot) setState((s) => s && { ...s, settings: snapshot.settings });
    } finally {
      saving.current = false;
    }
  }, [onError]);

  const update = useCallback(
    (change: Partial<Settings>) => {
      if (!settings.current) return;
      const next = { ...settings.current, ...change };
      settings.current = next;
      setState((s) => s && { ...s, settings: next });
      if (!saving.current) void save();
    },
    [save],
  );

  return { state, update };
}

function useColors(theme?: Theme, palette?: Palette, mode?: Mode) {
  useEffect(() => {
    if (!theme || !palette || !mode) return;
    const query = matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && query.matches);
      const variant = dark ? "dark" : "light";
      const root = document.documentElement;
      root.dataset.theme = variant;
      root.style.setProperty("--accent", PALETTES[palette][variant][mode]);
    };
    apply();
    query.addEventListener("change", apply);
    return () => query.removeEventListener("change", apply);
  }, [theme, palette, mode]);
}

function useShortcuts(toggleMini: () => void) {
  useEffect(() => {
    const actions = { toggle: api.toggle, reset: api.reset, skip: api.skip, mini: toggleMini };
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveShortcut(e, describeFocus(e.target));
      if (!action) return;
      e.preventDefault();
      void actions[action]();
    };
    // A mouse click should not leave focus behind, or Space would press that
    // button again instead of toggling the timer.
    const onClick = (e: MouseEvent) => {
      if (e.detail > 0 && e.target instanceof Element) e.target.closest("button")?.blur();
    };
    addEventListener("keydown", onKeyDown);
    addEventListener("click", onClick);
    return () => {
      removeEventListener("keydown", onKeyDown);
      removeEventListener("click", onClick);
    };
  }, [toggleMini]);
}

export function App() {
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>("timer");
  const onError = useCallback((e: unknown) => setError(String(e)), []);
  const run = useCallback((p: Promise<void>) => void p.catch(onError), [onError]);
  const { state, update } = useBackend(onError);

  const mini = state?.mini ?? false;
  const toggleMini = useCallback(() => run(api.setMiniMode(!mini)), [run, mini]);
  useShortcuts(toggleMini);
  const mode = state?.timer.mode;
  useColors(state?.settings.theme, state?.settings.palette, mode);

  const choice = state?.settings.language ?? "system";
  const language = choice === "system" ? (state?.platform.systemLanguage ?? "en") : choice;
  const t = MESSAGES[language];
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    audio.onUnavailable = () => onError(t.noAudio);
  }, [onError, t]);

  const focusing = mode === "work" && state?.timer.status === "running";
  const ambient = (focusing && state?.settings.ambient) || "off";
  const ambientVolume = state?.settings.ambientVolume ?? 0;
  useEffect(() => audio.setAmbient(ambient, ambientVolume), [ambient, ambientVolume]);

  useEffect(() => {
    if (!error) return;
    const timer = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(timer);
  }, [error]);

  const banner = error && (
    <p
      role="alert"
      className="fixed inset-x-4 bottom-4 z-20 rounded-xl bg-danger px-4 py-3 text-on-accent shadow-lg"
    >
      {error}
    </p>
  );
  if (!state) return banner;
  if (state.mini) {
    return (
      <LanguageContext value={language}>
        <MiniView timer={state.timer} onExpand={toggleMini} />
        {banner}
      </LanguageContext>
    );
  }
  return (
    <LanguageContext value={language}>
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-2 px-4 py-3">
          <nav className="flex-1">
            <Segmented
              label={t.views}
              options={TABS.map((key) => [key, t.tabs[key]] as const)}
              value={tab}
              onChange={setTab}
            />
          </nav>
          <IconButton
            icon="shrink"
            iconSize={18}
            label={`${t.miniView} (M)`}
            className="size-9"
            onClick={toggleMini}
          />
        </header>
        <main className="min-h-0 flex-1 overflow-y-auto">
          {tab === "timer" && (
            <TimerView timer={state.timer} data={state.data} goal={state.settings.dailyGoal} run={run} />
          )}
          {tab === "stats" && <StatsView data={state.data} goal={state.settings.dailyGoal} />}
          {tab === "settings" && (
            <SettingsView settings={state.settings} platform={state.platform} update={update} />
          )}
        </main>
        {banner}
      </div>
    </LanguageContext>
  );
}
