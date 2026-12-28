// How much text is enlarged here (docs/ui.md#字体和字号). On Android the system's font size reaches the page as
// a text zoom: fonts and line heights grow, no other length does. iOS and HarmonyOS hand their text size over
// to the page, which scales its own fonts by it. The app's own text size, chosen in the appearance settings
// and kept on this device, goes on top: following the system, or a factor of its own that overrides it.

import { useSyncExternalStore } from "react";
import { keep, onKept } from "./kept";

export type TextSize = "system" | "small" | "standard" | "large";

/** The factors of the app's own choices, as the widgets' text sizes. */
export const TEXT_SIZE_FACTORS: Record<Exclude<TextSize, "system">, number> = { small: 0.88, standard: 1, large: 1.15 };

const KEY = "getdone.textSize";

/** How much the WebView itself enlarges text here, measured as the page starts. */
let zoomed = 1;
/** The system's text size, handed over by the app where the WebView leaves fonts as they are (iOS, HarmonyOS). */
let handed = 1;
/** The effective factor: what text and the heights fixed for it follow. */
let scale = 1;
/** What the styles multiply their font sizes by: `scale` without what the WebView already enlarges them by. */
let font = 1;
/** Whether this window's text follows the setting and the system: the desktop's widgets and reminder card keep
 * their own sizes. */
let own = true;
let shown: TextSize = "system";

const listeners = new Set<() => void>();

const notify = () => {
  for (const l of listeners) l();
};

/** The text size chosen here; a value this version does not know is following the system. */
export function textSize(): TextSize {
  const v = localStorage.getItem(KEY);
  return v === "small" || v === "standard" || v === "large" ? v : "system";
}

/** Keeps the text size chosen here: the system's, or one of the app's own, for this device alone. */
export function setTextSize(size: TextSize) {
  keep(KEY, size === "system" ? null : size);
}

/** The factors for `size` on a page the WebView enlarges by `zoomed` and the app hands `handed` to: `scale`
 * is the effective text size, `font` what font sizes are multiplied by (docs/ui.md#字体和字号). */
export function textFactors(size: TextSize, zoomed: number, handed = 1): { scale: number; font: number } {
  const zoom = zoomed > 0 ? zoomed : 1;
  const system = zoom * handed;
  const wanted = size === "system" ? system : TEXT_SIZE_FACTORS[size];
  return { scale: wanted, font: wanted / zoom };
}

function apply() {
  const size = textSize();
  const next = own ? textFactors(size, zoomed, handed) : { scale: 1, font: 1 };
  const changed = next.scale !== scale || next.font !== font || size !== shown;
  scale = next.scale;
  font = next.font;
  shown = size;
  const root = document.documentElement;
  root.style.setProperty("--text-scale", String(scale));
  root.style.setProperty("--text-font", String(font));
  if (changed) notify();
}

/** What the system's text size is here: `value`, from the app (iOS, HarmonyOS). */
export function setSystemTextScale(value: number) {
  if (!(Number.isFinite(value) && value > 0)) return;
  handed = value;
  apply();
}

/** The effective factor: fonts are enlarged by it (partly by the WebView, partly by `--text-font`), and the
 * heights that stay fixed follow it. */
export const textScale = () => scale;

/** Measures how much the WebView enlarges text here, and hands the factors to the styles as `--text-scale`
 * and `--text-font`. `follow` is false in the desktop's widgets and reminder card, which have their own sizes. */
export function measureTextScale(follow = true) {
  own = follow;
  const probe = document.createElement("span");
  probe.textContent = "字";
  probe.style.cssText = "position: absolute; visibility: hidden; font-size: 100px; line-height: 100px";
  document.body.append(probe);
  zoomed = probe.getBoundingClientRect().height / 100;
  probe.remove();
  if (!(zoomed > 0)) zoomed = 1;
  handed = window.__getdoneSystemTextScale && window.__getdoneSystemTextScale > 0 ? window.__getdoneSystemTextScale : 1;
  window.getdoneSetSystemTextScale = setSystemTextScale;
  apply();
}

/** The text size chosen here, and how to choose another, as the settings' page shows it. */
export function useTextSize(): [TextSize, (size: TextSize) => void] {
  const size = useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    textSize,
  );
  return [size, setTextSize];
}

/** The effective text factor, for what lays out by it: a window draws again as it changes. */
export const useTextScale = () =>
  useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    textScale,
  );

// Chosen in another window (the desktop's main window and panel share it), or cleared with everything else.
onKept((key) => {
  if (key === KEY || key === null) apply();
});
