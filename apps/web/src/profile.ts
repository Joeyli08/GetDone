// The profile shown in the lists drawer and the settings: a nickname, which is the account's
// display name, shown in 【】 while it is one Chinese character (the default is 我), and an avatar
// kept in the account's settings so it follows the user across devices. Old pictures kept only in
// this browser are still read as a fallback and moved into the account when it is available.

import { useSyncExternalStore } from "react";
import { UserError, tr } from "./i18n";

const KEY = "getdone.avatar:";

/** The picture shown until the user picks one. */
export const DEFAULT_AVATAR = `${import.meta.env.BASE_URL}avatar-default.svg`;

/** How large the picture may be, in pixels on each side. */
const SIDE = 160;

/** The largest data URL kept: small enough to travel with the account's settings. */
const MAX_CHARS = 300_000;

const listeners = new Set<() => void>();
const cache = new Map<string, string | null>();

/** Whether `name` is one Chinese character, which is written in 【】. */
const oneHan = (name: string) => /^[\u3400-\u9fff]$/.test(name);

/** The nickname as the interface shows it: 我 → 【我】, a longer name as it is. */
export const shownName = (name: string) => (oneHan(name) ? `【${name}】` : name);

/** The avatar data URL `userId` picked on this device before avatars went with the account, or null. */
export function avatarOf(userId: string): string | null {
  if (!cache.has(userId)) {
    try {
      cache.set(userId, localStorage.getItem(KEY + userId));
    } catch {
      cache.set(userId, null);
    }
  }
  return cache.get(userId) ?? null;
}

/** Keeps `data` for `userId` on this device (used while the account's settings are not known yet). */
export function setAvatar(userId: string, data: string | null) {
  try {
    if (data === null) localStorage.removeItem(KEY + userId);
    else localStorage.setItem(KEY + userId, data);
  } catch {
    throw new UserError(tr("头像无法保存：浏览器存储空间不足"));
  }
  cache.set(userId, data);
  for (const f of listeners) f();
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

/** The avatar `userId` picked on this device, or null for the default. */
export const useAvatar = (userId: string) => useSyncExternalStore(subscribe, () => avatarOf(userId));

/** Scales the picture in `file` to a square of `SIDE` pixels and gives it as a JPEG data URL. */
export async function avatarFrom(file: File): Promise<string> {
  if (!file.type.startsWith("image/")) throw new UserError(tr("请选择图片文件"));
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {
      throw new UserError(tr("无法读取这张图片，请换一张"));
    });
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = SIDE;
    const ctx = canvas.getContext("2d")!;
    // Centre-cropped square, drawn on white so transparent pictures do not turn black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, SIDE, SIDE);
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, SIDE, SIDE);
    const data = canvas.toDataURL("image/jpeg", 0.82);
    if (data.length > MAX_CHARS) throw new UserError(tr("这张图片太大，请换一张"));
    return data;
  } finally {
    URL.revokeObjectURL(url);
  }
}
