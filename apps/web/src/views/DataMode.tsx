// Where the data is kept (docs/ui/settings.md): 纯本地 on this device (the default), synced through
// WebDAV, or synced through a server of one's own. Each way is a page of its own; the one in use says so,
// and tapped, opens how it goes.

import { useState } from "react";
import { native, serverUrl, webLocal } from "../api/http";
import * as local from "../local";
import { useConnection, useSession } from "../session";
import { Action, Info } from "../ui/controls";
import { Modal, forUser, useFeedback } from "../ui/feedback";
import { DriveSyncDialog, useDriveSync } from "./DriveSync";
import { tr } from "../i18n";

export type DataKind = "local" | "webdav" | "server";

/** Which mode the data is in now: 纯本地 unless syncing through a drive, and a server's when the page
 * comes from a server rather than this device. */
export function useDataKind(): [DataKind, () => Promise<void>] {
  const [sync, reload] = useDriveSync(false);
  const inLocal = local.inLocalMode() || webLocal;
  const kind: DataKind = inLocal ? (sync?.drive ? "webdav" : "local") : "server";
  return [kind, reload];
}

/** One way of keeping the data: what it is, and to switch to it; in use or not, tapped it opens how it
 * goes (docs/ui/settings.md). */
function ModeRow({ title, desc, on, onClick }: { title: string; desc: string; on: boolean; onClick?(): void }) {
  return (
    <button type="button" className={`row data-row${on ? " on" : ""}`} onClick={onClick} aria-pressed={on} disabled={!onClick}>
      <div className="row-inner">
        <span className="folder-main">
          <span>{title}</span>
          <span className="folder-sub">{desc}</span>
        </span>
        {on ? <span className="data-on">{tr("使用中")}</span> : <span className="row-value">{tr("切换")}</span>}
      </div>
    </button>
  );
}

/** 纯本地: the data on this device alone; switching to it stops syncing through a drive. */
export function LocalPage() {
  const [kind, reload] = useDataKind();
  const { confirm, snack } = useFeedback();
  const [serverFirst, setServerFirst] = useState(false);
  const on = kind === "local";
  const choose = async () => {
    if (kind === "webdav") {
      const body = tr("停止后，这台设备上的数据仍然保留，只是不再与网盘同步。");
      if (!(await confirm({ title: tr("改用纯本地保存？"), body, ok: tr("停止同步") }))) return;
      try {
        await local.stopSyncing((text) => confirm({ title: tr("停止同步？"), body: text, ok: tr("停止同步"), danger: true }));
        await reload();
      } catch (e) {
        snack(forUser(tr("停止同步"), e));
      }
      return;
    }
    setServerFirst(true);
  };
  return (
    <>
      <div className="group settings">
        <ModeRow title={tr("纯本地")} desc={tr("只保存在这台设备上，不需要网络和账号。")} on={on} onClick={() => !on && void choose()} />
      </div>
      {serverFirst && (
        <Note
          title={tr("数据保存在服务器上")}
          body={tr("当前页面由服务器提供，数据保存在服务器上，由账号同步。要在本机纯本地保存，请使用安装在设备上的 GetDone，或直接打开本应用本地版。")}
          onClose={() => setServerFirst(false)}
        />
      )}
    </>
  );
}

/** WebDAV 同步: the data in a cloud drive, synced across devices. */
export function WebdavPage() {
  const [kind, reload] = useDataKind();
  const [syncing, setSyncing] = useState(false);
  const [note, setNote] = useState<"webdav-web" | "server-first" | null>(null);
  const [server, setServer] = useState(false);
  const inLocal = local.inLocalMode() || webLocal;
  const on = kind === "webdav";
  const choose = () => {
    if (!inLocal) return setNote("server-first");
    if (webLocal) return setNote("webdav-web");
    setSyncing(true);
  };
  return (
    <>
      <div className="group settings">
        <ModeRow title={tr("WebDAV 同步")} desc={tr("通过 WebDAV 网盘在多台设备之间同步。")} on={on} onClick={() => (on ? setSyncing(true) : choose())} />
      </div>
      {syncing && <DriveSyncDialog onClose={() => (setSyncing(false), void reload())} />}
      {note === "webdav-web" && (
        <Note
          title={tr("网页版无法直接连接 WebDAV 网盘")}
          body={tr("浏览器受跨域限制，无法直接访问网盘。请在电脑或手机 App 的“数据管理”里开启网盘同步，或改用自建服务器同步。")}
          onClose={() => setNote(null)}
          extra={{ label: tr("改用自建服务器"), act: () => (setNote(null), setServer(true)) }}
        />
      )}
      {note === "server-first" && (
        <Note
          title={tr("数据保存在服务器上")}
          body={tr("当前页面由服务器提供，数据保存在服务器上，由账号同步。要在本机纯本地保存，请使用安装在设备上的 GetDone，或直接打开本应用本地版。")}
          onClose={() => setNote(null)}
        />
      )}
      {server && <ServerDialog onClose={() => setServer(false)} />}
    </>
  );
}

