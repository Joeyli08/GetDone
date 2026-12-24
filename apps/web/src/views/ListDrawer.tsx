// The lists drawer on a phone: who I am and search on top, then the smart lists above a line (今日待办,
// 星标, 计划内, 已完成, 日历视图, 任务), and below it the lists I made; 新建列表 at the foot. Both groups
// drag into another order (docs/design/todo-lists.md#列表抽屉手机与侧栏桌面).

import { CalendarClock, ChevronRight, Star, Sun } from "lucide-react";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useLocation } from "wouter";
import type { FolderId } from "../api/types/FolderId";
import { useBuiltIn, useSession, useView } from "../session";
import { Avatar } from "../ui/Avatar";
import { useBack } from "../ui/back";
import { useNow } from "../ui/hooks";
import { CalendarDays, Done, HouseCheck, Icon, Plus, Search, Settings } from "../ui/icons";
import { shownName } from "../profile";
import { moved, useRowDrag } from "./drag";
import { useNewFolder, usePlaceFolder } from "./FolderMenu";
import { ROOT_KEY, type SmartKey, defaultSmart, movedKeys, useListOrder } from "./list-order";
import { folderUrl, settingsUrl } from "./nav";
import { type Page, pageKey, usePages } from "./pages";
import { SidebarPanel } from "./PluginPanels";
import { useSidebarEntries } from "./plugin-sidebar";
import { plannedTasks, starredTasks } from "./smart";
import { useTodayTasks } from "./today";
import { tr } from "../i18n";

