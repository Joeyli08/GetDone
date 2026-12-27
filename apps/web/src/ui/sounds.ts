// The sounds a task makes as it is marked done (docs/ui/settings.md): the app's own, rendered as samples by
// `sound-shapes.ts` and, in the phone apps, baked into their bundles to play on the ringer/alert volume; or
// the sounds of the plugin's theme in use (docs/design/plugins/theme.md).

import { useSyncExternalStore } from "react";
import { app } from "../api/http";
import { GetDone } from "../native";
import { type Sound, SOUNDS, renderSound } from "./sound-shapes";

export { SOUNDS, type Sound };

export const DONE_SOUND = "getdone.doneSound";
/** Whether the theme's sounds play for a task done that unlocks others, and for the last of 待办 done. */
export const THEME_SOUNDS = "getdone.themeSounds";

export type DoneSound = Sound | "theme";

export const isDoneSound = (s: string | null): s is DoneSound => s === "theme" || SOUNDS.includes(s as Sound);

/** What tasks done can do: be done, unlock tasks of the user's, leave nothing in 待办 as it lists them. */
export type Tick = "done" | "unlock" | "clear";

/** The sounds of the plugin's theme in use, as its package has them: each decoded as it first plays. */
type ThemeSound = { bytes: Uint8Array<ArrayBuffer>; decoded?: Promise<AudioBuffer> };
let themeSounds: Partial<Record<Tick, ThemeSound>> = {};
const heard = new Set<() => void>();
const listen = (f: () => void) => (heard.add(f), () => void heard.delete(f));

export function setThemeSounds(sounds: Partial<Record<Tick, Uint8Array<ArrayBuffer>>>) {
  themeSounds = Object.fromEntries(Object.entries(sounds).map(([tick, bytes]) => [tick, { bytes }]));
  for (const f of heard) f();
}

/** The sounds the theme in use has. */
export const useThemeSounds = () => useSyncExternalStore(listen, () => themeSounds);

let audio: AudioContext | undefined;
const made = new Map<Sound, AudioBuffer>();

/** Plays the app's own `sound`: in the phone apps natively, on the ringtone (Android) or alert (iOS)
 * volume, and through Web Audio elsewhere or should the native part not have it yet. */
export function play(sound: DoneSound) {
  if (sound === "theme") return playTheme("done");
  if (app === "android" || app === "ios") {
    void GetDone.doneSound({ sound }).catch(() => playWeb(sound));
    return;
  }
  playWeb(sound);
}

function playWeb(sound: Sound) {
  const context = sounding();
  let buffer = made.get(sound);
  if (!buffer) {
    const data = renderSound(sound, context.sampleRate);
    buffer = context.createBuffer(1, data.length, context.sampleRate);
    buffer.copyToChannel(data, 0);
    made.set(sound, buffer);
  }
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
}

function sounding() {
  audio ??= new AudioContext();
  // Suspended while the app was away, on iOS.
  if (audio.state !== "running") void audio.resume();
  return audio;
}

function playTheme(tick: Tick) {
  // eslint-disable-next-line no-restricted-syntax -- done in the background, as docs/web.md#出错 has it: to the console
  themeSound(sounding(), tick).catch((e: unknown) => console.warn("the theme's sound not played", e));
}

/** The theme's sound for `tick`, for 3 seconds at most; none with no such sound. */
async function themeSound(context: AudioContext, tick: Tick) {
  const t = themeSounds[tick];
  if (!t) return;
  // A copy, as decoding takes the bytes away.
  t.decoded ??= context.decodeAudioData(t.bytes.slice().buffer);
  const buffer = await t.decoded;
  // Not once the theme has gone meanwhile.
  if (themeSounds[tick] !== t) return;
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  source.stop(context.currentTime + 3);
}

/** Plays the sound chosen for tasks marked done here, if any, or where those are turned on the theme's for what
 * else they did, leaving 待办 empty before unlocking (docs/ui/settings.md). */
export function playDone(did: Partial<Record<Tick, boolean>>) {
  const sound = localStorage.getItem(DONE_SOUND);
  if (!isDoneSound(sound)) return;
  const theirs = localStorage.getItem(THEME_SOUNDS) === "on" ? (["clear", "unlock"] as const).find((tick) => did[tick] && themeSounds[tick]) : undefined;
  if (theirs) playTheme(theirs);
  else play(sound);
}