/** 自建服务器: the server the data is kept on, whose account it is and whether it is reached; or where
 * to connect to one. 设置 changes the address, the account or its password (docs/ui/settings.md). */
export function ServerMode({ onSignOut }: { onSignOut(): void }) {
  const [kind] = useDataKind();
  const session = useSession();
  const { user } = session;
  const connection = useConnection();
  const { confirm, snack } = useFeedback();
  const [dialog, setDialog] = useState<"server" | null>(null);
  const on = kind === "server";
  const toServer = async () => {
    if (on) return;
    if (webLocal) return setDialog("server");
    // In the apps: leaving local mode for the sign-in page, where the server's address is typed in.
    const body = tr("本机数据保留在这台设备上，再次选择“纯本地”即可继续使用。GetDone 将重新启动，请在登录页填写服务器地址并登录。");
    if (!(await confirm({ title: tr("改用自建服务器同步？"), body, ok: tr("改用服务器") }))) return;
    await local.leave(session).catch((e) => snack(forUser(tr("改用服务器"), e)));
  };
  const change = async () => {
    // In the apps, the sign-in page is where the address, the name and the password are typed again.
    if (!native) return setDialog("server");
    const body = tr("将退出登录，回到登录页，可重新填写服务器地址、用户名和密码。服务器上的数据保留，登录后重新下载。");
    if (!(await confirm({ title: tr("更改服务器或账号？"), body, ok: tr("退出登录") }))) return;
    onSignOut();
  };
  const status = connection === "online" ? tr("已连接") : connection === "connecting" ? tr("正在连接…") : tr("未连接，正在重试");
  return (
    <>
      {on ? (
        <>
          <div className="group settings">
            <Info label={tr("服务器地址")} value={serverUrl() || location.origin} />
            <Info label={tr("账号")} value={tr("{{name}}（{{username}}）", { name: user.display_name, username: user.username })} />
            <Info label={tr("连接")} value={status} />
          </div>
          <div className="group settings">
            <Action label={tr("更改服务器或账号")} onClick={() => void change()} />
          </div>
          <p className="group-note">{tr("数据保存在服务器上，由账号同步。")}</p>
        </>
      ) : (
        <div className="group settings">
          <ModeRow title={tr("自建服务器")} desc={tr("连接自己部署的 GetDone 服务器，多端实时同步。")} on={false} onClick={() => void toServer()} />
        </div>
      )}
      {dialog === "server" && <ServerDialog onClose={() => setDialog(null)} />}
    </>
  );
}

/** A short explanation with one button, and optionally another way to go. */
function Note({ title, body, onClose, extra }: { title: string; body: string; onClose(): void; extra?: { label: string; act(): void } }) {
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          {extra && (
            <button type="button" className="tonal-btn" onClick={extra.act}>
              {extra.label}
            </button>
          )}
          <button type="button" className="filled-btn" onClick={onClose}>
            {tr("知道了")}
          </button>
        </>
      }
    >
      <p className="empty">{body}</p>
    </Modal>
  );
}

/** Asks where the server is, then opens the app served there, where the account is signed in. The data
 * kept in this browser stays as it is. */
function ServerDialog({ onClose }: { onClose(): void }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { confirm } = useFeedback();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    let target: URL;
    try {
      target = new URL(url.trim());
    } catch {
      return setError(tr("请填写正确的服务器地址，如 https://todo.example.com"));
    }
    if (target.protocol !== "https:" && target.protocol !== "http:") return setError(tr("地址须以 https:// 或 http:// 开头"));
    const body = tr("将打开该服务器提供的 GetDone 网页，并在那里登录账号，数据以服务器为准。这个浏览器里已有的本地数据不会上传，也不会删除。");
    if (!(await confirm({ title: tr("前往自建服务器？"), body, ok: tr("前往") }))) return;
    setBusy(true);
    location.href = target.href;
  };
  return (
    <Modal
      title={tr("自建服务器")}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="text-btn" onClick={onClose}>
            {tr("取消")}
          </button>
          <button type="submit" form="data-server-form" className="filled-btn" disabled={busy || !url.trim()}>
            {busy ? tr("正在连接…") : tr("连接")}
          </button>
        </>
      }
    >
      <p className="empty">{tr("填写你自己部署的 GetDone 服务器地址，连接后数据保存在服务器上，在各设备之间同步。")}</p>
      <form id="data-server-form" className="data-server-form" onSubmit={(e) => void submit(e)}>
        <label className={`field${error ? " error" : ""}`}>
          <span>{tr("服务器地址")}</span>
          <input
            type="url"
            inputMode="url"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            placeholder="https://todo.example.com"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              setError("");
            }}
          />
          {error && <span className="hint error-text">{error}</span>}
        </label>
      </form>
    </Modal>
  );
}
