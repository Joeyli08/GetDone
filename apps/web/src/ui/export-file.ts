// Saves exported data where the user chooses: the apps ask for a folder with their native picker, a
// browser with Chromium's directory picker, and the rest fall back to a download.

import { app, phoneApp } from "../api/http";
import * as desktop from "../desktop";
import { GetDone } from "../native";
import { download } from "./files";

/** Where an export went: its file name, the folder's name when known, and the full path when the app has one. */
export interface SavedExport {
  name: string;
  folder?: string;
  path?: string;
}

/** Saves `bytes` as `name` of `type` in a folder the user chooses. `null` when they cancelled. */
export async function saveExport(name: string, bytes: Uint8Array, type: string): Promise<SavedExport | null> {
  if (app === "desktop") {
    const to = await desktop.saveExport(name, bytes);
    if (!to) return null;
    const at = Math.max(to.lastIndexOf("/"), to.lastIndexOf("\\"));
    const file = at >= 0 ? to.slice(at + 1) : to;
    return { name: file, folder: at >= 0 ? to.slice(0, at) : undefined, path: to };
  }
  if (phoneApp) {
    const result = await GetDone.saveExport({ name, type, data: base64(bytes) });
    return result.saved ? { name: result.saved, ...(result.folder && { folder: result.folder }) } : null;
  }
  if (window.showDirectoryPicker) {
    let dir: FileSystemDirectoryHandle;
    try {
      dir = await window.showDirectoryPicker({ id: "getdone-export", mode: "readwrite" });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return null;
      throw e;
    }
    const saved = await unusedName(dir, name);
    const file = await dir.getFileHandle(saved, { create: true });
    const out = await file.createWritable();
    try {
      await out.write(blob(bytes, type));
    } finally {
      await out.close();
    }
    return { name: saved, folder: dir.name };
  }
  download(name, blob(bytes, type));
  return { name };
}

/** A copy of `bytes` as a Blob of `type`, as Blob takes an ArrayBuffer of its own. */
function blob(bytes: Uint8Array, type: string): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type });
}

/** `name` in `dir`, with a number added when a file of that name is already there. */
async function unusedName(dir: FileSystemDirectoryHandle, name: string): Promise<string> {
  const dot = name.lastIndexOf(".");
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : "";
  for (let n = 1; ; n++) {
    const candidate = n === 1 ? name : `${stem} (${n})${extension}`;
    try {
      await dir.getFileHandle(candidate);
    } catch (e) {
      if (e instanceof DOMException && e.name === "NotFoundError") return candidate;
      throw e;
    }
  }
}

/** `bytes` in base64, as the mobile apps' bridge takes the export. */
function base64(bytes: Uint8Array): string {
  const parts: string[] = [];
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) parts.push(String.fromCharCode(...bytes.subarray(i, i + chunk)));
  return btoa(parts.join(""));
}
