// The phone layout: one page at a time, a task's details a page of their own pushed over the list.

import { type ReactNode, createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Redirect, useLocation, useSearchParams } from "wouter";
import type { FolderId } from "../api/types/FolderId";
import type { TaskId } from "../api/types/TaskId";
import { formatToday } from "../domain/dates";
import { useBuiltIn, useConnection, useView } from "../session";
import { useBack } from "../ui/back";
import { useKeyboardUp } from "../ui/keyboard";
import { RootContext, Tip } from "../ui/feedback";
import { useNow } from "../ui/hooks";
import { Back as BackIcon, Done, Icon, Search } from "../ui/icons";
import { HeaderArt } from "../ui/theme-art";
import { app } from "../api/http";
import { GetDone } from "../native";
import { BackgroundTip } from "./Background";
import { BatchBar, BatchButton, BatchHead, useBatch } from "./batch";
import { CalendarBody, useCalendarPick, useCalendarView, useMonthTitles } from "./calendar";
import { Detail } from "./Detail";
import { FolderMenu } from "./FolderMenu";
import { SharedWith, sharer } from "./share";
import { DoneViewSeg, RecapBody, useDoneView } from "./recap";
import { DoneBody, FolderBody, FolderGraph, FolderViewSeg, SearchResults, useShownView } from "./lists";
import { TodayBody, TodaySuggestButton } from "./today";
import { PlannedBody, StarredBody } from "./smart";
import { ListDrawer } from "./ListDrawer";
import { QuickAdd } from "./quick-add";
import { addedAt, attachmentsAt, folderUrl, settingsUrl, useRevealRequest, useSelection } from "./nav";
import { type SettingsAt, SettingsPage, settingsHead, useSettingsAt } from "./Settings";
import { ConnectionNote } from "./status";
import { SyncLine } from "./DriveSync";
import { tr } from "../i18n";
import { PluginPageBody, PluginSettingsButton, PluginViewBody, usePluginPageAt } from "./PluginPages";
import { keyAt } from "./page-order";
import { useKeepLast, usePages } from "./pages";
import { type Levels, levelNames } from "../plugins/host";
import { said } from "./plugin-switches";
import { FolderDescription } from "./folder-description";
import { type AttachmentKind, AttachmentsBody, KindSeg } from "./folder-attachments";
import { AddedBody } from "./added";

/** Opens the lists drawer from the top bar of every page. */
const ListsContext = createContext<() => void>(() => {});

