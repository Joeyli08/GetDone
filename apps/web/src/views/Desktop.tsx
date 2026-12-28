// The desktop layout: folders on the left, which can be folded away, the list in the middle, and the
// open task's details on the right.

import { CalendarClock, ChevronRight, ChevronsDownUp, ChevronsUpDown, Lock, PanelLeft, Star, Sun } from "lucide-react";
import { Fragment, type MouseEvent, type ReactNode, type RefObject, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Link, Redirect, useLocation, useSearchParams } from "wouter";
import { useKeptScroll } from "../ui/scroll";
import { useHistoryState } from "wouter/use-browser-location";
import type { FolderId } from "../api/types/FolderId";
import { formatToday } from "../domain/dates";
import { lockNow, usePrivacyLock } from "../lock";
import { useBlankCloses } from "../prefs";
import { useBuiltIn, useSession, useView } from "../session";
import { back, useBack } from "../ui/back";
import { Tip } from "../ui/feedback";
import { Fold } from "../ui/fold";
import { useNow, useThreeColumns } from "../ui/hooks";
import { AddedBody } from "./added";
import { Back, CalendarDays, Done, HouseCheck, Icon, Plus, Search, Settings } from "../ui/icons";
import { inSelection } from "../ui/menu";
import { BatchButton, BatchTools, batchTitle, useBatch } from "./batch";
import { useColumns } from "./columns";
import { Crumbs } from "./crumbs";
import { Detail } from "./Detail";
import { moved, useRowDrag, useTreeDrag } from "./drag";
import { FolderContextMenu, FolderMenu, useNewFolder, usePlaceFolder } from "./FolderMenu";
import { CalendarBody, CalendarViewSeg, useCalendarPick, useCalendarView, useMonthTitles } from "./calendar";
import { setClosedFolders, setFolderClosed, useClosedFolders } from "./closed-folders";
import { DoneViewSeg, RecapBody, useDoneView } from "./recap";
import { DoneBody, FolderBody, FolderGraph, FolderViewSeg, SearchResults, useShownView } from "./lists";
import { TodayBody, TodaySuggestButton, useTodayTasks } from "./today";
import { PlannedBody, StarredBody, plannedTasks, starredTasks } from "./smart";
import { QuickAdd } from "./quick-add";
import { LevelCrumbs, PluginPageBody, PluginSettingsButton, PluginViewBody, usePluginPageAt } from "./PluginPages";
import { MORE } from "./page-order";
import { type Page, pageKey, useKeepLast, usePages } from "./pages";
import { SidebarPanel } from "./PluginPanels";
import { useSidebarEntries } from "./plugin-sidebar";
import { type Levels, levelNames } from "../plugins/host";
import { said } from "./plugin-switches";
import { ROOT_KEY, type SmartKey, defaultSmart, movedKeys, useListOrder } from "./list-order";
import { addedAt, attachmentsAt, folderUrl, settingsUrl, useRevealRequest, useSelection } from "./nav";
import { type SettingsAt, SettingsPage, settingsHead, useSettingsAt } from "./Settings";
import { Avatar } from "../ui/Avatar";
import { shownName } from "../profile";
import { FolderName, SharedWith, sharer } from "./share";
import { FolderDescription } from "./folder-description";
import { type AttachmentKind, AttachmentsBody, KindSeg } from "./folder-attachments";
import { tr } from "../i18n";

/** What a click in the middle column is meant for; anywhere else there it closes the details. The
 * time grid's blank half hours and the month's days written with titles are picked, the column edges
 * dragged. */
const MEANT = "button, a, input, textarea, select, label, form, [role], [tabindex], .row, .tg, .cal-titles, .col-edge, svg";

