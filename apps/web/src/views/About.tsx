// The versions running, and updates: see docs/design/updates.md.

import { ChevronRight, RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { app } from "../api/http";
import { showLog } from "../desktop";
import { inLocalMode } from "../local";
import { reloadWhenIdle } from "../reload";
import { checkServer, useServerVersions } from "../server-update";
import { useSession } from "../session";
import { ago } from "../domain/dates";
import { Info } from "../ui/controls";
import { forUser, useFeedback } from "../ui/feedback";
import { REPOSITORY } from "../ui/help";
import { Icon } from "../ui/icons";
import { appVersion, check, failureText, newer, progressText, restart, saveApk, useChecked, useChecking, usePending, useProgress, useWorker, type Pending } from "../updates";
import { RELEASES_PAGE, harmonyHap, iosIpa } from "../releases";
import { copyText } from "../ui/clipboard";
import { Changelog } from "./Changelog";
import { settingsUrl } from "./nav";
import { tr } from "../i18n";

/** Opens 关于, checking for a newer GetDone at once: for a plugin that asks for one (docs/ui/settings.md#插件). */
export function useUpdateGetDone(): () => void {
  const [, navigate] = useLocation();
  const session = useSession();
  const worker = useWorker();
  const server = useServerVersions()?.server ?? null;
  const { snack } = useFeedback();
  return () => {
    // A web page without a service worker, over plain HTTP, has nothing to check with: it loads again, the server's
    // web app with it; from 关于, whose address the server can't take for a file's, as a plugin's with a dot it can.
    // Offline it wouldn't load at all.
    const reload = !app && !worker;
    if (reload && session.connection !== "online") return snack(tr("无法连接服务器，请检查网络后重试"));
    navigate(settingsUrl("about"));
    if (reload) return void reloadWhenIdle(session.store);
    void check({ local: session.user.local, server, now: true });
  };
}

export function About() {
  const { snack } = useFeedback();
  const pending = usePending();
  const progress = useProgress();
  const checked = useChecked();
  const { user } = useSession();
  const server = useServerVersions();
  const worker = useWorker();
  const [installed, setInstalled] = useState<string | null>(null);
  const [changelog, setChangelog] = useState(false);
  useEffect(() => {
    appVersion().then(setInstalled, (e) => snack(forUser(tr("读取版本"), e)));
  }, [snack]);
  // However lately it was asked: the server, or the computer connected to (docs/local/lan.md), may have
  // been upgraded since it was told to be older than the app. A server's admin has it in its settings.
  const asks = !!app && !inLocalMode() && !user.is_admin;
  useEffect(() => {
    if (asks) void checkServer({ now: true, latest: false });
  }, [asks]);
  const version = import.meta.env.WEB_VERSION;
  return (
    <>
      <div className="group">
        {app || worker ? (
          // Checks at once, however lately it did.
          <button className="row" onClick={() => void check({ local: user.local, server: server?.server ?? null, now: true })}>
            <div className="row-inner">
              <span className="folder-main">
                <span>{app ? tr("App 版本") : tr("网页版本")}</span>
                {installed && installed !== version && <span className="folder-sub full">{tr("安装包 {{installed}}", { installed })}</span>}
                <LastCheck />
              </span>
              <span className="row-value">{version}</span>
              <span className="chev">
                <Icon of={RefreshCw} size={16} />
              </span>
            </div>
          </button>
        ) : (
          <Info label={tr("网页版本")} value={version} />
        )}
        {checked?.failure === "offline" && !checked.server && (
          <div className="row">
            <div className="row-inner">
              <span className="folder-main">
                <span className="full">{tr("GitHub 连接超时，请复制发行版地址，在浏览器中打开")}</span>
                <CopyLink href={RELEASES_PAGE} />
              </span>
            </div>
          </div>
        )}
        {asks && server && newer(version, server.server) && (
          <div className="row">
            <div className="row-inner">
              <span className="folder-main">
                <span>{user.local ? tr("电脑上的版本") : tr("服务器版本")}</span>
                <span className="folder-sub full">{user.local ? tr("比这台设备旧，请更新电脑上的 GetDone") : tr("比 App 旧，请联系管理员升级服务器")}</span>
              </span>
              <span className="row-value">{server.server}</span>
            </div>
          </div>
        )}
        {pending && (
          <div className="row">
            <div className="row-inner">
              <span className="folder-main">
                <span>{pending.kind === "restart" ? tr("新版本已准备好") : tr("有新版本")}</span>
                <span className="folder-sub full">
                  {progress && pending.kind === "apk"
                    ? progressText(progress)
                    : tr("{{version}}，{{v1}}", { version: pending.version, v1: { apk: tr("下载后由系统安装"), restart: tr("重启后生效"), sidestore: tr("请前往 GitHub 下载最新 IPA"), sideload: tr("用侧载工具重新安装") }[pending.kind] })}
                </span>
                <CopyLink href={downloadOf(pending)} />
              </span>
              {pending.kind === "apk" && !progress && (
                <button className="text-btn" onClick={() => void saveApk(pending, snack)}>
                  {tr("下载安装包")}
                </button>
              )}
              {pending.kind === "restart" && (
                <button className="text-btn" onClick={() => void restart(snack)}>
                  {tr("重启")}
                </button>
              )}
            </div>
          </div>
        )}
        <button className="row" onClick={() => setChangelog(true)}>
          <div className="row-inner">
            <span className="folder-main">
              <span>{tr("更新日志")}</span>
            </span>
            <span className="chev">
              <Icon of={ChevronRight} size={18} />
            </span>
          </div>
        </button>
        {app === "desktop" && (
          <div className="row">
            <div className="row-inner">
              <span className="folder-main">
                <span>{tr("运行日志")}</span>
                <span className="folder-sub">{tr("App 出问题时，反馈时附上文件夹里的日志文件")}</span>
              </span>
              <button className="text-btn" onClick={() => showLog().catch((e: unknown) => snack(forUser(tr("显示运行日志"), e)))}>
                {tr("显示")}
              </button>
            </div>
          </div>
        )}
      </div>
      {changelog && <Changelog onClose={() => setChangelog(false)} />}
    </>
  );
}

/** 开源地址: the GitHub project, and its address as a link (docs/ui/settings.md). */
export function OpenSource() {
  return (
    <div className="group">
      <div className="row">
        <div className="row-inner">
          <span className="folder-main">
            <span>GitHub</span>
            <span className="folder-sub">{tr("开源项目，欢迎 Star 支持")}</span>
          </span>
        </div>
      </div>
      <a className="row repo-link" href={REPOSITORY} target="_blank" rel="noreferrer">
        <div className="row-inner">
          <span className="folder-main">
            <span className="repo-url">{REPOSITORY}</span>
          </span>
        </div>
      </a>
    </div>
  );
}


/** Where new version `p` waits to be downloaded from: the address served for it (an APK or the desktop
 * package the app downloaded), or the release's IPA or HAP for the apps that are sideloaded again. */
function downloadOf(p: NonNullable<Pending>): string {
  if (p.kind === "apk" || p.kind === "restart") return p.url;
  return p.kind === "sidestore" ? iosIpa(p.version) : harmonyHap(p.version);
}

/** A download address shown in full and wrapped onto lines as it needs, to copy by tapping: the releases
 * page when GitHub times out, or the new version's download address below its notice. */
function CopyLink({ href }: { href: string }) {
  const { snack } = useFeedback();
  return (
    <a
      className="folder-sub full link-copy"
      href={href}
      onClick={(e) =>
        void (e.preventDefault(),
        copyText(href).then(
          () => snack(tr("复制成功，请打开浏览器粘贴访问")),
          () => snack(tr("复制失败，请手动复制地址")),
        ))
      }
    >
      {href}
    </a>
  );
}

/** How the last check for updates went, under the app's version: why it failed, also with an update
 * waiting, which the row below shows. */
function LastCheck() {
  const checking = useChecking();
  const checked = useChecked();
  const pending = usePending();
  const progress = useProgress();
  // The desktop app's download, under way while it checks.
  if (progress && !pending) return <span className="folder-sub full">{progressText(progress)}</span>;
  // A GitHub timeout is shown below, with the releases page to copy.
  if (!checking && checked?.failure === "offline" && !checked.server) return null;
  const text = checking
    ? tr("正在检查更新…")
    : !checked
      ? null
      : checked.failure
        ? failureText(tr("检查更新"), checked.failure)
        : pending
          ? null
          : checked.staged
            ? tr("新版本已下载，下次打开时生效")
            : checked.server
              ? tr("已是服务器上的最新版本，{{v1}}检查", { v1: ago(checked.at, new Date()) })
              : tr("已是最新版本，{{v1}}检查", { v1: ago(checked.at, new Date()) });
  return text && <span className="folder-sub full">{text}</span>;
}