export function Phone({ onSignOut }: { onSignOut(): void }) {
  const [location] = useLocation();
  const { board } = useView();
  const { selected, close } = useSelection();
  const batch = useBatch();
  const now = useNow();
  const keyboard = useKeyboardUp();
  const [, setSearching] = useState(false);
  const folder = location.match(/^\/folders\/([^/]+)$/)?.[1] ?? null;
  const listing = attachmentsAt(location);
  const attaching = useBuiltIn("attachments");
  const settings = useSettingsAt(location);
  const calendar = useBuiltIn("calendar");
  const pages = usePages(location);
  useKeepLast(location);
  const pluginPage = usePluginPageAt(location);
  const [levels, setLevels] = useState<Levels | null>(null);
  const [listsOpen, setListsOpen] = useState(false);
  const root = useContext(RootContext);
  // The list page last shown: what “＜” on a settings, search or plugin page goes back to.
  const [backTo, setBackTo] = useState("/today");
  if (!location.startsWith("/settings") && location !== "/search" && !location.startsWith("/plugins/") && location !== backTo) setBackTo(location);
  // No tab bar on a phone any more: what floats at the bottom sits just above the safe area.
  useLayoutEffect(() => {
    if (!root) return;
    root.style.setProperty("--tabbar-h", keyboard ? "var(--safe-bottom)" : "calc(var(--safe-bottom) + 8px)");
    return () => void root.style.removeProperty("--tabbar-h");
  }, [root, keyboard]);
  const names = levelNames(pluginPage ? said(pluginPage.page.title) : "", levels);
  const added = addedAt(location);
  // What the list page under a task's own page is called, for its back button.
  const listName =
    location === "/today" ? tr("今日待办")
    : location === "/starred" ? tr("星标")
    : location === "/planned" ? tr("计划内")
    : location === "/calendar" ? tr("日历视图")
    : location === "/done" ? tr("已完成")
    : location === "/search" ? tr("搜索")
    : location.startsWith("/settings") ? tr("设置")
    : added !== undefined ? tr("新添加的事项")
    : board.folderName(folder);
  const key = keyAt(location, { calendar });
  const tab = ["today", "starred", "planned", "calendar", "folders", "settings"].includes(key) ? key : "plugins";
  // Going deeper in a tab (into a folder, to what is done, to a section of the settings) slides the
  // new page in from the right; going back, the other way.
  const depth =
    location === "/done" || added !== undefined ? 1 : tab === "settings" ? (settings?.channel || settings?.plugin ? 2 : Number(!!settings?.section)) : listing !== undefined ? board.depth(listing && board.folder(listing) ? listing : null) + 1 : folder && board.folder(folder) ? board.depth(folder) : 0;
  const [page, setPage] = useState({ tab, depth, location, anim: "" });
  if (page.tab !== tab || page.depth !== depth || page.location !== location) {
    // Only going deeper or back within a tab: not to another page as deep, nor the same page with more or fewer
    // above it, as a folder moved meanwhile.
    const anim = tab !== page.tab || location === page.location || depth === page.depth ? "" : depth > page.depth ? " anim-push" : " anim-pop";
    setPage({ tab, depth, location, anim });
  }
  const anim = page.anim;

  let screen: ReactNode;
  if (location === "/search") screen = <SearchScreen key="search" anim={anim} now={now} backTo={backTo} />;
  else if (location === "/done") screen = <DoneScreen key="done" anim={anim} now={now} />;
  else if (added !== undefined) {
    screen = (
      <Screen key={location} title={tr("新添加的事项")} anim={anim} back={folderUrl(null)}>
        <div className="hero">
          <h1 className="large-title">{tr("新添加的事项")}</h1>
        </div>
        <SyncLine />
        <AddedBody change={added} now={now} />
      </Screen>
    );
  }
  else if (tab === "today") screen = <TodayScreen key="today" anim={anim} now={now} />;
  else if (tab === "starred") screen = <SmartScreen key="starred" title={tr("星标")} anim={anim} now={now} body={(n) => <StarredBody now={n} />} />;
  else if (tab === "planned") screen = <SmartScreen key="planned" title={tr("计划内")} anim={anim} now={now} body={(n) => <PlannedBody now={n} />} />;
  else if (tab === "calendar") screen = <CalendarScreen key="calendar" anim={anim} now={now} />;
  else if (tab === "plugins") {
    // Its plugin turned off here or removed meanwhile, say: home.
    screen = pluginPage ? (
      <Screen key={location} title={names.at(-1)!} anim={anim} fill back={levels ? () => levels.back() : backTo}>
        <div className="hero">
          <h1 className="large-title">{names.at(-1)}</h1>
          <span className="hero-actions">
            <PluginSettingsButton of={pluginPage} />
          </span>
        </div>
        <SyncLine />
        <PluginPageBody of={pluginPage} onLevels={setLevels} />
      </Screen>
    ) : (
      <Redirect to={pages.home} replace />
    );
  }
  else if (tab === "settings") {
    screen =
      settings === undefined ? (
        <Redirect to={settingsUrl()} replace />
      ) : (
        <SettingsScreen key={settings.channel ?? settings.plugin?.id ?? settings.section ?? "home"} at={settings} anim={anim} onSignOut={onSignOut} backTo={backTo} />
      );
  }
  // Gone meanwhile, out of the folder tree, or the plugin turned off here.
  else if (listing && !board.inTree(listing)) screen = <Redirect to="/folders" replace />;
  else if (listing !== undefined && !attaching) screen = <Redirect to={folderUrl(listing)} replace />;
  else if (listing !== undefined) screen = <AttachmentsScreen key={`attachments ${listing}`} anim={anim} folder={listing} />;
  else if (folder && !board.inTree(folder)) screen = <Redirect to="/folders" replace />;
  else screen = <FolderScreen key={folder ?? "root"} anim={anim} folder={folder} now={now} onSearching={setSearching} />;

  // A task opened is a page of its own, pushed over the list, with the back button to the list it came from.
  if (selected && board.task(selected)) screen = <TaskScreen key={selected} id={selected} now={now} source={listName} onClose={close} />;

  return (
    <ListsContext value={() => setListsOpen(true)}>
      {screen}
      {batch.on && <BatchBar />}
      <ListDrawer open={listsOpen} onClose={() => setListsOpen(false)} />
    </ListsContext>
  );
}

/** A task's page on a phone: a full screen of its own, its way back written with the list it came from. */
function TaskScreen({ id, now, source, onClose }: { id: TaskId; now: Date; source: string; onClose(): void }) {
  const { board } = useView();
  const title = board.task(id)?.title ?? "";
  return (
    <Screen title={title} anim=" anim-push" nav={<DetailBack label={source} onGo={onClose} />} detail>
      <Detail key={id} id={id} now={now} onClose={onClose} page />
    </Screen>
  );
}