/** The drawer's rows: smart lists always, then the lists the user made. */
export function ListDrawer({ open, onClose }: { open: boolean; onClose(): void }) {
  const { board } = useView();
  const { user } = useSession();
  const [location, navigate] = useLocation();
  const now = useNow();
  const today = useTodayTasks(now);
  const starred = useMemo(() => starredTasks(board), [board]);
  const planned = useMemo(() => plannedTasks(board), [board]);
  const lists = board.subfolders(null);
  const { more } = usePages("");
  const calendar = useBuiltIn("calendar");
  const newList = useNewFolder();
  const place = usePlaceFolder();
  const order = useListOrder();
  const smart = order.smart(defaultSmart(calendar));
  const listKeys = order.lists(lists.map((f) => f.id));
  const folderById = new Map(lists.map((f) => [f.id, f]));
  useBack("page", open ? onClose : null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, onClose]);
  const smartList = useRef<HTMLDivElement>(null);
  useRowDrag(smartList, ".ld-item", {
    places: (from) => smart.map((_, at) => ({ at, rows: () => moved(smart.length, from, at) })),
    drop: (from, to) => order.arrangeSmart(smart, movedKeys(smart, from, to)),
    canInto: () => false,
    into() {},
  });
  const listsList = useRef<HTMLDivElement>(null);
  useRowDrag(listsList, ".ld-item", {
    places: (from) => listKeys.map((_, at) => ({ at, rows: () => moved(listKeys.length, from, at) })),
    drop: (from, to) => {
      const now = movedKeys(listKeys, from, to);
      order.arrangeLists(listKeys, now);
      // A folder dragged below the line goes to its place in the account too.
      const key = listKeys[from];
      const after = now[now.indexOf(key) + 1];
      place(key as FolderId, null, (after ?? null) as FolderId | null);
    },
    canInto: (from, into) => into !== null && into !== listKeys[from] && board.canMove(listKeys[from] as FolderId, into as FolderId),
    into: (from, into) => {
      const key = listKeys[from] as FolderId;
      place(key, into as FolderId, null);
    },
  });
  const go = (to: string) => {
    onClose();
    navigate(to);
  };
  const count = (n: number) => (n > 0 ? <span className="ld-count">{n}</span> : null);
  const cls = (on: boolean) => (on ? " on" : "");
  // The other pages this device has, wherever they were arranged: they are reached from the drawer now.
  const known = new Set(["today", "starred", "planned", "calendar", "folders", "settings"]);
  const extras: Page[] = [...more];
  const other = extras.filter((p, i) => !known.has(pageKey(p)) && extras.findIndex((q) => pageKey(q) === pageKey(p)) === i);
  const sidebarEntries = useSidebarEntries(other);
  const smartRow = (k: SmartKey): ReactNode => {
    switch (k) {
      case "today":
        return (
          <button key={k} className={`ld-item${cls(location === "/today")}`} onClick={() => go("/today")}>
            <span className="ld-ic ld-today">
              <Sun size={22} />
            </span>
            <span className="ld-label">{tr("今日待办")}</span>
            {count(today.length)}
          </button>
        );
      case "starred":
        return (
          <button key={k} className={`ld-item${cls(location === "/starred")}`} onClick={() => go("/starred")}>
            <span className="ld-ic ld-star">
              <Star size={22} />
            </span>
            <span className="ld-label">{tr("星标")}</span>
            {count(starred.length)}
          </button>
        );
      case "planned":
        return (
          <button key={k} className={`ld-item${cls(location === "/planned")}`} onClick={() => go("/planned")}>
            <span className="ld-ic ld-plan">
              <CalendarClock size={22} />
            </span>
            <span className="ld-label">{tr("计划内")}</span>
            {count(planned.length)}
          </button>
        );
      case "done":
        return (
          <button key={k} className={`ld-item${cls(location === "/done")}`} onClick={() => go("/done")}>
            <span className="ld-ic ld-done">
              <Icon of={Done} size={21} />
            </span>
            <span className="ld-label">{tr("已完成")}</span>
          </button>
        );
      case "calendar":
        return (
          <button key={k} className={`ld-item${cls(location === "/calendar")}`} onClick={() => go("/calendar")}>
            <span className="ld-ic ld-cal">
              <CalendarDays size={22} />
            </span>
            <span className="ld-label">{tr("日历视图")}</span>
          </button>
        );
      case ROOT_KEY:
        return (
          <button key={k} className={`ld-item ld-list ld-default${cls(location === folderUrl(null))}`} onClick={() => go(folderUrl(null))}>
            <span className="ld-ic ld-tasks">
              <Icon of={HouseCheck} size={22} />
            </span>
            <span className="ld-label">{board.folderName(null)}</span>
            {count(board.within(null).filter((t) => t.done_at === null && t.folder_id === null).length)}
            <ChevronRight size={18} className="ld-chev" />
          </button>
        );
    }
  };
  return (
    <>
      <div className={`lists-scrim${open ? " on" : ""}`} onClick={onClose} aria-hidden />
      <aside className={`lists-drawer${open ? " on" : ""}`} role="dialog" aria-label={tr("列表")} aria-modal="true" inert={!open}>
        <header className="ld-head">
          <button className="ld-me" onClick={() => go(settingsUrl())} aria-label={tr("资料与设置")}>
            <Avatar user={user} size={44} />
            <span className="ld-name">{shownName(user.display_name)}</span>
          </button>
          <button className="icon-btn ld-search" onClick={() => go("/search")} aria-label={tr("搜索")}>
            <Icon of={Search} size={22} />
          </button>
        </header>
        <div className="ld-scroll">
          <nav className="ld-nav reorderable" ref={smartList}>
            {smart.map(smartRow)}
          </nav>
          <div className="ld-sep" />
          <nav className="ld-nav ld-lists reorderable" ref={listsList}>
            {listKeys.map((k) => {
              const f = folderById.get(k as FolderId);
              if (!f) return null;
              return (
                <button key={k} className={`ld-item ld-list${cls(location === folderUrl(f.id))}`} data-into={f.id} onClick={() => go(folderUrl(f.id))}>
                  <span className="ld-label">{f.name}</span>
                  {count(board.within(f.id).filter((t) => t.done_at === null).length)}
                  <ChevronRight size={18} className="ld-chev" />
                </button>
              );
            })}
          </nav>
          {other.length > 0 && (
            <>
              <div className="ld-sep" />
              <nav className="ld-nav ld-more">
                {sidebarEntries.map((e) =>
                  e.kind === "row" ? (
                    <button key={e.row.key} className={`ld-item${cls(e.row.on)}`} style={e.row.depth ? { paddingLeft: 24 + e.row.depth * 12 } : undefined} onClick={() => go(e.row.to)}>
                      <span className="ld-ic">{e.row.icon}</span>
                      <span className="ld-label">{e.row.title}</span>
                      {e.row.value !== undefined && <span className="ld-count">{e.row.value}</span>}
                    </button>
                  ) : (
                    <SidebarPanel key={e.panel.key} of={e.panel} />
                  ),
                )}
              </nav>
            </>
          )}
        </div>
        <footer className="ld-foot">
          <button className="ld-new" onClick={() => (onClose(), void newList(null, tr("新建列表")))}>
            <Icon of={Plus} size={22} />
            {tr("新建列表")}
          </button>
          <button className="icon-btn" onClick={() => go(settingsUrl())} aria-label={tr("设置")}>
            <Icon of={Settings} size={22} />
          </button>
        </footer>
      </aside>
    </>
  );
}
