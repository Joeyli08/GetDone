// How a device arranges the app's pages (docs/ui/settings.md#页面), which views/pages.tsx shows: apart, to be tested
// on its own.

import { addedAt, attachmentsAt } from "./nav";

/** GetDone's own pages. 待办 is no longer a page here: its lists and the drawer take its place
 * (docs/design/todo-lists.md). */
export type Own = "today" | "starred" | "planned" | "calendar" | "folders" | "settings";

/** The tab bar's item for the pages in 更多, kept among the pages on it. */
export const MORE = "more";

/** The most the tab bar has, the 更多 item among them. */
export const MAX = 5;

export const OWN: Own[] = ["today", "starred", "planned", "calendar", "folders", "settings"];

/** The key of the page the main window shows at `location`, its own pages' too: 已完成 and the tasks just added are
 * 列表's; at an address of no page here, 今日待办's, where the app opens. */
export function keyAt(location: string, on: { calendar: boolean }): string {
  if (location === "/done" || addedAt(location) !== undefined) return "folders";
  if (location === "/today") return "today";
  if (location === "/starred") return "starred";
  if (location === "/planned") return "planned";
  if (location === "/search") return "search";
  if (location === "/calendar" && on.calendar) return "calendar";
  if (location.startsWith("/folders") || attachmentsAt(location) !== undefined) return "folders";
  if (location.startsWith("/settings")) return "settings";
  const [, plugin, page] = /^\/plugins\/(.+)\/([^/]+)$/.exec(location) ?? [];
  return plugin ? `${plugin} ${page}` : "today";
}

/** What is kept of the pages on this device for each user, each by `pageKey`: those on the tab bar, as `DEFAULT_BAR`
 * till changed; the order of the others, of those not here now too, which keep their place; the plugins' pages
 * hidden; the one in 更多 opened last, which its item shows. */
export interface Kept {
  bar?: string[];
  order: string[];
  hidden: string[];
  last: string | null;
}

export const DEFAULT_BAR = ["today", "starred", "planned", MORE];

/** The keys of the pages `here` in the two parts `kept` has them: the tab bar's, the 更多 item among them, at most
 * `MAX`; and the others in their order, those never put in it last. A plugin back on here may find its page on a full
 * bar: past the room, it goes first in 更多. */
export function arranged(kept: Kept, here: string[]): { bar: string[]; more: string[] } {
  const listed = (kept.bar ?? DEFAULT_BAR).filter((k) => k === MORE || here.includes(k));
  const plugins = listed.filter((k) => k !== MORE && !(OWN as string[]).includes(k));
  const over = listed.length > MAX ? plugins.slice(MAX - listed.length) : [];
  const at = (k: string) => (kept.order.includes(k) ? kept.order.indexOf(k) : kept.order.length);
  const more = here.filter((k) => !listed.includes(k)).sort((a, b) => at(a) - at(b));
  return { bar: listed.filter((k) => !over.includes(k)), more: [...over, ...more] };
}