/** The top-left “＜ 今日待办” of a task's page: back to the list it came from. */
function DetailBack({ label, onGo }: { label: string; onGo(): void }) {
  useBack("page", onGo);
  return (
    <button type="button" className="back-btn" onClick={onGo} aria-label={tr("返回")}>
      <Icon of={BackIcon} size={22} />
      <span>{label}</span>
    </button>
  );
}

/** A page with a large title that gives way to a small one in a frosted bar once scrolled past.
 * With `fill`, the page doesn't scroll and its last child takes the height left, as the graph does.
 * With `pinned`, the large title stays at the top, and the bar stays empty. With `choosing`, its
 * tasks are being chosen, and the bar is for that. A page with no way back has a lower bar; with `top` it
 * keeps it when one comes, as a plugin's levels on its page, which mustn't move the page down and back up. */
function Screen(p: {
  title: string;
  nav?: ReactNode;
  /** A list page: its top-left button opens the lists drawer (“＜ 列表”). */
  lists?: boolean;
  /** A task's page of its own: no quick add bar's room under it and a lower bar, with its way back to the list. */
  detail?: boolean;
  /** Where “＜” at the top-left goes back to: a parent address, or a callback. Only list pages show “＜ 列表”;
   * other pages show a plain back arrow. */
  back?: string | (() => void);
  top?: boolean;
  anim?: string;
  fill?: boolean;
  pinned?: boolean;
  choosing?: boolean;
  children: ReactNode;
  after?: ReactNode;
}) {
  const { title, nav, lists: isList = false, detail = false, back, top = false, anim = "", fill, pinned, choosing, children, after } = p;
  const lists = useContext(ListsContext);
  const [scrolled, setScrolled] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const art = useRef<HTMLImageElement | null>(null);
  // The large title is under the bar 36 down, past the theme's picture over it: one whose height changes as it
  // loads or the scheme turns moves it, scrolling or not.
  const measure = useCallback(() => setScrolled((scroller.current?.scrollTop ?? 0) > 36 + (art.current?.offsetHeight ?? 0)), []);
  const watchArt = useCallback(
    (img: HTMLImageElement | null) => {
      art.current = img;
      if (!img) return;
      const sized = new ResizeObserver(measure);
      sized.observe(img);
      return () => {
        sized.disconnect();
        art.current = null;
        measure();
      };
    },
    [measure],
  );
  return (
    <section className={`screen${top ? " top" : ""}${scrolled && !pinned ? " scrolled" : ""}${pinned ? " pinned" : ""}${choosing ? " choosing" : ""}${detail ? " detail-page" : ""}${anim}`}>
      <header className="nav" data-tauri-drag-region="deep">
        {choosing ? (
          <BatchHead />
        ) : (
          <>
            {nav ?? (isList ? <ListsButton onClick={lists} /> : back !== undefined ? <BackButton to={back} /> : <span />)}
            <span className="nav-title">{title}</span>
            <span />
          </>
        )}
      </header>
      <div ref={scroller} className={`scroll${fill ? " fill" : ""}`} onScroll={measure}>
        {!fill && !pinned && <HeaderArt ref={watchArt} />}
        {children}
      </div>
      {after}
    </section>
  );
}

/** Android's back goes up to `to`, with no button of its own. */
function Back({ to }: { to: string }) {
  const [, navigate] = useLocation();
  useBack("page", useCallback(() => navigate(to), [navigate, to]));
  return null;
}

/** The top-left “＜” of a page that is not a list: it goes back one level, to `to` or as `to` does. */
function BackButton({ to }: { to: string | (() => void) }) {
  const [, navigate] = useLocation();
  const go = useCallback(() => (typeof to === "function" ? to() : navigate(to)), [navigate, to]);
  useBack("page", go);
  return (
    <button type="button" className="back-btn nav-back" onClick={go} aria-label={tr("返回")}>
      <Icon of={BackIcon} size={22} />
    </button>
  );
}

function ListsButton({ onClick }: { onClick(): void }) {
  return (
    <button className="back-btn lists-btn" onClick={onClick} aria-label={tr("列表")}>
      <Icon of={BackIcon} size={22} />
      <span>{tr("列表")}</span>
    </button>
  );
}

