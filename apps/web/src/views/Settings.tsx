// The settings: a home page that lists the sections in groups, each a page of its own (docs/ui/settings.md).

import { ArrowLeftRight, BookOpen, ChevronRight, Cloud, Code, Download, GitMerge, HardDrive, Heart, History, Info, LayoutGrid, ListPlus, ListTree, Lock, type LucideIcon, MonitorSmartphone, Palette, Server, Sparkles, Upload, User } from "lucide-react";
import { Fragment, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import { useAccounts } from "../accounts";
import { useLocation, useSearchParams } from "wouter";
import type { ChannelKind } from "../api/types/ChannelKind";
import { app, desktopOs, phoneApp } from "../api/http";
import * as local from "../local";
import { useServerVersions } from "../server-update";
import { builtInHere } from "../builtins";
import { lockable, thisDevice } from "../devices";
import { usePrivacyLock } from "../lock";
import { useBuiltIn, usePrefs, useSession, useSetPrefs, useView } from "../session";
import { Bell, Icon, Paperclip, Puzzle, Search, Tag, Trash2, X } from "../ui/icons";
import { Switch } from "../ui/controls";
import { Fold, FoldTitle } from "../ui/fold";
import { useChainOn } from "../prefs";
import { newer, usePending } from "../updates";
import { About, OpenSource } from "./About";
import { Thanks } from "./Thanks";
import { AiPage, useAiSummary } from "./AiSettings";
import { NotificationSettings, SystemSettings } from "./Background";
import { DesktopSystem } from "./DesktopSystem";
import { ChannelPage, channelAt, channelTitle } from "./Channels";
import { CalendarLinks } from "./ical";
import { widgetsHere } from "../mobile";
import { LanCalendarLinks } from "./lan";
import { RemindSettings } from "./RemindSettings";
import { LockPage } from "./Lock";
import { LogPage } from "./Log";
import { TaskIndex } from "./TaskIndex";
import { AttachmentsPage, ServerPage } from "./ServerSettings";
import { WidgetSettings } from "./WidgetSettings";
import { type SettingsSection, pluginUrl, settingsUrl } from "./nav";
import { Account } from "./AccountSettings";
import { LocalPage, WebdavPage } from "./DataMode";
import { ClearData, ExportPage, ImportPage } from "./DataExchange";
import { ProfileCard } from "./ProfileCard";
import { AccountsSheet, accountLines, addAccount } from "./accounts";
import { Appearance } from "./AppearanceSettings";
import { Lists } from "./ListSettings";
import { TagSettings } from "./TagSettings";
import { Agent } from "./AgentSettings";
import { type PluginAt, PluginPage, PluginsPage, usePluginAt } from "./PluginSettings";
import { TrashEntry, TrashPage } from "./Trash";
import { type SettingsGroup, setGroupClosed, useClosedGroups } from "./closed-groups";
import { tr } from "../i18n";
import { GUIDE } from "../ui/help";
import { type SettingItem, searchSettings } from "./settings-search";

const TITLES: Record<SettingsSection, string> = {
  account: tr("账号"),
  import: tr("导入"),
  export: tr("导出"),
  local: tr("纯本地"),
  webdav: tr("WebDAV 同步"),
  server: tr("自建服务器"),
  log: tr("改动记录"),
  index: tr("任务索引"),
  appearance: tr("外观"),
  lists: tr("列表"),
  chain: tr("任务关系串联"),
  tags: tr("标签"),
  reminders: tr("提醒"),
  widget: tr("小组件"),
  plugins: tr("插件"),
  ai: tr("AI 整理"),
  attachments: tr("附件"),
  guide: tr("教程"),
  about: tr("关于"),
  "open-source": tr("开源地址"),
  thanks: tr("致谢"),
  lock: tr("隐私锁"),
  system: tr("系统"),
  trash: tr("回收站"),
};

const ICONS: Record<SettingsSection, LucideIcon> = {
  account: User,
  import: Download,
  export: Upload,
  local: HardDrive,
  webdav: Cloud,
  server: Server,
  log: History,
  index: ListTree,
  appearance: Palette,
  lists: ListPlus,
  chain: GitMerge,
  tags: Tag,
  reminders: Bell,
  widget: LayoutGrid,
  plugins: Puzzle,
  ai: Sparkles,
  attachments: Paperclip,
  guide: BookOpen,
  about: Info,
  "open-source": Code,
  thanks: Heart,
  lock: Lock,
  system: MonitorSmartphone,
  trash: Trash2,
};

export const settingsTitle = (section: SettingsSection) => TITLES[section];

/** A section listed on the home page: any but the account, which the card at the top opens. */
type Item = Exclude<SettingsSection, "account">;

/** A group of the home page: its title, which folds its sections away, and the sections in it. */
interface Group {
  key: SettingsGroup;
  title: string;
  items: Item[];
}

/** The groups on the home page, in order (docs/ui/settings.md). Agents reach no phone in local mode: its
 * server listens on the phone alone, which has no command line. */
function useGroups(): Group[] {
  const { user } = useSession();
  const { board } = useView();
  const { devices } = board.snapshot;
  const me = thisDevice(user.id);
  const inLocal = local.inLocalMode();
  // Under Wayland, Linux lets a window neither place itself nor stay on top (docs/desktop.md#linux).
  const widgets = widgetsHere || (app === "desktop" && desktopOs !== "Linux");
  // The privacy lock's settings while it is on here, and the user's web and desktop apps to lock
  // (docs/ui/lock.md).
  const locks = usePrivacyLock() !== null || devices?.some((d) => d.id !== me && lockable(d, user.local));
  // The agent's settings live on the AI page: the AI plugin's on devices that have it, and the agent's
  // wherever an agent can connect (a server, or the desktop app's own).
  const ai = builtInHere(board, "ai");
  const agent = !inLocal || app === "desktop";
  return [
    { key: "settings-data", title: tr("数据管理"), items: ["import", "export", "local", "webdav", "server"] },
    { key: "settings-history", title: tr("溯源"), items: ["log", "index"] },
    { key: "settings-style", title: tr("风格"), items: ["appearance", "lists"] },
    {
      key: "settings-features",
      title: tr("特色功能"),
      items: [
        "chain",
        "tags",
        "reminders",
        ...(widgets ? (["widget"] as const) : []),
        "plugins",
        ...(ai || agent ? (["ai"] as const) : []),
        "attachments",
        ...(locks ? (["lock"] as const) : []),
        "system",
      ],
    },
    { key: "settings-app", title: tr("应用信息"), items: ["guide", "about", "open-source", "thanks"] },
  ];
}

/** A page of the settings: the home page, with no section; a section; a way's page in “提醒”; or a plugin's
 * page in “插件”. */
export interface SettingsAt {
  section: SettingsSection | null;
  channel: ChannelKind | null;
  plugin: PluginAt | null;
}

/** The page at `location`; undefined for one not here, such as the invites for someone not an admin. A
 * way's page where the server sends nothing, an app's own, finds so itself. */
export function useSettingsAt(location: string): SettingsAt | undefined {
  // The tutorial opens the website's page, so it has no page of its own here.
  const sections: SettingsSection[] = [...useGroups().flatMap((g) => g.items), ...(local.inLocalMode() ? [] : (["account"] as const))].filter((s) => s !== "guide");
  const plugin = usePluginAt(location);
  const channel = channelAt(location);
  const pushed = useBuiltIn("push");
  if (channel) return pushed ? { section: "reminders", channel, plugin: null } : undefined;
  if (plugin) return { section: "plugins", channel: null, plugin };
  if (location === settingsUrl()) return { section: null, channel: null, plugin: null };
  // The recycle bin is not on the home page: it opens from the system page.
  if (location === settingsUrl("trash")) return { section: "trash", channel: null, plugin: null };
  // The agent's settings were a page of their own; links to it go to the AI page now.
  if (location === "/settings/agent") return { section: "ai", channel: null, plugin: null };
  const section = sections.find((s) => location === settingsUrl(s));
  return section && { section, channel: null, plugin: null };
}

/** The title of page `at`, and the address and title of the page above it, for going back to. */
export function settingsHead({ section, channel, plugin }: SettingsAt): { title: string; up: [string, string] | null } {
  if (channel) return { title: channelTitle(channel), up: [settingsUrl("reminders"), settingsTitle("reminders")] };
  if (plugin) return { title: plugin.title, up: "settingsOf" in plugin ? [pluginUrl(plugin.id), plugin.settingsOf] : [settingsUrl("plugins"), settingsTitle("plugins")] };
  if (section === "trash") return { title: settingsTitle(section), up: [settingsUrl("system"), settingsTitle("system")] };
  return section ? { title: settingsTitle(section), up: [settingsUrl(), tr("设置")] } : { title: tr("设置"), up: null };
}

function SettingsHome() {
  const [, navigate] = useLocation();
  const session = useSession();
  const { user } = session;
  const { board } = useView();
  const accounts = useAccounts();
  const [switching, setSwitching] = useState(false);
  const [query, setQuery] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const kept = accounts.find((a) => a.user.id === user.id);
  // In the app, as in the list of accounts to switch to.
  const card = kept ? accountLines(kept) : { name: user.display_name, sub: tr("用户名 {{username}}", { username: user.username }) };
  const ai = useAiSummary();
  const pending = usePending();
  const server = useServerVersions();
  const upgradable = user.is_admin && !local.inLocalMode() && server?.latest && newer(server.latest, server.server);
  const waiting = board.snapshot.plugins.filter((p) => p.package?.pending).length;
  const closed = useClosedGroups(board.me);
  const groups = useGroups();
  const typed = query.trim();
  // The settings on this device, where an account and the recycle bin, which has no entry of its own, can be found too.
  const available = new Set<SettingsSection>([
    ...groups.flatMap((g) => g.items),
    ...(local.inLocalMode() ? [] : (["account"] as const)),
    "trash",
  ]);
  const hits = typed ? searchSettings(typed, available, settingsTitle) : [];
  // Only what is worth seeing without opening it.
  const values: Partial<Record<SettingsSection, string>> = {
    plugins: waiting ? tr("{{count}} 个待确认更新", { count: waiting }) : undefined,
    ai,
    server: upgradable ? tr("可升级") : undefined,
    about: pending ? tr("有新版本") : undefined,
  };
  const openGuide = () => window.open(GUIDE, "_blank", "noopener");
  const open = (s: SettingsSection) => () => {
    if (s === "guide") return void openGuide();
    navigate(settingsUrl(s));
  };
  const openHit = (item: SettingItem) => {
    if (item.section === "guide") return void openGuide();
    const target = item.target === null ? null : tr(item.target ?? item.label);
    navigate(settingsUrl(item.section) + (target ? `?find=${encodeURIComponent(target)}` : ""));
  };
  // Below the avatar and nickname, above the groups; at the top while searching.
  const search = (
    <label className="search settings-search">
      <Icon of={Search} size={18} />
      <input
        ref={field}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder={tr("搜索设置项")}
        aria-label={tr("搜索设置项")}
        autoComplete="off"
        enterKeyHint="search"
      />
      {query !== "" && (
        <button
          type="button"
          className="search-clear"
          aria-label={tr("清除")}
          onClick={() => {
            setQuery("");
            field.current?.focus();
          }}
        >
          <Icon of={X} size={16} />
        </button>
      )}
    </label>
  );
  return (
    <>
      {typed ? (
        <>
          {search}
          {hits.length > 0 ? (
            <div className="group settings-search-results">
              {hits.map((item, n) => (
                <button key={`${item.section}-${item.label}-${n}`} className="row settings-hit" onClick={() => openHit(item)}>
                  <div className="row-inner">
                    <span className="token-ic">
                      <Icon of={ICONS[item.section]} size={18} />
                    </span>
                    <span className="folder-main">
                      <span>
                        <Marked text={tr(item.label)} query={typed} />
                      </span>
                    </span>
                    <span className="row-value settings-hit-where">{settingsTitle(item.section)}</span>
                    <span className="chev">
                      <Icon of={ChevronRight} size={18} />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          ) : (
            <p className="empty settings-search-empty">{tr("没有找到相关设置项，试试其他关键词。")}</p>
          )}
        </>
      ) : (
        <>
          <ProfileCard />
          {!local.inLocalMode() && (
            <div className="group">
              <Entry onClick={open("account")}>
                <span className="avatar" style={{ margin: 0 }}>
                  {[...card.name][0]}
                </span>
                <span className="folder-main">
                  <span>{card.name}</span>
                  <span className="folder-sub">{card.sub}</span>
                </span>
              </Entry>
              {accounts.length > 1 && (
                <Entry onClick={() => setSwitching(true)}>
                  <span className="token-ic">
                    <Icon of={ArrowLeftRight} size={18} />
                  </span>
                  <span className="row-name">{tr("切换账号")}</span>
                  <span className="row-value long">{tr("{{count}} 个", { count: accounts.length, context: "account" })}</span>
                </Entry>
              )}
            </div>
          )}
          {search}
          {groups.map(({ key, title, items }) => {
            const shown = !closed.has(key);
            return (
              <Fragment key={key}>
                <FoldTitle label={title} open={shown} onToggle={() => setGroupClosed(board.me, key, shown)} />
                <Fold open={shown}>
                  <div className="group">
                    {items.map((s) => {
                      const row = (
                        <>
                          <span className="token-ic">
                            <Icon of={ICONS[s]} size={18} />
                          </span>
                          <span className="row-name">{settingsTitle(s)}</span>
                          <span className="row-value long">{values[s]}</span>
                        </>
                      );
                      return s === "guide" ? (
                        <Entry key={s} href={GUIDE}>
                          {row}
                        </Entry>
                      ) : (
                        <Entry key={s} onClick={open(s)}>
                          {row}
                        </Entry>
                      );
                    })}
                  </div>
                </Fold>
              </Fragment>
            );
          })}
        </>
      )}
      {switching && <AccountsSheet session={session} onAdd={() => void addAccount(session)} onClose={() => setSwitching(false)} />}
    </>
  );
}

/** The words of `query` in `text`, marked. */
function Marked({ text, query }: { text: string; query: string }) {
  const words = query
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  if (!words.length) return <>{text}</>;
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi");
  return (
    <>
      {text.split(pattern).map((part, n) =>
        words.some((w) => part.toLocaleLowerCase() === w.toLocaleLowerCase()) ? <mark key={n}>{part}</mark> : <Fragment key={n}>{part}</Fragment>,
      )}
    </>
  );
}

/** The element of `root` that shows the setting `find` names: a row's name or a heading first, then any
 * row whose text has it. */
function locateSetting(root: HTMLElement, find: string): HTMLElement | null {
  const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase();
  const wanted = norm(find);
  if (!wanted) return null;
  const named = [...root.querySelectorAll<HTMLElement>(".group-title, .row-name, .folder-main > span:first-child, .row-inner > span:first-child")];
  const exact = named.find((el) => norm(el.textContent) === wanted);
  if (exact) return exact.closest<HTMLElement>(".row") ?? exact;
  const partial = named.find((el) => norm(el.textContent).includes(wanted));
  if (partial) return partial.closest<HTMLElement>(".row") ?? partial;
  const row = [...root.querySelectorAll<HTMLElement>(".row")].find((el) => norm(el.textContent).includes(wanted));
  if (row) return row;
  // Text that is not a row's name, such as that of a segmented control beside its own.
  const leaf = [...root.querySelectorAll<HTMLElement>("h2, h3, span, button, label")].find((el) => el.children.length === 0 && norm(el.textContent).includes(wanted));
  return leaf ? (leaf.closest<HTMLElement>(".row") ?? leaf) : null;
}

/** Scrolls the setting `find` names into view and marks it, once the page has rendered it; some rows come
 * after data arrives, so it looks again for a moment. */
function useFindSetting(root: RefObject<HTMLDivElement | null>, find: string | null, where: string) {
  useEffect(() => {
    if (!find) return;
    let stopped = false;
    let tries = 0;
    let timer: number | undefined;
    const attempt = () => {
      if (stopped) return;
      const target = root.current && locateSetting(root.current, find);
      if (target) {
        stopped = true;
        target.scrollIntoView({ block: "center" });
        target.classList.add("settings-found");
        window.setTimeout(() => target.classList.remove("settings-found"), 2400);
        return;
      }
      if (++tries < 40) timer = window.setTimeout(attempt, 75);
    };
    attempt();
    return () => {
      stopped = true;
      if (timer !== undefined) window.clearTimeout(timer);
    };
  }, [root, find, where]);
}

/** 任务关系串联: off by default; on, the details and the new task page show 前置 and 后续 and how to add them.
 * Kept in place until a chain ends, whether or not 任务关系串联 is on, as dependencies remain. */
function ChainPage() {
  const [on, setOn] = useChainOn();
  const prefs = usePrefs();
  const setPrefs = useSetPrefs();
  return (
    <div className="group settings">
      <Switch
        icon={
          <span className="token-ic">
            <Icon of={GitMerge} size={18} />
          </span>
        }
        label={tr("任务关系串联")}
        sub={tr("打开后，任务详情和新事项页显示前置、后续任务，可添加前置和后续")}
        on={on}
        onChange={setOn}
      />
      <Switch
        label={tr("一串结束前保留在原处")}
        sub={tr("任务关系串联的一串事项全部结束前，已完成的不收起，列表和“待办”里都是")}
        on={prefs.keep_chains === true}
        onChange={(keep_chains) => setPrefs({ keep_chains })}
      />
    </div>
  );
}

/** A row on the home page that leads to a section, or to a page outside the app when `href` is given. */
function Entry({ onClick, href, children }: { onClick?: () => void; href?: string; children: ReactNode }) {
  const inner = (
    <div className="row-inner">
      {children}
      <span className="chev">
        <Icon of={ChevronRight} size={18} />
      </span>
    </div>
  );
  return href ? (
    <a className="row" href={href} target="_blank" rel="noreferrer">
      {inner}
    </a>
  ) : (
    <button className="row" onClick={onClick}>
      {inner}
    </button>
  );
}

export function SettingsPage({ at: { section, channel, plugin }, onSignOut }: { at: SettingsAt; onSignOut(): void }) {
  const { board } = useView();
  const [, navigate] = useLocation();
  const [params] = useSearchParams();
  const root = useRef<HTMLDivElement>(null);
  // A setting picked in the home page's search: found and marked once its page has rendered.
  useFindSetting(root, params.get("find"), `${section ?? ""}|${channel ?? ""}|${plugin?.id ?? ""}`);
  let page: ReactNode;
  if (plugin) page = <PluginPage at={plugin} />;
  else if (channel) page = <ChannelPage kind={channel} />;
  else if (!section) page = <SettingsHome />;
  else {
    const pages: Record<SettingsSection, () => ReactNode> = {
      account: () => <Account onSignOut={onSignOut} />,
      import: () => <ImportPage />,
      export: () => <ExportPage />,
      local: () => <LocalPage />,
      webdav: () => <WebdavPage />,
      server: () => <ServerPage onSignOut={onSignOut} />,
      log: () => <LogPage />,
      index: () => <TaskIndex />,
      appearance: () => <Appearance />,
      lists: () => <Lists />,
      chain: () => <ChainPage />,
      tags: () => <TagSettings />,
      reminders: () => (
        <>
          <RemindSettings />
          {phoneApp && <NotificationSettings />}
        </>
      ),
      widget: () => <WidgetSettings />,
      system: () => (
        <>
          {builtInHere(board, "ical") && (local.inLocalMode() ? app === "desktop" && <LanCalendarLinks /> : <CalendarLinks />)}
          {app === "android" || app === "harmony" ? <SystemSettings /> : app === "desktop" && <DesktopSystem />}
          <TrashEntry onOpen={() => navigate(settingsUrl("trash"))} />
          <ClearData />
        </>
      ),
      trash: () => <TrashPage />,
      plugins: () => <PluginsPage />,
      ai: () => (
        <>
          {builtInHere(board, "ai") && <AiPage />}
          {(!local.inLocalMode() || app === "desktop") && <Agent />}
        </>
      ),
      attachments: () => <AttachmentsPage />,
      guide: () => null,
      about: () => <About />,
      "open-source": () => <OpenSource />,
      thanks: () => <Thanks />,
      lock: () => <LockPage />,
    };
    page = pages[section]();
  }
  return (
    <div className="settings-page" ref={root}>
      {page}
    </div>
  );
}