export function Desktop({ onSignOut }: { onSignOut(): void }) {
  const [location, navigate] = useLocation();
  const { board } = useView();
  const [sideOpen, setSideOpen] = useState(true);
  const { selected, close } = useSelection();
  // As on phones, a task not here (yet) shows nothing: one opened from outside may still be on its way.
  const open = selected !== null && board.task(selected) !== undefined;
  const three = useThreeColumns();
  const pane = useRef<HTMLElement>(null);
  const columns = useColumns({ sidebar: sideOpen, pane: open }, !three);
  useBack("panel", open ? close : null);
  const [blankCloses] = useBlankCloses();
  /** Over the middle column, the details have it covered until closed, as the phone's sheet. */
  const covering = open && !three;
  // In the column itself: not on what a dialog opened from it puts over the page.
  const blank = (e: MouseEvent<HTMLElement>) => open && blankCloses && e.currentTarget.contains(e.target as Node) && !(e.target as Element).closest(MEANT);
  // Esc closes what is open over the page, the latest first, as back does on Android: the details, the
  // graph's linking, which then leaves Esc alone. Not what a field, a dialog or a menu takes.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !(e.target as Element).closest("input, textarea") && back("panel")) e.preventDefault();
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  // The pane keeps showing the task it was closed on while it slides away, and lets go of it after.
  const [shown, setShown] = useState(open ? selected : null);
  if (open && selected !== shown) setShown(selected);
  const now = useNow();
  const batch = useBatch();
  const [query, setQuery] = useState("");
  // Searching leaves the page the tasks were being chosen on.
  const search = (q: string) => {
    setQuery(q);
    batch.end();
  };
  // Quick add (`/?add`) is on the page of what to do next and the calendar on a day (`/calendar?view=`)
  // on theirs, which a search covers; as is the page of tasks just added, opened.
  const [params] = useSearchParams();
  if ((params.has("add") || (location === "/calendar" && params.has("view"))) && query) setQuery("");
  const added = addedAt(location);
  const [was, setWas] = useState(location);
  if (location !== was) {
    setWas(location);
    if (added !== undefined) setQuery("");
  }
  // And what the app opens here from elsewhere, the panel or a reminder, each time.
  const opened = useHistoryState<{ opened?: number } | null>()?.opened;
  const [seen, setSeen] = useState(opened);
  if (opened !== seen) {
    setSeen(opened);
    if (opened) setQuery("");
  }
  // Gone back to, it isn't opened again.
  useEffect(() => {
    if (opened && history.state?.opened === opened) history.replaceState({ ...history.state, opened: undefined }, "");
  }, [opened]);
  // A search the address asks for (`searchUrl`), a plugin's `nt.ui.go`: its words in the sidebar's field, focused. After
  // `opened`, which such a link has too and which would clear them.
  const field = useRef<HTMLInputElement>(null);
  const searched = params.get("search");
  const [took, setTook] = useState<string | null>(null);
  if (searched !== took) {
    setTook(searched);
    if (searched !== null) setQuery(searched);
  }
  const tookSearch = useEffectEvent(() => {
    batch.end();
    field.current?.focus();
    navigate(location, { replace: true });
  });
  useEffect(() => {
    if (searched !== null) tookSearch();
  }, [searched]);
  // And a task to show, on its folder's: each time it is asked, a search made while it waits staying.
  const request = useRevealRequest();
  const [asked, setAsked] = useState(request);
  if (request !== asked) {
    setAsked(request);
    if (request) setQuery("");
  }
  const folder = location.match(/^\/folders\/([^/]+)$/)?.[1] ?? null;
  const listing = attachmentsAt(location);
  const attaching = useBuiltIn("attachments");
  const view = useShownView(folder);
  const settings = useSettingsAt(location);
  const calendar = useBuiltIn("calendar");
  const { home } = usePages(location);
  useKeepLast(location);
  const [doneView] = useDoneView();
  const pluginPage = usePluginPageAt(location);
  const [levels, setLevels] = useState<Levels | null>(null);
  const at =
    location === "/done"
      ? "done"
      : added !== undefined
        ? "added"
      : location === "/today"
        ? "today"
      : location === "/starred"
        ? "starred"
      : location === "/planned"
        ? "planned"
      : location === "/calendar" && calendar
        ? "calendar"
        : pluginPage !== undefined
          ? "plugin"
          : listing !== undefined
          ? (listing ?? "root")
          : location.startsWith("/folders")
          ? (folder ?? "root")
          : location.startsWith("/settings")
            ? "settings"
            : "today";

  let main: ReactNode;
  if (query.trim()) {
    main = (
      <Page title={batch.on ? batchTitle(batch.tasks.length) : tr("搜索")} actions={batch.on ? <BatchTools /> : undefined}>
        <SearchResults query={query} now={now} />
      </Page>
    );
  } else if (listing !== undefined) {
    // Gone meanwhile, out of the folder tree, or the plugin turned off here.
    main =
      listing && !board.inTree(listing) ? (
        <Redirect to="/folders" replace />
      ) : !attaching ? (
        <Redirect to={folderUrl(listing)} replace />
      ) : (
        <AttachmentsPage folder={listing} />
      );
  } else if (at === "today") {
    main = (
      <Page
        title={batch.on ? batchTitle(batch.tasks.length) : tr("今日待办")}
        crumbs={formatToday(now)}
        actions={
          batch.on ? (
            <BatchTools />
          ) : (
            <div className="head-actions">
              <BatchButton />
              <TodaySuggestButton now={now} />
            </div>
          )
        }
        add={!batch.on && <QuickAdd key="today" pinned folder={null} />}
      >
        <TodayBody now={now} />
      </Page>
    );
  } else if (at === "starred" || at === "planned") {
    main = (
      <Page
        title={batch.on ? batchTitle(batch.tasks.length) : at === "starred" ? tr("星标") : tr("计划内")}
        crumbs={formatToday(now)}
        actions={batch.on ? <BatchTools /> : undefined}
        add={!batch.on && <QuickAdd key={at} />}
      >
        {at === "starred" ? <StarredBody now={now} /> : <PlannedBody now={now} />}
      </Page>
    );
  } else if (at === "settings") {
    main =
      settings === undefined ? <Redirect to={settingsUrl()} replace /> : <SettingsMain at={settings} onSignOut={onSignOut} />;
  } else if (at === "done") {
    const any = board.snapshot.tasks.some((t) => t.done_at !== null && board.mine(t) && board.shows(t.folder_id, "tree"));
    const actions = batch.on ? (
      <BatchTools />
    ) : (
      <div className="head-actions">
        <DoneViewSeg />
        {any && doneView === "list" && <BatchButton />}
      </div>
    );
    main = (
      <Page title={batch.on ? batchTitle(batch.tasks.length) : tr("已完成")} actions={actions}>
        {doneView === "recap" ? <RecapBody now={now} /> : <DoneBody now={now} />}
      </Page>
    );
  } else if (added !== undefined) {
    main = (
      <Page key={location} title={tr("新添加的事项")}>
        <AddedBody change={added} now={now} />
      </Page>
    );
  } else if (at === "calendar") {
    main = <CalendarPage now={now} />;
  } else if (at === "plugin") {
    // Turned off here or removed meanwhile, say.
    const names = levelNames(pluginPage ? said(pluginPage.page.title) : "", levels);
    main = pluginPage ? (
      <Page
        title={names.at(-1)}
        crumbs={levels && <LevelCrumbs names={names} levels={levels} />}
        actions={
          <div className="head-actions">
            <PluginSettingsButton of={pluginPage} />
          </div>
        }
        scroll={false}
      >
        <PluginPageBody of={pluginPage} onLevels={setLevels} />
      </Page>
    ) : (
      <Redirect to={home} replace />
    );
  } else if (at !== "root" && !board.inTree(at)) {
    main = <Redirect to="/folders" replace />;
  } else {
    const f = at === "root" ? null : board.folder(at)!;
    const id = f?.id ?? null;
    const title = batch.on ? batchTitle(batch.tasks.length) : board.folderName(id);
    const actions = batch.on ? (
      <BatchTools />
    ) : (
      <div className="head-actions">
        <SharedWith folder={id} />
        <FolderViewSeg folder={id} />
        <FolderMenu folder={id} />
      </div>
    );
    const by = f && sharer(board, f.id);
    const viewing = !board.editable(id) && tr(" · 只读");
    const crumbs = by ? (
      tr("{{v1}} 共享{{v2}}", { v1: board.name(by), v2: viewing || "" })
    ) : (
      f && (
        <>
          <Crumbs board={board} folder={f.parent_id} go={(to) => navigate(folderUrl(to))} />
          {viewing}
        </>
      )
    );
    // Kept while choosing, so the rows below do not move when it is replaced by none (docs/ui/batch.md).
    const description = f && <FolderDescription key={`${f.id} description`} folder={f} />;
    main =
      view === "graph" ? (
        <Page title={title} crumbs={crumbs} actions={actions} description={description} scroll={false}>
          <FolderGraph folder={id} across now={now} />
        </Page>
      ) : typeof view !== "string" ? (
        <Page title={title} crumbs={crumbs} actions={actions} description={description} add={!batch.on && !viewing && <QuickAdd key={at} folder={id} />} scroll={false}>
          <PluginViewBody of={view} folder={f!.id} />
        </Page>
      ) : (
        <Page title={title} crumbs={crumbs} actions={actions} description={description} add={!batch.on && !viewing && <QuickAdd key={at} folder={id} />}>
          <FolderBody key={at} folder={id} now={now} />
        </Page>
      );
  }

  const label = tr("{{v1}}左侧栏", { v1: sideOpen ? tr("收起") : tr("展开") });
  return (
    <div
      className={`desk-cols${three ? "" : " over"}${sideOpen ? "" : " side-closed"}${open ? "" : " pane-closed"}${columns.dragging ? " resizing" : ""}`}
      style={{ "--sidebar": `${columns.shown.sidebar}px`, "--pane": `${columns.shown.pane}px` }}
      onTransitionEnd={(e) => (e.target === e.currentTarget || e.target === pane.current) && !open && setShown(null)}
    >
      <Sidebar at={query.trim() ? null : at === "plugin" ? location : at} query={query} setQuery={search} field={field} />
      <main
        className={`main${batch.on ? " choosing" : ""}`}
        inert={covering}
        onClick={(e) => blank(e) && close()}
        onContextMenu={(e) => blank(e) && !inSelection(e.target as Node) && close()}
      >
        {sideOpen && <div className="col-edge sidebar-edge" {...columns.edge("sidebar")} />}
        <div className="main-tools" data-tauri-drag-region="deep">
          <Tip label={label}>
            <button className="icon-btn" onClick={() => setSideOpen(!sideOpen)} aria-pressed={sideOpen}>
              <Icon of={PanelLeft} />
            </button>
          </Tip>
        </div>
        {/* Each place a page of its own, which fades in. */}
        <Fragment key={query.trim() ? "search" : `${at}${listing === undefined ? "" : " attachments"} ${settings?.section} ${settings?.channel} ${settings?.plugin?.id} ${view}`}>{main}</Fragment>
      </main>
      {!three && <div className={`pane-scrim${covering ? " on" : ""}`} onClick={close} />}
      {open && <div className="col-edge pane-edge" {...columns.edge("pane")} />}
      <aside ref={pane} className="detail-pane" inert={!open}>
        <div className="pane-inner">{shown && <Detail key={shown} id={shown} now={now} closing={!open} onClose={close} />}</div>
      </aside>
    </div>
  );
}