function TodayScreen({ anim, now }: { anim: string; now: Date }) {
  const batch = useBatch();
  return (
    <Screen title={tr("今日待办")} anim={anim} lists choosing={batch.on} after={!batch.on && <QuickAdd key="today" floats pinned folder={null} />}>
      <div className="hero today-hero">
        <h1 className="large-title">{tr("今日待办")}</h1>
        {!batch.on && (
          <span className="hero-actions">
            <BatchButton />
            <TodaySuggestButton now={now} />
          </span>
        )}
      </div>
      <SyncLine />
      <p className="subtitle">{tr("{{v1}}，专注今天要做的事", { v1: formatToday(now) })}</p>
      <TodayBody now={now} />
    </Screen>
  );
}

/** 星标 or 计划内 on a phone: a smart list, opened from the lists drawer. */
function SmartScreen({ title, anim, now, body }: { title: string; anim: string; now: Date; body(now: Date): ReactNode }) {
  const batch = useBatch();
  return (
    <Screen title={title} anim={anim} lists choosing={batch.on} after={!batch.on && <QuickAdd floats />}>
      <div className="hero">
        <h1 className="large-title">{title}</h1>
      </div>
      <SyncLine />
      <p className="subtitle">{formatToday(now)}</p>
      {body(now)}
    </Screen>
  );
}

/** Search across all tasks, opened from the lists drawer. */
function SearchScreen({ anim, now, backTo }: { anim: string; now: Date; backTo: string }) {
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const batch = useBatch();
  useEffect(() => {
    field.current?.focus();
  }, []);
  return (
    <Screen title={tr("搜索")} anim={anim} back={backTo} choosing={batch.on}>
      <div className="hero">
        <h1 className="large-title">{tr("搜索")}</h1>
      </div>
      <SyncLine />
      {!batch.on && (
        <div className="search-row search-page-row">
          <label className="search">
            <Icon of={Search} size={18} />
            <input ref={field} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("搜索全部事项")} autoComplete="off" />
          </label>
          {query !== "" && (
            <button
              className="text-btn"
              onClick={() => {
                setQuery("");
                field.current?.focus();
              }}
            >
              {tr("取消")}
            </button>
          )}
        </div>
      )}
      {query.trim() ? <SearchResults query={query} now={now} /> : <p className="empty">{tr("输入关键词搜索所有任务，可用 #标签 筛选。")}</p>}
    </Screen>
  );
}

function CalendarScreen({ anim, now }: { anim: string; now: Date }) {
  const [view, setView] = useCalendarView();
  const [titled] = useMonthTitles();
  const pick = useCalendarPick(now, view);
  return (
    <Screen title={tr("日历视图")} anim={anim} lists pinned={view === "time" || (view === "month" && titled)} after={<QuickAdd key="calendar" on={pick.picked} at={pick.at} writing={pick.writing} hide={view === "year"} floats onDay={pick.pick} />}>
      <SyncLine />
      <CalendarBody now={now} view={view} onView={setView} pick={pick} hero />
    </Screen>
  );
}

/** A page of the settings. */
function SettingsScreen({ at, anim, onSignOut, backTo }: { at: SettingsAt; anim: string; onSignOut(): void; backTo: string }) {
  const { title, up } = settingsHead(at);
  return (
    <Screen title={title} anim={anim} back={up ? up[0] : backTo}>
      <div className="hero">
        <h1 className="large-title">{title}</h1>
      </div>
      <SettingsPage at={at} onSignOut={onSignOut} />
    </Screen>
  );
}

function DoneScreen({ anim, now }: { anim: string; now: Date }) {
  const { board } = useView();
  const batch = useBatch();
  const [view] = useDoneView();
  const recapping = useBuiltIn("recap");
  const any = board.snapshot.tasks.some((t) => t.done_at !== null && board.mine(t) && board.shows(t.folder_id, "tree"));
  return (
    <Screen title={tr("已完成")} anim={anim} lists choosing={batch.on}>
      <Back to={folderUrl(null)} />
      <div className="hero">
        <h1 className="large-title">{tr("已完成")}</h1>
        {any && !batch.on && view === "list" && <BatchButton />}
      </div>
      <SyncLine />
      {!batch.on && recapping && (
        <div className="view-seg">
          <DoneViewSeg />
        </div>
      )}
      {view === "recap" ? <RecapBody now={now} /> : <DoneBody now={now} />}
    </Screen>
  );
}

/** The attachments of a folder, or the root's (docs/ui/attachments.md#附件页). */
function AttachmentsScreen({ folder, anim }: { folder: FolderId | null; anim: string }) {
  const [kind, setKind] = useState<AttachmentKind>("all");
  const title = tr("附件");
  return (
    <Screen title={title} anim={anim} back={folderUrl(folder)}>
      <div className="hero">
        <h1 className="large-title">{title}</h1>
      </div>
      <SyncLine />
      <div className="view-seg">
        <KindSeg kind={kind} onChange={setKind} />
      </div>
      <AttachmentsBody folder={folder} kind={kind} />
    </Screen>
  );
}

