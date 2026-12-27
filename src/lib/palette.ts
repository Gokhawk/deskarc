import palettes from "../palettes.json";
import type { Mode, Palette } from "./ipc";

export const PALETTES: Record<Palette, Record<"light" | "dark", Record<Mode, string>>> = palettes;