/** The attachments of a folder, or the root's, its path over the title (docs/ui/attachments.md#附件页). */
function AttachmentsPage({ folder }: { folder: FolderId | null }) {
  const { board } = useView();
  const [, navigate] = useLocation();
  const [kind, setKind] = useState<AttachmentKind>("all");
  return (
    <Page
      title={tr("附件")}
      crumbs={<Crumbs board={board} folder={folder} go={(to) => navigate(folderUrl(to))} />}
      actions={
        <div className="head-actions">
          <KindSeg kind={kind} onChange={setKind} />
        </div>
      }
    >
      <AttachmentsBody folder={folder} kind={kind} />
    </Page>
  );
}

function CalendarPage({ now }: { now: Date }) {
  const [view, setView] = useCalendarView();
  const pick = useCalendarPick(now, view);
  const [titled] = useMonthTitles();
  // Where the month and the buttons beside it go: the title row, the month the title, to leave the
  // calendar the height.
  const [head, setHead] = useState<HTMLDivElement | null>(null);
  return (
    <Page
      actions={
        <>
          <div ref={setHead} className="head-bar" />
          <div className="head-actions">
            <CalendarViewSeg />
          </div>
        </>
      }
      add={<QuickAdd key="calendar" on={pick.picked} at={pick.at} writing={pick.writing} hide={view === "year"} onDay={pick.pick} />}
      narrow={view !== "time" && !(view === "month" && titled) ? "calendar" : undefined}
    >
      <CalendarBody now={now} view={view} onView={setView} pick={pick} head={head} />
    </Page>
  );
}