/** A folder, or the root (`null`). The list and the graph share the page, so switching between them
 * changes only what is under the switch. The root is where the folders are reached from, so it is
 * always a list, with the search over all tasks. */
function FolderScreen({ folder, anim, now, onSearching }: { folder: FolderId | null; anim: string; now: Date; onSearching(on: boolean): void }) {
  const { board } = useView();
  const view = useShownView(folder);
  const [levels, setLevels] = useState<Levels | null>(null);
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);
  // Quick add asked for at the root (`?add`, a plugin's `nt.ui.quickAdd`) ends a search there, which hides it.
  const [params] = useSearchParams();
  if (folder === null && params.has("add") && (query || focused)) {
    setQuery("");
    setFocused(false);
  }
  const searching = folder === null && (focused || query !== "");
  useEffect(() => {
    onSearching(searching);
    return () => onSearching(false);
  }, [searching, onSearching]);
  // From a plugin's `nt.ui.go` with the words to search: on Android with the
  // keyboard up, which focusing alone does not bring.
  const field = useRef<HTMLInputElement>(null);
  const [location, navigate] = useLocation();
  const toSearch = params.get("search");
  const [took, setTook] = useState<string | null>(null);
  if (toSearch !== took) {
    setTook(toSearch);
    if (toSearch) setQuery(toSearch);
  }
  useEffect(() => {
    if (toSearch === null) return;
    field.current?.focus();
    if (app === "android") void GetDone.showKeyboard();
    navigate(location, { replace: true });
  }, [toSearch, location, navigate]);
  // A task to show is on the root's list, which the search covers: ended each time it is asked, a
  // search made while it waits staying.
  const request = useRevealRequest();
  const [asked, setAsked] = useState(request);
  if (request !== asked) {
    setAsked(request);
    if (request) setQuery("");
  }
  const f = folder ? board.folder(folder)! : null;
  const title = board.folderName(folder);
  // Android's back goes up: a level of the view, or the folder above this one.
  useBack("page", folder ? (levels ? () => levels.back() : () => navigate(folderUrl(f?.parent_id ?? null))) : null);
  const batch = useBatch();
  const graph = f !== null && view === "graph";
  const plugin = typeof view === "string" ? null : view;
  // Only to view: said over its subfolders' titles too (docs/ui/sharing.md).
  const viewing = !board.editable(folder);
  const by = f && (sharer(board, f.id) ?? (viewing ? board.ownerOf(f.id) : null));
  // The root's page, the default list, has the done button and the sync line.
  const stands = folder === null;
  const connection = useConnection();
  return (
    <Screen title={title} anim={anim} lists fill={graph || !!plugin} choosing={batch.on} after={!graph && !batch.on && !viewing && !searching && <QuickAdd folder={folder} floats />}>
      {by && (
        <p className="over-title">
          {tr("{{v1}} 共享", { v1: board.name(by) })}{viewing && tr(" · 只读")}
        </p>
      )}
      <div className="hero">
        <h1 className="large-title">{title}</h1>
        {!batch.on && (
          <span className="hero-actions">
            <SharedWith folder={folder} />
            {stands && (
              <Tip label={tr("已完成")}>
                <button className="icon-btn" onClick={() => navigate("/done")}>
                  <Icon of={Done} />
                </button>
              </Tip>
            )}
            <FolderMenu folder={folder} />
          </span>
        )}
      </div>
      <SyncLine />
      {stands && (
        <>
          <ConnectionNote connection={connection} />
          {app === "android" && <BackgroundTip />}
        </>
      )}
      {f && !batch.on && <FolderDescription key={f.id} folder={f} />}
      {batch.on ? null : f ? (
        <div className="view-seg">
          <FolderViewSeg folder={folder} />
        </div>
      ) : (
        <div className="search-row">
          <label className="search">
            <Icon of={Search} size={18} />
            <input
              ref={field}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={tr("搜索全部事项")}
              autoComplete="off"
            />
          </label>
          {searching && (
            <button
              className="text-btn"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                setQuery("");
                field.current?.blur();
              }}
            >
              {tr("取消")}
            </button>
          )}
        </div>
      )}
      {graph ? (
        <FolderGraph folder={f.id} across={false} now={now} />
      ) : plugin && f ? (
        <PluginViewBody of={plugin} folder={f.id} onLevels={setLevels} />
      ) : query.trim() && !batch.on ? (
        <SearchResults query={query} now={now} />
      ) : (
        <FolderBody folder={folder} now={now} />
      )}
    </Screen>
  );
}
