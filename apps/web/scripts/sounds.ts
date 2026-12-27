// Writes the app's own done sounds (docs/ui/settings.md) into the phone apps' bundles: Android's res/raw
// and iOS's sounds folder. The native parts play those on the ringtone (Android) or alert (iOS) volume,
// not the media volume. Run from apps/web with `node scripts/sounds.ts` after changing the shapes; the
// web app itself still renders the same samples in the browser (ui/sound-shapes.ts).
/// <reference types="node" />
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { SOUNDS, renderSound } from "../src/ui/sound-shapes.ts";

const RATE = 44100;
const here = dirname(fileURLToPath(import.meta.url));
const ANDROID = join(here, "../../android/app/src/main/res/raw");
const IOS = join(here, "../../ios/App/App/sounds");

/** `samples` as a mono 16-bit PCM WAV file. */
function wav(samples: Float32Array, rate: number) {
  const bytes = samples.length * 2;
  const out = Buffer.alloc(44 + bytes);
  out.write("RIFF", 0, "ascii");
  out.writeUInt32LE(36 + bytes, 4);
  out.write("WAVE", 8, "ascii");
  out.write("fmt ", 12, "ascii");
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write("data", 36, "ascii");
  out.writeUInt32LE(bytes, 40);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), 44 + i * 2);
  return out;
}

mkdirSync(ANDROID, { recursive: true });
mkdirSync(IOS, { recursive: true });
for (const sound of SOUNDS) {
  const data = wav(renderSound(sound, RATE), RATE);
  writeFileSync(join(ANDROID, `done_${sound}.wav`), data);
  writeFileSync(join(IOS, `done_${sound}.wav`), data);
}
console.log(`${SOUNDS.length} 种完成音效已写入 Android 与 iOS 资源`);
