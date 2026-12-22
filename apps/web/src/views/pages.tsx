// The app's pages: its own (今日待办, 星标, 计划内, 日历, 列表, 设置) and the plugins' pages, reached from the lists
// drawer and the sidebar (docs/design/todo-lists.md). The tab bar and its settings are gone.

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { useLocation, useSearchParams } from "wouter";
import { inCard } from "../api/http";
import { inPanel } from "../desktop";
import { type PluginPageOf, usePluginPages } from "../plugins/here";
import { tr } from "../i18n";
import { keep, useKept } from "../kept";
import { useBuiltIn, useView } from "../session";
import { CalendarCheck, CalendarClock, Star } from "lucide-react";
import { CalendarDays, Folder, Icon, Settings } from "../ui/icons";
import { rearranged } from "./drag";
import { folderUrl, pluginPageUrl, settingsUrl } from "./nav";
import { type Kept, MORE, OWN, type Own, arranged, keyAt } from "./page-order";
import { PluginIcon, keyOf, named } from "./PluginPages";

/** A page here: GetDone's own, or a plugin's. */
export type Page = Own | PluginPageOf;

/** On the earlier tab bar: a page, or the 更多 item. */
export type Entry = Page | typeof MORE;

const ICONS = { today: CalendarCheck, starred: Star, planned: CalendarClock, calendar: CalendarDays, folders: Folder, settings: Settings };

export const pageKey = (e: Entry): string => (typeof e === "string" ? e : keyOf(e));

export function pageUrl(p: Page): string {
  if (typeof p !== "string") return pluginPageUrl(p.plugin.id, p.page.id);
  return p === "today" ? "/today" : p === "starred" ? "/starred" : p === "planned" ? "/planned" : p === "calendar" ? "/calendar" : p === "folders" ? folderUrl(null) : settingsUrl();
}

export function pageTitle(p: Page): string {
  if (typeof p !== "string") return named(p).title;
  return p === "today" ? tr("今日待办") : p === "starred" ? tr("星标") : p === "planned" ? tr("计划内") : p === "calendar" ? tr("日历视图") : p === "folders" ? tr("列表") : tr("设置");
}

export function PageIcon({ p, size }: { p: Page; size: number }) {
  return typeof p === "string" ? <Icon of={ICONS[p]} size={size} /> : <PluginIcon k={p.plugin.package!} path={p.page.icon} size={size} />;
}

// Named when the plugins' pages were all it kept.
const PREFIX = "getdone.pluginPages:";

const read = (kept: string | null): Kept => ({ order: [], hidden: [], last: null, ...(kept && JSON.parse(kept)) });

function useKeptPages(): [Kept, (change: Partial<Kept>) => void] {
  const { board } = useView();
  const key = PREFIX + board.me;
  // Onto what is kept as it is changed: another window may have changed something else just before.
  const change = useCallback((change: Partial<Kept>) => keep(key, JSON.stringify({ ...read(localStorage.getItem(key)), ...change })), [key]);
  return [read(useKept(key)[0]), change];
}

/** The pages here as this device arranges them, with those turned off or hidden: `bar`, the old tab bar's, which the
 * sidebar lists on top too; `more`, the others, in 更多. `home`, the address the app opens on: 今日待办. */
export function usePages(location: string) {
  const plugins = usePluginPages();
  const [kept, change] = useKeptPages();
  const calendar = useBuiltIn("calendar");
  const pages = new Map<string, Page>([...OWN.map((o) => [o, o] as const), ...plugins.map((p) => [keyOf(p), p] as const)]);
  const here = [...pages.keys()];
  const { bar, more } = arranged(kept, here);
  const on = (k: string) => (k === "calendar" ? calendar : true);
  const shows = (k: string) => on(k) && !kept.hidden.includes(k);
  const page = (k: string) => pages.get(k)!;
  const shownMore = more.filter(shows);
  const at = keyAt(location, { calendar });
  const opened = more.includes(at) && on(at) ? at : null;
  const last = kept.last !== null && more.includes(kept.last) && shows(kept.last) ? kept.last : null;
  const current = opened ?? last ?? (shownMore.length === 1 ? shownMore[0] : null);
  const tab = current === null ? null : page(current);
  const shownBar: Entry[] = bar.filter((k) => (k === MORE ? shownMore.length > 0 : shows(k))).map((k) => (k === MORE ? MORE : page(k)));
  const first = shownBar.map((e) => (e === MORE ? tab : e)).find((p) => p !== null && p !== "settings");
  // The app opens on 今日待办, where there is one; the arrangement picked on this device does not move it.
  return {
    kept,
    change,
    here,
    bar: bar.map((k): Entry => (k === MORE ? MORE : page(k))),
    more: more.map(page),
    shown: { bar: shownBar, more: shownMore.map(page) },
    opened,
    tab,
    home: shows("today") ? "/today" : pageUrl(first ?? "folders"),
    /** Puts the pages in 更多 shown, by key, in the order `now`, in the places they had: those hidden keep theirs. */
    arrange: (now: string[]) => change({ order: rearranged(kept.order, more, now) }),
  };
}

/** As the main window opens at `/`, the app's address without more, home: 今日待办. */
export function OpenHome() {
  const [location, navigate] = useLocation();
  const [params] = useSearchParams();
  const { home } = usePages(location);
  const opened = useRef(location === "/" && !params.toString());
  useLayoutEffect(() => {
    if (opened.current && home !== "/") navigate(home, { replace: true });
    opened.current = false;
  }, [home, navigate]);
  return null;
}

/** Whether the main window at `location` is going home at once: the app's address `/` without more. What takes an
 * address's parameters waits till it is there, not to send it back. */
export function useGoingHome(location: string): boolean {
  const [params] = useSearchParams();
  return location === "/" && !params.toString() && !inPanel && !inCard;
}

/** Keeps the page at `location`, when in 更多, as the one opened there last, which its item shows: as this window opens
 * it, not again as another window keeps its own. */
export function useKeepLast(location: string) {
  const { opened, change } = usePages(location);
  useEffect(() => {
    if (opened) change({ last: opened });
  }, [opened, change]);
}
