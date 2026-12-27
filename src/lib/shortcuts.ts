export type Action = "toggle" | "reset" | "skip" | "mini";

const KEYS: Record<string, Action> = {
  Space: "toggle",
  KeyR: "reset",
  KeyS: "skip",
  KeyM: "mini",
};

export interface KeyInfo {
  code: string;
  repeat: boolean;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
}

export interface FocusInfo {
  /** Focus is in a field that accepts typing. */
  typing: boolean;
  /** Focus is on a control that Space activates natively. */
  button: boolean;
}

export function resolveShortcut(key: KeyInfo, focus: FocusInfo): Action | null {
  if (key.repeat || key.ctrlKey || key.altKey || key.metaKey || focus.typing) return null;
  const action = KEYS[key.code] ?? null;
  return action === "toggle" && focus.button ? null : action;
}

export function describeFocus(target: EventTarget | null): FocusInfo {
  if (!(target instanceof HTMLElement)) return { typing: false, button: false };
  return {
    typing:
      target.isContentEditable ||
      target.matches("textarea, select, input:not([type=range]):not([type=checkbox])"),
    button: target.matches("button, input[type=checkbox]"),
  };
}
