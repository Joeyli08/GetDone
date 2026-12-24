// The plugins installed on the account (docs/ui/settings.md#插件): listed below the built-in ones, added from
// the community list, GitHub or a package, each with a page of what it is, what it may do and where it is on.

import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ExternalLink, type LucideIcon, Star } from "lucide-react";
import { type ReactNode, Suspense, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import { useLocation, useSearchParams } from "wouter";
import { v7 as uuidv7 } from "uuid";
import { api, desktopOs, fileRequest, serverUrl, webLocal } from "../api/http";
import type { CheckedPackage } from "../api/types/CheckedPackage";
import type { Enabled } from "../api/types/Enabled";
import type { FileId } from "../api/types/FileId";
import type { FolderId } from "../api/types/FolderId";
import type { Localized } from "../api/types/Localized";
import type { Manifest } from "../api/types/Manifest";
import type { PanelAt } from "../api/types/PanelAt";
import type { Package } from "../api/types/Package";
import type { PluginId } from "../api/types/PluginId";
import type { PluginCheckFailure } from "../api/types/PluginCheckFailure";
import type { PluginRepository } from "../api/types/PluginRepository";
import type { Previous } from "../api/types/Previous";
import { thisDevice, thisKind } from "../devices";
import { Rejected } from "../domain/apply";
import { dateOf, formatEnded } from "../domain/dates";
import { defaultOn } from "../domain/plugins";
import { useErrors } from "../plugins/errors";
import { usePackageImage, usePackageText } from "../plugins/host";
import { introductionOf } from "../plugins/readme";
import { useRunning } from "../plugins/here";
import { supports } from "../plugins/on-device";
import { useSession, useView } from "../session";
import { Fold, FoldTitle } from "../ui/fold";
import { useReveal } from "../ui/reveal";
import { setGroupClosed, useClosedGroups } from "./closed-groups";
import * as local from "../local";
import { Action, Info, Select, Switch } from "../ui/controls";
import { useUpdateGetDone } from "./About";
import { PluginAiUsage } from "./AiUsage";
import { PanelSwitches } from "./PluginPanels";
import { Modal, Tip, forUser, useFeedback } from "../ui/feedback";
import { useMedia } from "../ui/hooks";
import { Icon, X } from "../ui/icons";
import { Description } from "../ui/lazy-markdown";
import type { Base } from "../ui/Markdown";
import { language, tr } from "../i18n";
import { sizeLabel } from "./attachments";
import { PictureViewer } from "./picture-viewer";
import { pluginSettingsUrl, pluginUrl, settingsUrl } from "./nav";
import { FolderPicker } from "./pickers";
import { PluginIcon } from "./PluginPages";
import { EnableGroup, PluginRow, added, allows, caution, installedName, said } from "./plugin-switches";

const kinds = (m: Manifest) => m.screens.map((k) => (k === "phone" ? tr("手机") : tr("电脑"))).join(tr("、"));

export function InstalledGroup() {
  const { board } = useView();
  const installed = board.snapshot.plugins.flatMap((p) => (p.package ? [{ id: p.id, k: p.package }] : []));
  const shown = !useClosedGroups(board.me).has("plugins-installed");
  if (!installed.length) return null;
  const about = (k: Package) => {
    if (k.blocked) return tr("已停用：在停用名单上");
    if (!supports(k.manifest.api)) return tr("须更新 GetDone 后使用");
    if (k.pending) return tr("有新版本 {{version}}，须确认后更新", { version: k.pending.manifest.version });
    return said(k.manifest.description);
  };
  return (
    <>
      <FoldTitle
        label={tr("已安装")}
        open={shown}
        count={tr("{{count}} 个", { count: installed.length, context: "plugins" })}
        onToggle={() => setGroupClosed(board.me, "plugins-installed", shown)}
      />
      <Fold open={shown}>
        <div className="group settings">
          {installed.map(({ id, k }) => (
            <PluginRow key={id} id={id} name={installedName(k.manifest)} about={about(k)} icon={<PluginIcon k={k} path={k.manifest.icon} size={24} />} blocked={!!k.blocked} />
          ))}
        </div>
      </Fold>
    </>
  );
}

/** Whether plugins can come from GitHub here: not in the browser's local mode, whose server can't download
 * them (docs/design/plugins/install.md). */
const fromGitHub = () => !(webLocal && local.inLocalMode());

export function AddPluginPage() {
  const install = useInstall();
  const { prompt } = useFeedback();
  const [location, navigate] = useLocation();
  const [params] = useSearchParams();
  const github = fromGitHub();
  // Opened by a link to install it (`/plugins/add?repo=`): once, as it asks.
  const linked = params.get("repo");
  const follow = useEffectEvent((repo: string) => {
    navigate(location, { replace: true });
    if (github) install.fromRepo(repo, "github");
  });
  // Each link once, though an effect may run twice (React's StrictMode).
  const followed = useRef<string | null>(null);
  useEffect(() => {
    if (linked === followed.current) return;
    followed.current = linked;
    if (linked !== null) follow(linked);
  }, [linked]);
  const ask = async () => {
    const repo = await prompt({
      title: tr("从 GitHub 安装"),
      label: tr("仓库地址"),
      placeholder: tr("https://github.com/所有者/仓库名"),
      ok: tr("安装"),
      check: (s) => (s.trim() ? { ok: true, value: s.trim() } : { ok: false, error: tr("请输入仓库地址") }),
    });
    if (repo !== null) install.fromRepo(repo, "github");
  };
  const checking = (key: string) => (install.busy === key ? tr("正在检查") : undefined);
  return (
    <>
      <div className="group settings">
        {github && <Action label={tr("从 GitHub 安装")} value={checking("github")} onClick={() => void ask()} />}
        <Action label={tr("从文件安装")} value={checking("file")} onClick={() => install.pick()} />
      </div>
      <p className="group-note">
        {tr("插件未经审核，请仅安装可信作者的插件。")}
        {!github && (
          <>
            <br />
            {tr("网页的本机模式仅可从文件安装插件。")}
          </>
        )}
      </p>
      {install.element}
    </>
  );
}

/** A line of small print: its parts, those there are, ` · ` between them. */
const dotted = (parts: ReactNode[]) => parts.filter((p) => p != null && p !== false).flatMap((p, i) => (i ? [" · ", p] : [p]));

/** A count by its icon, `⤓ 1,234`: in short, `1.2万`, once large. */
function Count({ of, n, said }: { of: LucideIcon; n: number; said: string }) {
  return (
    <span className="count" role="img" aria-label={said}>
      <Icon of={of} size={12} />
      {new Intl.NumberFormat(language, { notation: "compact" }).format(n)}
    </span>
  );
}

const starsOf = (n: number) => <Count key="stars" of={Star} n={n} said={tr("{{count}} 个星标", { count: n })} />;

export function InstalledPage({ id }: { id: PluginId }) {
  const [, navigate] = useLocation();
  const { board, all } = useView();
  const { store } = useSession();
  const { confirm, choose, snack } = useFeedback();
  const update = useInstall(id);
  const updateGetDone = useUpdateGetDone();
  const running = useRunning().find((p) => p.id === id);
  const errors = useErrors(id);
  const repository = useRepository(id);
  const failure = useCheckFailure(id);
  const [notes, setNotes] = useState(false);
  const installed = board.snapshot.plugins.find((p) => p.id === id);
  const k = installed?.package;
  if (!k) return null;
  const m = k.manifest;
  const github = !id.startsWith("file/");
  const repo = github ? `https://github.com/${id}` : undefined;
  const homepage = m.homepage ?? repository?.homepage;
  const license = m.license ?? repository?.license;
  const now = new Date();
  const remove = async () => {
    const name = installedName(m);
    let keep = false;
    if (all.plugin_data.some((d) => d.plugin === id) || all.folders.some((f) => f.plugin?.id === id && f.plugin.access === "hidden")) {
      const body = tr("各设备上的“{{name}}”随之停用和删除。如保留数据，重新安装后可继续使用。", { name });
      const chosen = await choose({ title: tr("删除插件？"), body, options: [tr("连同数据一并删除"), tr("删除，保留数据")] });
      if (chosen === null) return;
      keep = chosen === 1;
    } else if (!(await confirm({ title: tr("删除插件？"), body: tr("各设备上的“{{name}}”随之停用和删除。", { name }), ok: tr("删除"), danger: true }))) {
      return;
    }
    store.commit([{ op: "plugin.remove", plugin: id, ...(keep && { keep_data: true }) }]);
    navigate(settingsUrl("plugins"), { replace: true });
  };
  const rollback = async (previous: Previous) => {
    const name = installedName(m);
    const body = tr("“{{name}}”的数据将恢复到更新前，使用新版本后记录的数据将丢失。", { name }) + (github ? tr("之后不再自动更新到 {{version}}。", { version: m.version }) : "");
    if (!(await confirm({ title: tr("退回到 {{version}}？", { version: previous.manifest.version }), body, ok: tr("退回"), danger: true }))) return;
    try {
      store.commit([{ op: "plugin.rollback", plugin: id, generation: uuidv7() }]);
    } catch (e) {
      if (!(e instanceof Rejected)) throw e;
      return snack(e.message);
    }
    snack(tr("“{{name}}”已退回到 {{version}}", { name, version: previous.manifest.version }));
  };
  return (
    <>
      <p className="group-note">
        {said(m.description)}
        <br />
        {dotted([m.author.name, m.version, !github && tr("本地"), repository && starsOf(repository.stars)])}
      </p>
      {!supports(m.api) && (
        <div className="group settings">
          <Action label={tr("更新 GetDone")} sub={tr("这台设备上的 GetDone 较旧，更新后才能使用这个插件")} onClick={updateGetDone} />
        </div>
      )}
      <EnableGroup id={id} />
      {k.blocked && (
        <p className="group-note error-text">
          {tr("已停用：{{why}}", { why: said(k.blocked) })}
          <br />
          {tr("作者发布新版本后，可更新后再启用。")}
        </p>
      )}
      {k.pending && (
        <div className="group settings">
          <Action
            label={tr("更新到 {{version}}", { version: k.pending.manifest.version })}
            sub={installed.auto_update === false ? tr("已关闭自动更新，确认后才会更新") : tr("有新版本，确认后才会更新")}
            onClick={() => update.offer({ plugin: id, ...k.pending! })}
          />
        </div>
      )}
      {running && <PanelSwitches plugin={running} />}
      {m.settings && running && (
        <div className="group settings">
          <Action label={tr("设置")} onClick={() => navigate(pluginSettingsUrl(id))} />
        </div>
      )}
      {!m.screens.includes(thisKind) && <p className="group-note">{thisKind === "phone" ? tr("作者未适配手机，在这台设备上可能无法正常使用") : tr("作者未适配电脑，在这台设备上可能无法正常使用")}</p>}
      <Introduction file={k.file} m={m} repo={repo} />
      <Listed title={tr("权限")} items={allows(m)} />
      {m.network_reason && <p className="group-note">{said(m.network_reason)}</p>}
      {m.permissions?.includes("ai") && <PluginAiUsage plugin={id} />}
      <ScopeGroup m={m} folders={installed.scope ?? null} onChange={(folders) => store.commit([{ op: "plugin.scope", plugin: id, folders }])} />
      <h2 className="group-title">{tr("关于")}</h2>
      <div className="group">
        <Info label={tr("适配")} value={kinds(m)} />
        {github ? (
          <Link href={`https://github.com/${id}`} label={tr("来源")} value={tr("GitHub · {{repo}}", { repo: repository?.name ?? id })} />
        ) : (
          <Info label={tr("来源")} value={tr("本地文件")} />
        )}
        {k.release?.published_at !== undefined && <Info label={tr("发布日期")} value={dateOf(new Date(k.release.published_at), now)} />}
        <Info label={tr("安装时间")} value={dateOf(new Date(k.installed_at), now)} />
        {k.updated_at !== k.installed_at && <Info label={tr("更新时间")} value={dateOf(new Date(k.updated_at), now)} />}
        <Info label={tr("大小")} value={sizeLabel(k.size)} />
        {license && <Info label={tr("许可证")} value={license} />}
      </div>
      <div className="group settings">
        {k.release?.notes && <Action label={tr("更新说明")} onClick={() => setNotes(true)} />}
        {homepage && <Link href={homepage} label={tr("主页")} />}
        {github && <Link href={`https://github.com/${id}/issues`} label={tr("反馈问题")} />}
        {github ? (
          <>
            <Action
              label={tr("检查更新")}
              sub={failure ? tr("{{day}}自动检查失败：{{reason}}", { day: dateOf(new Date(failure.at), now), reason: failure.reason }) : undefined}
              value={update.busy ? tr("正在检查") : undefined}
              onClick={() => update.fromRepo(id, "github")}
            />
            <Switch label={tr("自动更新")} on={installed.auto_update !== false} onChange={(on) => store.commit([{ op: "plugin.auto_update", plugin: id, on }])} />
          </>
        ) : (
          <Action label={tr("从文件更新")} value={update.busy ? tr("正在检查") : undefined} onClick={() => update.pick()} />
        )}
        {k.previous && <Action label={tr("退回 {{version}}", { version: k.previous.manifest.version })} onClick={() => void rollback(k.previous!)} />}
        <button className="row danger" onClick={() => void remove()}>
          <div className="row-inner">{tr("删除插件")}</div>
        </button>
      </div>
      {errors.length > 0 && (
        <>
          <h2 className="group-title">{tr("出错记录")}</h2>
          <div className="group">
            {errors.map((e, n) => (
              <div key={n} className="row">
                <div className="row-inner">
                  <span className="folder-main">
                    <span>{e.message}</span>
                    <span className="folder-sub">{formatEnded(e.at, now)}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
          <p className="group-note">{tr("插件在后台的出错记录仅保存在这台设备上")}</p>
        </>
      )}
      {update.element}
      {notes && k.release && (
        <Modal title={tr("更新说明")} onClose={() => setNotes(false)}>
          <Notes source={k.release.notes} base={repo ? within(repo, "") : undefined} />
        </Modal>
      )}
    </>
  );
}

/** Which tasks plugin `m` may read and change when it asks to: all, with no `folders`, or those in them, picked one by
 * one; folders deleted since left out. */
function ScopeGroup({ m, folders, onChange }: { m: Manifest; folders: FolderId[] | null; onChange(folders: FolderId[] | null): void }) {
  const { board } = useView();
  const [picking, setPicking] = useState(false);
  const [group, reveal] = useReveal<HTMLDivElement>();
  // One that read before, now only backing up, keeps the range it had, which stops its backups: it can be lifted here.
  if (!m.permissions?.some((p) => p === "read" || p === "write") && folders === null) return null;
  return (
    <>
      <div ref={group} className="group settings">
        <Select<"all" | "folders">
          look="row"
          label={tr("可读写")}
          items={[
            ["all", tr("所有事项")],
            ["folders", tr("指定列表")],
          ]}
          value={folders ? "folders" : "all"}
          onChange={(w) => (w === "all" ? onChange(null) : setPicking(true))}
        />
        {folders
          ?.filter((f) => board.folder(f))
          .map((f) => (
            <div key={f} className="row">
              <div className="row-inner">
                <span className="folder-main">{board.place(f)}</span>
                <span className="row-value">
                  <Tip label={tr("移除")}>
                    <button type="button" className="icon-btn sm" onClick={() => onChange(folders.filter((x) => x !== f))}>
                      <Icon of={X} size={18} />
                    </button>
                  </Tip>
                </span>
              </div>
            </div>
          ))}
        {folders && <Action label={tr("添加列表")} onClick={() => setPicking(true)} />}
      </div>
      {folders && <p className="group-note">{tr("插件只能读取和修改这些列表（含子列表）和它自己的列表中的事项")}</p>}
      {picking && (
        <FolderPicker
          mode="plugin"
          onPick={(f) => {
            if (!f) return;
            onChange([...(folders ?? []).filter((x) => x !== f), f]);
            reveal();
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </>
  );
}

/** A row opening `href` in the system's browser, as its arrow out says. */
function Link({ href, label, value }: { href: string; label: string; value?: string }) {
  return (
    <a className="row" href={href} target="_blank" rel="noreferrer">
      <div className="row-inner">
        <span className="row-name">{label}</span>
        <span className="row-value long">{value}</span>
        <span className="chev">
          <Icon of={ExternalLink} size={16} />
        </span>
      </div>
    </a>
  );
}

/** A release's notes or a README, Markdown as a task's description is; links and pictures written without an
 * address relative to `base`. */
function Notes({ source, base }: { source: string; base?: Base }) {
  const { snack } = useFeedback();
  return (
    <div className="md">
      <Suspense>
        <Description source={source} base={base} onPath={() => snack(tr("这是电脑上的路径，请在桌面 App 中打开"))} />
      </Suspense>
    </div>
  );
}

/** What a release's notes, or README `file`, written in GitHub repository `repo`, are read against: the files
 * there as GitHub shows them. */
const within = (repo: string, file: string): Base => ({ links: `${repo}/blob/HEAD/${file}`, pictures: `${repo}/raw/HEAD/` });

/** The screenshots and README in package `file`, as `m` has them, the English README in English when there is one;
 * from GitHub repository `repo`, which links and pictures without an address are in. */
function Introduction({ file, m, repo }: { file: FileId; m: Manifest; repo?: string }) {
  const zh = usePackageText(file, "README.md");
  const en = usePackageText(file, "README.en.md");
  const english = language === "en" && en !== undefined;
  const readme = english ? en : zh;
  const text = readme && introductionOf(readme);
  const base = repo ? within(repo, english ? "README.en.md" : "README.md") : undefined;
  const shots = m.screenshots ?? [];
  if (!text && !shots.length) return null;
  return (
    <>
      <h2 className="group-title">{tr("介绍")}</h2>
      {shots.length > 0 && <Screenshots file={file} paths={shots} name={installedName(m)} />}
      {text && <Readme source={text} base={base} />}
    </>
  );
}

/** Screenshots in a row, each opening them full screen. A mouse's wheel doesn't scroll it sideways:
 * there arrows page through it, at the ends with more to see. */
function Screenshots({ file, paths, name }: { file: FileId; paths: string[]; name: string }) {
  const [viewing, setViewing] = useState<number | null>(null);
  const row = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ back: false, on: false });
  const mouse = !useMedia("(pointer: coarse)");
  const measure = () => setMore(beyond(row.current!));
  useLayoutEffect(() => {
    const el = row.current!;
    const resized = new ResizeObserver(() => setMore(beyond(el)));
    resized.observe(el);
    return () => resized.disconnect();
  }, []);
  const page = (by: 1 | -1) => row.current!.scrollBy({ left: by * row.current!.clientWidth * 0.8, behavior: "smooth" });
  return (
    <>
      <div className="plugin-shots">
        <div ref={row} onScroll={measure}>
          {paths.map((path, n) => (
            <Screenshot key={path} file={file} path={path} onLoad={measure} onOpen={() => setViewing(n)} />
          ))}
        </div>
        {mouse && more.back && (
          <button type="button" className="shots-step prev" aria-label={tr("向左滚动")} onClick={() => page(-1)}>
            <Icon of={ChevronLeft} />
          </button>
        )}
        {mouse && more.on && (
          <button type="button" className="shots-step next" aria-label={tr("向右滚动")} onClick={() => page(1)}>
            <Icon of={ChevronRight} />
          </button>
        )}
      </div>
      {viewing !== null && <ScreenshotViewer file={file} paths={paths} name={name} start={viewing} onClose={() => setViewing(null)} />}
    </>
  );
}

/** Whether `row` has more to either side than it shows. Zoomed, its widths are rounded apart from where it
 * scrolls to: scrolled to the end, as much as 1.3 px seemed left. */
const beyond = (row: HTMLElement) => ({ back: row.scrollLeft > 2, on: row.scrollWidth - row.scrollLeft - row.clientWidth > 2 });

function Screenshot({ file, path, onLoad, onOpen }: { file: FileId; path: string; onLoad(): void; onOpen(): void }) {
  const url = usePackageImage(file, path, "screenshot");
  return url ? (
    <button type="button" onClick={onOpen}>
      <img src={url} alt="" onLoad={onLoad} />
    </button>
  ) : null;
}

function ScreenshotViewer({ file, paths, name, start, onClose }: { file: FileId; paths: string[]; name: string; start: number; onClose(): void }) {
  const [at, setAt] = useState(start);
  const url = usePackageImage(file, paths[at], "screenshot");
  return <PictureViewer count={paths.length} at={at} onGo={setAt} shown={{ key: paths[at], name, url }} bar={[]} onClose={onClose} />;
}

/** A README, its first 4 lines till unfolded; not kept unfolded. */
function Readme({ source, base }: { source: string; base?: Base }) {
  const box = useRef<HTMLDivElement>(null);
  const [long, setLong] = useState(false);
  const [open, setOpen] = useState(false);
  // Measured cut short as it is drawn now: once its Markdown has come, and as wide as the page is.
  useLayoutEffect(() => {
    if (open) return;
    const md = box.current!.firstElementChild!;
    const measure = () => setLong(md.scrollHeight > md.clientHeight);
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(md);
    return () => resized.disconnect();
  }, [source, open]);
  return (
    <div className="group plugin-readme">
      <div ref={box} className={open ? undefined : long ? "folded cut" : "folded"}>
        <Notes source={source} base={base} />
      </div>
      {long && (
        <button type="button" className="desc-fold" onClick={() => setOpen(!open)}>
          {open ? tr("收起") : tr("展开")}
          <Icon of={open ? ChevronUp : ChevronDown} size={16} />
        </button>
      )}
    </div>
  );
}

/** What GitHub says of the repository plugin `id` was installed from: shown when it answers, the page going
 * without offline or while GitHub turns the server away. */
function useRepository(id: PluginId): PluginRepository | null {
  const github = !id.startsWith("file/") && fromGitHub();
  const [repository, setRepository] = useState<{ id: PluginId; r: PluginRepository } | null>(null);
  useEffect(() => {
    if (!github) return;
    let live = true;
    api<PluginRepository>("GET", `/plugins/repository?${new URLSearchParams({ plugin: id })}`).then(
      (r) => live && setRepository({ id, r }),
      // eslint-disable-next-line no-restricted-syntax -- shown when GitHub answers: offline, the page goes without
      (e) => console.warn("repository not read", e),
    );
    return () => {
      live = false;
    };
  }, [id, github]);
  return repository?.id === id ? repository.r : null;
}

/** Why the server's last daily check of plugin `id` for a newer version failed, if it did: shown when the server
 * answers, the page going without offline. */
function useCheckFailure(id: PluginId): PluginCheckFailure | null {
  const github = !id.startsWith("file/") && fromGitHub();
  const [failure, setFailure] = useState<{ id: PluginId; f: PluginCheckFailure | null } | null>(null);
  useEffect(() => {
    if (!github) return;
    let live = true;
    api<PluginCheckFailure | null>("GET", `/plugins/check-failure?${new URLSearchParams({ plugin: id })}`).then(
      (f) => live && setFailure({ id, f }),
      // eslint-disable-next-line no-restricted-syntax -- shown when the server answers: offline, the page goes without
      (e) => console.warn("check failure not read", e),
    );
    return () => {
      live = false;
    };
  }, [id, github]);
  return failure?.id === id ? failure.f : null;
}

/** A group of what plugin is or does, a row each, under `title`; none without any. */
function Listed({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <>
      <h2 className="group-title">{title}</h2>
      <div className="group">
        {items.map((i) => (
          <div key={i} className="row">
            <div className="row-inner">{i}</div>
          </div>
        ))}
      </div>
    </>
  );
}

const PANEL_PLACES: Record<PanelAt, () => string> = {
  detail: () => tr("事项详情中的面板"),
  next: () => tr("“待办”上方的面板"),
  folder: () => tr("列表页上方的面板"),
  calendar: () => tr("日历中的面板"),
  done: () => tr("“已完成”上方的面板"),
  tray: () => (desktopOs === "macOS" ? tr("菜单栏小窗中的面板") : tr("托盘小窗中的面板")),
  sidebar: () => tr("左栏中的面板"),
};

/** What plugin `m` adds: its pages, views, panels, menu items, settings, running in the background and themes;
 * updating from `before`, running in the background marked new when that didn't, as it asks for more. */
function adds(m: Manifest, before?: Manifest): string[] {
  const named = (what: string, l: { title: Localized }[] | undefined) => (l ?? []).map((p) => tr("{{what}}“{{name}}”", { what, name: said(p.title) }));
  return [
    ...named(tr("页面"), m.pages),
    ...named(tr("列表视图"), m.views),
    ...(m.panels ?? []).map((p) => PANEL_PLACES[p.at]()),
    ...named(tr("菜单项"), m.menus),
    ...(m.settings ? [tr("设置页")] : []),
    ...(m.background ? [tr("在后台运行") + added(!before || !!before.background)] : []),
    ...(m.themes ?? []).map((t) => tr("主题“{{name}}”", { name: said(t.name) })),
  ];
}

/** What the devices it runs on cannot do for plugin `m`, as GetDone knows them (docs/design/plugins.md#适配的设备). */
function limits(m: Manifest): string[] {
  return [
    ...(m.permissions?.includes("notify") ? [tr("网页上无法发送通知"), tr("桌面 App 退出后不发送通知，再次打开时补发"), tr("鸿蒙上点按通知时打开系统日历")] : []),
    ...(m.permissions?.includes("clipboard") ? [tr("鸿蒙和 Linux 上无法读取剪贴板")] : []),
    ...(m.permissions?.includes("backup") ? [tr("本机模式中无法读取备份")] : []),
    ...(m.permissions?.includes("location") ? [tr("桌面 App 上无法获取位置")] : []),
    ...(m.background ? [tr("手机上 App 转入后台时暂停运行")] : []),
  ];
}

/** Packages checked from GitHub to install while the app runs, by server, account and repository: one opened again
 * soon after shows at once, not downloaded and checked once more. Not for a plugin installed, whose check wants a
 * release just published. */
const recentlyChecked = new Map<string, { at: number; checked: CheckedPackage }>();
const RECENTLY_MS = 10 * 60_000;

/** Installing from a package the user picks or from GitHub: `pick` opens the picker, `fromRepo` downloads a
 * repository's latest release, `offer` asks to install one checked already; `element`, the picker and the
 * dialog to confirm; `busy`, the key of what is being checked meanwhile. With `id`, an update of that plugin
 * alone. */
function useInstall(id?: PluginId) {
  const [, navigate] = useLocation();
  const { board } = useView();
  const { store } = useSession();
  const { snack } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [checked, setChecked] = useState<CheckedPackage | null>(null);
  const installed = (plugin: PluginId) => board.snapshot.plugins.find((p) => p.id === plugin)?.package;
  const check = async (key: string, asked: () => Promise<CheckedPackage>) => {
    setBusy(key);
    try {
      const c = await asked();
      const had = installed(c.plugin);
      if (id && c.plugin !== id) return snack(tr("这不是“{{name}}”的插件包", { name: installedName(installed(id)!.manifest) }));
      if (had && !c.plugin.startsWith("file/") && had.manifest.version === c.manifest.version) return snack(tr("已是最新版本"));
      setChecked(c);
    } catch (e) {
      snack(forUser(tr("检查插件包"), e));
    } finally {
      setBusy(null);
    }
  };
  const chosen = (zip: File) =>
    check("file", async () => {
      const uploaded = uuidv7();
      await fileRequest("PUT", uploaded, new AbortController().signal, { blob: zip, type: "application/zip" });
      return api<CheckedPackage>("POST", "/plugins/check", { file: uploaded }, CHECK_TIMEOUT_MS);
    });
  const fromRepo = (repo: string, key: string) =>
    void (
      busy === null &&
      check(key, async () => {
        const at = `${serverUrl()} ${board.me} ${repo}`;
        const kept = recentlyChecked.get(at);
        if (!id && kept && !installed(kept.checked.plugin) && Date.now() - kept.at < RECENTLY_MS) return kept.checked;
        const c = await api<CheckedPackage>("POST", "/plugins/check", { repo }, CHECK_TIMEOUT_MS);
        if (!id && !installed(c.plugin)) recentlyChecked.set(at, { at: Date.now(), checked: c });
        return c;
      })
    );
  const install = (c: CheckedPackage, on: Enabled | undefined, scope: FolderId[] | null) => {
    setChecked(null);
    // Installed, its package is the plugin's: those checked under another address too.
    for (const [at, kept] of recentlyChecked) if (kept.checked.plugin === c.plugin) recentlyChecked.delete(at);
    const updating = !!installed(c.plugin);
    try {
      store.commit([
        { op: "plugin.install", plugin: c.plugin, manifest: c.manifest, file: c.file, size: c.size, ...(on && { on }) },
        ...(scope ? [{ op: "plugin.scope" as const, plugin: c.plugin, folders: scope }] : []),
      ]);
    } catch (e) {
      if (!(e instanceof Rejected)) throw e;
      return snack(e.message);
    }
    snack(updating ? tr("“{{name}}”已更新到 {{version}}", { name: installedName(c.manifest), version: c.manifest.version }) : tr("已安装“{{name}}”", { name: installedName(c.manifest) }));
    if (!id) navigate(pluginUrl(c.plugin), { replace: true });
  };
  const element = (
    <>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          // Choosing the same file again is a change too.
          e.target.value = "";
          if (file) void chosen(file);
        }}
      />
      {checked && <InstallDialog checked={checked} installed={installed(checked.plugin)?.manifest} onClose={() => setChecked(null)} onInstall={install} />}
    </>
  );
  return { pick: () => busy === null && input.current!.click(), fromRepo, offer: setChecked, busy, element };
}

/** Checking a package unpacks and packs it again: 20 MB on a slow server. */
const CHECK_TIMEOUT_MS = 2 * 60_000;

type Where = "here" | "all" | "phones" | "computers" | "none";

/** What `checked` is: its name, version and author, what it does, the repository it is from. */
function PackageNote({ checked }: { checked: CheckedPackage }) {
  const m = checked.manifest;
  return (
    <p className="group-note">
      {tr("{{name}} {{version}} · {{author}}", { name: installedName(m), version: m.version, author: m.author.name })}
      <br />
      {said(m.description)}
      {checked.release && (
        <>
          <br />
          <a href={`https://github.com/${checked.plugin}`} target="_blank" rel="noreferrer">
            {tr("来自 GitHub：{{repo}}", { repo: checked.plugin })}
          </a>
        </>
      )}
    </p>
  );
}

/** `checked` asking for a version of the API this GetDone hasn't: not installed, GetDone updated first
 * (docs/design/plugins/package.md#接口和版本). */
function TooOld({ checked, onClose }: { checked: CheckedPackage; onClose(): void }) {
  const updateGetDone = useUpdateGetDone();
  const footer = (
    <>
      <button className="text-btn" onClick={onClose}>
        {tr("取消")}
      </button>
      <button className="filled-btn" onClick={() => (onClose(), updateGetDone())}>
        {tr("更新 GetDone")}
      </button>
    </>
  );
  return (
    <Modal title={tr("须先更新 GetDone")} onClose={onClose} footer={footer}>
      <PackageNote checked={checked} />
      <p className="group-note">{tr("这台设备上的 GetDone 较旧，更新后才能使用这个插件")}</p>
    </Modal>
  );
}

/** What installing `checked` gives: what the plugin is, adds, may do and runs on, where to turn it on unless it
 * is `installed` already, which an update keeps, marking what it asks for more than that. */
function InstallDialog({
  checked,
  installed,
  onClose,
  onInstall,
}: {
  checked: CheckedPackage;
  installed: Manifest | undefined;
  onClose(): void;
  onInstall(c: CheckedPackage, on: Enabled | undefined, scope: FolderId[] | null): void;
}) {
  const { board } = useView();
  const m = checked.manifest;
  const me = thisDevice(board.me);
  const devices = board.snapshot.devices ?? [];
  const [where, setWhere] = useState<Where>(() => (m.one_device ? "here" : defaultOn(m)));
  const [scope, setScope] = useState<FolderId[] | null>(null);
  const name = installedName(m);
  if (!supports(m.api)) return <TooOld checked={checked} onClose={onClose} />;
  const footer = (
    <>
      <button className="text-btn" onClick={onClose}>
        {tr("取消")}
      </button>
      <button className="filled-btn" onClick={() => (installed ? onInstall(checked, undefined, null) : onInstall(checked, where === "here" ? [me] : where, scope))}>
        {installed ? tr("更新") : tr("安装")}
      </button>
    </>
  );
  return (
    <Modal title={installed ? tr("更新到 {{version}}？", { version: m.version }) : tr("安装“{{name}}”？", { name })} onClose={onClose} footer={footer}>
      <PackageNote checked={checked} />
      {!installed && <Introduction file={checked.file} m={m} repo={checked.release && `https://github.com/${checked.plugin}`} />}
      {installed && checked.release?.notes && (
        <>
          <h2 className="group-title">{tr("更新说明")}</h2>
          <div className="group">
            <Notes source={checked.release.notes} />
          </div>
        </>
      )}
      <Listed title={tr("加入", { context: "plugin" })} items={adds(m, installed)} />
      <Listed title={tr("权限")} items={allows(m, installed)} />
      {m.network_reason && <p className="group-note">{said(m.network_reason)}</p>}
      <p className="group-note">{caution(m)}</p>
      {!installed && <ScopeGroup m={m} folders={scope} onChange={setScope} />}
      <Listed title={tr("适配")} items={[kinds(m), ...limits(m)]} />
      {!installed && devices.length > 1 && (
        <div className="group settings">
          <Select<Where>
            look="row"
            label={tr("启用于")}
            items={[
              ["here", tr("这台设备")],
              ["all", tr("所有设备")],
              ["phones", tr("所有手机")],
              ["computers", tr("所有电脑")],
              ["none", tr("不启用")],
            ]}
            value={where}
            onChange={setWhere}
          />
        </div>
      )}
      {!installed && m.one_device && <p className="group-note">{tr("该插件应仅在一台设备上运行，否则多台设备将重复执行")}</p>}
    </Modal>
  );
}
