// The order lists show their tasks in, kept on this device for each user: the arrow beside a folder's
// “事项” title picks descending (latest first) for that folder, `null` the root; without it, ascending.

import { useSyncExternalStore } from "react";
import type { FolderId } from "../api/types/FolderId";
import { keep, onKept } from "../kept";
import { useView } from "../session";

const PREFIX = "getdone.listDir:";

const stored = (user: string) => localStorage.getItem(PREFIX + user);
const parse = (saved: string | null) => new Set<FolderId | null>(saved ? JSON.parse(saved) : []);

/** Whether folder `folder` (or the root) lists its tasks latest first on this device. */
export function useListDir(): (folder: FolderId | null) => boolean {
  const { board } = useView();
  const dirs = parse(useSyncExternalStore(onKept, () => stored(board.me)));
  return (folder) => dirs.has(folder);
}

/** Lists `folder`'s tasks latest first, or ascending again. */
export function setListDir(user: string, folder: FolderId | null, desc: boolean) {
  const all = parse(stored(user));
  if (desc) all.add(folder);
  else all.delete(folder);
  keep(PREFIX + user, all.size ? JSON.stringify([...all]) : null);
}