/** A page of the settings, with the way back to the one above it. */
function SettingsMain({ at, onSignOut }: { at: SettingsAt; onSignOut(): void }) {
  const { title, up } = settingsHead(at);
  return (
    <Page
      title={title}
      crumbs={
        up && (
          <Link className="crumb-back" to={up[0]}>
            <Icon of={Back} size={16} />
            {up[1]}
          </Link>
        )
      }
      narrow="settings"
    >
      <SettingsPage at={at} onSignOut={onSignOut} />
    </Page>
  );
}

/** A page in the middle column; `narrow`, its title above the one column of the settings, or of the
 * calendar, a little wider. With no `title`, its `actions` hold one. */
function Page(p: {
  title?: string;
  /** Before the title: a folder's, when it has a colour or icon chosen. */
  icon?: ReactNode;
  crumbs?: ReactNode;
  actions?: ReactNode;
  /** Under the title: a folder's description. */
  description?: ReactNode;
  add?: ReactNode;
  scroll?: boolean;
  narrow?: "settings" | "calendar";
  children: ReactNode;
}) {
  const { title, icon, crumbs, actions, description, add, scroll = true, children } = p;
  const [location] = useLocation();
  const scroller = useRef<HTMLDivElement>(null);
  useKeptScroll(scroller, location);
  return (
    <>
      <header className={`main-head${p.narrow ? " narrow" : ""}${p.narrow === "calendar" ? " cal-narrow" : ""}`} data-tauri-drag-region="deep">
        {title !== undefined && (
          <div>
            <div className="crumbs">{crumbs}</div>
            <h1 className="main-title">
              {icon}
              {title}
            </h1>
          </div>
        )}
        {actions}
      </header>
      {description}
      {scroll ? <div ref={scroller} className="main-scroll">{children}</div> : children}
      {add}
    </>
  );
}

