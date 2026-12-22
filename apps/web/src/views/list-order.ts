// The order of the lists drawer and the desktop sidebar, kept on this device for each user: the smart lists
// above the line (今日待办, 星标, 计划内, 已完成, 日历视图, then the default list 任务), and the user's lists
// below it (docs/design/todo-lists.md#列表抽屉手机与侧栏桌面). A folder moved below the line is moved in the account too.

import { useCallback, useSyncExternalStore } from "react";
import type { FolderId } from "../api/types/FolderId";
import { keep, onKept } from "../kept";
import { useView } from "../session";
import { rearranged } from "./drag";

/** The default list 任务, the root folder, which sits above the line right below 日历视图. */
export const ROOT_KEY = "root";

/** The smart lists in their default order, 任务 last. */
export const SMART_DEFAULT = ["today", "starred", "planned", "done", "calendar", ROOT_KEY] as const;
export type SmartKey = (typeof SMART_DEFAULT)[number];

const PREFIX = "getdone.listOrder:";

interface Kept {
  smart: string[];
  lists: string[];
}

const strings = (v: unknown): string[] =>
  Array.isArray(v) ? [...new Set(v.filter((k): k is string => typeof k === "string"))] : [];

const parsed = (raw: string | null): Kept => {
  if (!raw) return { smart: [], lists: [] };
  try {
    const v = JSON.parse(raw) as { smart?: unknown; lists?: unknown };
    return { smart: strings(v.smart), lists: strings(v.lists) };
  } catch {
    return { smart: [], lists: [] };
  }
};

/** The keys `shown`, in the order `kept` has them, those not in it yet after, as `shown` gives them. */
const ordered = (kept: string[], shown: string[]): string[] => [
  ...kept.filter((k) => shown.includes(k)),
  ...shown.filter((k) => !kept.includes(k)),
];

export function useListOrder() {
  const { board } = useView();
  const key = PREFIX + board.me;
  const raw = useSyncExternalStore(onKept, () => localStorage.getItem(key));
  const kept = parsed(raw);
  const change = useCallback(
    (change: (cur: Kept) => Kept) => {
      keep(key, JSON.stringify(change(parsed(localStorage.getItem(key)))));
    },
    [key],
  );
  return {
    /** The smart lists to show, among `available`, in their order. */
    smart: (available: SmartKey[]): SmartKey[] => ordered(kept.smart, available) as SmartKey[],
    /** The user's lists under the line, among `available` (folder ids), in their order. */
    lists: (available: string[]): string[] => ordered(kept.lists, available.filter((k) => k !== ROOT_KEY)),
    /** Puts the smart lists (任务 among them) `shown` in the order `now`, in the places the hidden ones had. */
    arrangeSmart: (shown: string[], now: string[]) => change((cur) => ({ ...cur, smart: rearranged(cur.smart, shown, now) })),
    /** Puts the lists below the line `shown` in the order `now`, hidden ones keeping theirs. */
    arrangeLists: (shown: string[], now: string[]) => change((cur) => ({ ...cur, lists: rearranged(cur.lists, shown, now) })),
    /** Keeps the order here in step with a folder moved in the folder tree (docs/ui/drag.md): at the root it
     * takes its place before `before` (or last); inside a folder it leaves the root's rows. */
    folderPlaced: (shown: string[], folder: FolderId, parent: FolderId | null, before: FolderId | null) => {
      const next = shown.filter((k) => k !== folder);
      if (parent === null) {
        const at = before === null ? -1 : next.indexOf(before);
        next.splice(at < 0 ? next.length : at, 0, folder);
      }
      change((cur) => ({ ...cur, lists: rearranged(cur.lists, shown, next) }));
    },
  };
}

/** The visible smart lists in their default order, 日历视图 left out when its plugin is off. */
export const defaultSmart = (calendar: boolean): SmartKey[] => SMART_DEFAULT.filter((k) => k !== "calendar" || calendar);

/** The keys in the order they are after row `from` is moved to place `to` in the list without it. */
export const movedKeys = (keys: string[], from: number, to: number): string[] => {
  const rest = keys.filter((_, i) => i !== from);
  rest.splice(to, 0, keys[from]);
  return rest;
};