/** `at`, where the middle column is: a folder, a page of GetDone's own, or the address of a plugin's page. */
function Sidebar({ at, query, setQuery, field }: { at: string | null; query: string; setQuery(q: string): void; field: RefObject<HTMLInputElement | null> }) {
  const { board } = useView();
  const { user } = useSession();
  const { bar, more } = usePages("");
  const calendar = useBuiltIn("calendar");
  const [, navigate] = useLocation();
  const now = useNow();
  const today = useTodayTasks(now);
  const starred = useMemo(() => starredTasks(board), [board]);
  const planned = useMemo(() => plannedTasks(board), [board]);
  const newList = useNewFolder();
  const placeFolder = usePlaceFolder();
  const order = useListOrder();
  const smartKeys = order.smart(defaultSmart(calendar));
  const rootFolders = board.subfolders(null);
  const listKeys = order.lists(rootFolders.map((f) => f.id));
  const folderById = new Map(rootFolders.map((f) => [f.id, f]));
  const collapsed = useClosedFolders(board.me);
  // Folded all the way, whether or not the root is: folding them all leaves it open, showing the first level.
  const nested = board.folderTree().filter((f) => f !== null && board.subfolders(f).length > 0);
  const folded = nested.every((f) => collapsed.has(f));
  const go = (to: string) => {
    setQuery("");
    navigate(to);
  };
  const item = (on: boolean, to: string, icon: ReactNode, title: string, count?: number, cls = "") => (
    <button key={to} className={`sb-item${on ? " on" : ""}${cls ? ` ${cls}` : ""}`} onClick={() => go(to)}>
      <span className="tw" />
      {icon}
      <span>{title}</span>
      {count !== undefined && <span className="count">{count || ""}</span>}
    </button>
  );
  const scroll = useRef<HTMLDivElement>(null);
  const smartList = useRef<HTMLDivElement>(null);
  useRowDrag(smartList, ".sb-item", {
    places: (from) => smartKeys.map((_, at) => ({ at, rows: () => moved(smartKeys.length, from, at) })),
    drop: (from, to) => order.arrangeSmart(smartKeys, movedKeys(smartKeys, from, to)),
    canInto: () => false,
    into() {},
  });
  const listsList = useRef<HTMLDivElement>(null);
  useRowDrag(listsList, ".sb-root, .sb-tree", {
    places: (from) => listKeys.map((_, at) => ({ at, rows: () => moved(listKeys.length, from, at) })),
    drop: (from, to) => {
      const now = movedKeys(listKeys, from, to);
      order.arrangeLists(listKeys, now);
      const key = listKeys[from];
      const after = now[now.indexOf(key) + 1];
      placeFolder(key as FolderId, null, (after ?? null) as FolderId | null);
    },
    canInto: (from, into) => {
      const key = listKeys[from] as FolderId;
      return into !== null && into !== key && board.canMove(key, into as FolderId);
    },
    into: (from, into) => {
      const key = listKeys[from] as FolderId;
      placeFolder(key, into as FolderId, null);
    },
  });
  useTreeDrag(scroll, {
    canPlace: (folder, parent) => board.canMove(folder, parent),
    place: (folder, parent, before) => {
      placeFolder(folder, parent, before);
      order.folderPlaced(listKeys, folder, parent, before);
    },
    unfold: (id) => setFolderClosed(board.me, id, false),
  });
  // The root first, with the folders inside it; then each folder others share with the user, which
  // stays where it is, with who shares it.
  const tree = (id: FolderId | null, parent: FolderId | null, depth: number): ReactNode => {
    const kids = board.subfolders(id);
    const open = !collapsed.has(id);
    const count = board.within(id).filter((t) => t.done_at === null).length;
    const theirs = id && sharer(board, id);
    return (
      <div key={id ?? "root"} className="sb-tree">
        <FolderContextMenu folder={id}>
          <button
            className={`sb-item${at === (id ?? "root") ? " on" : ""}`}
            style={{ paddingLeft: 10 + depth * 12 }}
            data-into={id ?? ""}
            data-parent={parent ?? ""}
            data-depth={depth}
            data-top={depth === 0 ? "" : undefined}
            data-fixed={theirs || !board.editable(id) ? "" : undefined}
            data-closed={kids.length && !open ? "" : undefined}
            onClick={() => go(folderUrl(id))}
          >
            <span
              className={`tw${kids.length && open ? " open" : ""}`}
              onClick={(e) => {
                if (!kids.length) return;
                e.stopPropagation();
                setFolderClosed(board.me, id, open);
              }}
            >
              {kids.length > 0 && <Icon of={ChevronRight} size={14} width={2.2} />}
            </span>
            <span className="truncate">
              <FolderName board={board} id={id} />
            </span>
            <span className="count">{count || ""}</span>
          </button>
        </FolderContextMenu>
        {kids.length > 0 && <Fold open={open}>{kids.map((f) => tree(f.id, id, depth + 1))}</Fold>}
      </div>
    );
  };
  const smart = new Set(["today", "starred", "planned", "calendar", "folders", "settings", MORE]);
  const extras: Page[] = [];
  for (const e of [...bar, ...more]) {
    const k = pageKey(e);
    if (e !== MORE && !smart.has(k) && !extras.some((p) => pageKey(p) === k)) extras.push(e);
  }
  const sidebarEntries = useSidebarEntries(extras);
  // Below the line: 任务 (the default list) among the user's own lists, in the order this device keeps.
  return (
    <nav className="sidebar">
      <div className="sb-inner">
        <div className="sb-head" data-tauri-drag-region="deep">
          <button className="sb-me" onClick={() => go(settingsUrl())} aria-label={tr("资料与设置")}>
            <Avatar user={user} size={36} />
            <span className="sb-me-name">{shownName(user.display_name)}</span>
          </button>
          <Tip label={tr("搜索")}>
            <button className="icon-btn" onClick={() => field.current?.focus()} aria-label={tr("搜索")}>
              <Icon of={Search} />
            </button>
          </Tip>
        </div>
        <label className="search">
          <Icon of={Search} size={18} />
          <input ref={field} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("搜索")} autoComplete="off" />
        </label>
        <div className="sb-scroll" ref={scroll}>
          <div className="sb-smart reorderable" ref={smartList}>
            {smartKeys.map((k: SmartKey) => {
              switch (k) {
                case "today":
                  return item(at === "today", "/today", <Sun size={18} />, tr("今日待办"), today.length);
                case "starred":
                  return item(at === "starred", "/starred", <Star size={18} />, tr("星标"), starred.length);
                case "planned":
                  return item(at === "planned", "/planned", <CalendarClock size={18} />, tr("计划内"), planned.length);
                case "done":
                  return item(at === "done", "/done", <Icon of={Done} size={18} />, tr("已完成"));
                case "calendar":
                  return item(at === "calendar", "/calendar", <CalendarDays size={18} />, tr("日历视图"));
                case ROOT_KEY:
                  return (
                    <button key={k} className={`sb-item sb-root${at === "root" ? " on" : ""}`} onClick={() => go(folderUrl(null))}>
                      <span className="tw" />
                      <Icon of={HouseCheck} size={18} />
                      <span>{board.folderName(null)}</span>
                      <span className="count">{board.within(null).filter((t) => t.done_at === null && t.folder_id === null).length || ""}</span>
                    </button>
                  );
              }
            })}
          </div>
          <div className="sb-label">
            {tr("列表")}
            {nested.length > 0 && (
              <Tip label={folded ? tr("全部展开") : tr("全部收起")}>
                <button className="icon-btn sb-fold" onClick={() => setClosedFolders(board.me, folded ? [] : nested)}>
                  <Icon of={folded ? ChevronsUpDown : ChevronsDownUp} size={16} />
                </button>
              </Tip>
            )}
          </div>
          <div className="sb-lists reorderable" ref={listsList}>
            {listKeys.map((k) => {
              const f = folderById.get(k as FolderId);
              return f ? tree(f.id, null, 0) : null;
            })}
          </div>
          {board.sharedWithMe().length > 0 && (
            <div data-theirs>
              <div className="sb-label">{tr("共享给我")}</div>
              {board.sharedWithMe().map((f) => tree(f.id, null, 0))}
            </div>
          )}
          <button className="sb-item sb-new" onClick={() => void newList(null, tr("新建列表"))}>
            <span className="tw" />
            <Icon of={Plus} size={18} />
            <span>{tr("新建列表")}</span>
          </button>
          {extras.length > 0 && (
            <div className="sb-extra">
              {sidebarEntries.map((e) =>
                e.kind === "row" ? (
                  <button
                    key={e.row.key}
                    className={`sb-item${e.row.on ? " on" : ""}`}
                    style={e.row.depth ? { paddingLeft: 10 + e.row.depth * 12 } : undefined}
                    onClick={() => go(e.row.to)}
                  >
                    <span
                      className={`tw${e.row.fold?.open ? " open" : ""}`}
                      onClick={
                        e.row.fold &&
                        ((ev) => {
                          ev.stopPropagation();
                          e.row.fold!.turn();
                        })
                      }
                    >
                      {e.row.fold && <Icon of={ChevronRight} size={14} width={2.2} />}
                    </span>
                    {e.row.icon}
                    <span className="truncate">{e.row.title}</span>
                    {e.row.value !== undefined && <span className="count">{e.row.value}</span>}
                  </button>
                ) : (
                  <SidebarPanel key={e.panel.key} of={e.panel} />
                ),
              )}
            </div>
          )}
        </div>
        <div className="sb-foot">
          <Foot on={at === "settings"} go={go} />
        </div>
      </div>
    </nav>
  );
}

/** The sidebar's bottom rows: the settings, and the lock. */
function Foot({ on, go, children }: { on: boolean; go(to: string): void; children?: ReactNode }) {
  const lock = usePrivacyLock();
  return (
    <>
      <button className={`sb-item sb-settings${on ? " on" : ""}`} onClick={() => go(settingsUrl())}>
        <span className="tw" />
        <Icon of={Settings} size={18} />
        <span>{tr("设置")}</span>
      </button>
      {children}
      {lock && (
        <Tip label={tr("锁定")}>
          <button className="icon-btn" onClick={lockNow}>
            <Icon of={Lock} size={18} />
          </button>
        </Tip>
      )}
    </>
  );
}
