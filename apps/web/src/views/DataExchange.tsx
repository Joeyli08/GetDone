// Import and export of the tasks and their lists (docs/ui/settings.md): each a page of its own. It is
// independent of where the data is kept: importing keeps the current sync (drive or server) going, because
// the data goes in as ordinary mutations through `store.commit`.

import { useState } from "react";
import { Download, Upload } from "lucide-react";
import { app } from "../api/http";
import { useView, useCommit } from "../session";
import { Action } from "../ui/controls";
import { Modal, forUser, useFeedback } from "../ui/feedback";
import { Icon, Trash2 } from "../ui/icons";
import { pick } from "../ui/files";
import { saveExport } from "../ui/export-file";
import { clearDataOps, exportData, importOps, parseExchange, toTar, type ExchangeFile, type ImportMode } from "../domain/data-exchange";
import { isoDate } from "../domain/dates";
import { tr } from "../i18n";

/** 导入: a file of tasks and lists, merged into the data or replacing it. */
export function ImportPage() {
  const { board } = useView();
  const commit = useCommit();
  const { snack, confirm } = useFeedback();
  const [pending, setPending] = useState<ExchangeFile | null>(null);
  const [busy, setBusy] = useState(false);

  const doPick = async () => {
    const file = await pick(".tar,.json,.db,application/x-tar,application/json");
    if (!file) return;
    try {
      setPending(await parseExchange(new Uint8Array(await file.arrayBuffer())));
    } catch (e) {
      snack(forUser(tr("导入"), e));
    }
  };

  const apply = async (mode: ImportMode) => {
    if (!pending) return;
    setBusy(true);
    try {
      const ops = importOps(pending, board, mode);
      // A server accepts at most 1000 operations in one change. Large imports (a backup of thousands
      // of tasks) are committed in successive batches. The order is kept, so folders are created
      // before the tasks that go in them, and dependencies come last.
      const BATCH = 900;
      for (let i = 0; i < ops.length; i += BATCH) {
        const made = commit(ops.slice(i, i + BATCH));
        if (!made) return; // a batch was refused; stop rather than leave a half import in an unknown state
      }
      snack(
        mode === "replace"
          ? tr("已导入并替换，共 {{count}} 项任务", { count: pending.tasks.length })
          : tr("已合并导入 {{count}} 项任务", { count: pending.tasks.length }),
      );
      setPending(null);
    } catch (e) {
      snack(forUser(tr("导入"), e));
    } finally {
      setBusy(false);
    }
  };

  const choose = async (mode: ImportMode) => {
    const body =
      mode === "replace"
        ? tr("将删除当前全部任务和列表，再导入文件中的内容。此操作无法撤销，建议先导出备份。当前的数据保存方式和同步设置不会改变。")
        : tr("将文件中的任务和列表追加到现有数据中，不影响已有内容。当前的数据保存方式和同步设置不会改变。");
    const title = mode === "replace" ? tr("替换现有数据？") : tr("合并导入数据？");
    if (!(await confirm({ title, body, ok: mode === "replace" ? tr("替换") : tr("合并"), danger: mode === "replace" }))) return;
    await apply(mode);
  };

  return (
    <>
      <div className="group">
        <Action label={tr("导入数据")} sub={tr("从文件导入，可选择替换或合并。")} icon={<Download size={20} />} onClick={() => void doPick()} />
      </div>
      {pending && (
        <Modal
          title={tr("导入数据")}
          onClose={() => setPending(null)}
          footer={<button type="button" className="text-btn" onClick={() => setPending(null)}>{tr("取消")}</button>}
        >
          <p className="empty">
            {tr("文件包含 {{count}} 项任务、{{folders}} 个列表。", { count: pending.tasks.length, folders: pending.folders.length })}
            {tr("选择导入方式：")}
          </p>
          <div className="group">
            <Action label={tr("合并")} sub={tr("追加到现有数据，保留已有内容。")} onClick={() => void choose("merge")} />
            <Action label={tr("替换")} sub={tr("删除现有数据，仅保留导入的内容。")} onClick={() => void choose("replace")} />
          </div>
          {busy && <p className="group-note">{tr("正在导入…")}</p>}
        </Modal>
      )}
    </>
  );
}

/** 导出: all the tasks and the folders' order, as a file where the user chooses. */
export function ExportPage() {
  const { board } = useView();
  const { snack } = useFeedback();

  const doExport = async () => {
    const data = exportData(board);
    const bytes = toTar(data);
    try {
      const saved = await saveExport(
        tr("GetDone-备份-{{date}}.tar", { date: isoDate(new Date()) }),
        bytes,
        "application/x-tar",
      );
      if (!saved) return;
      if (saved.folder === "Download/GetDone") {
        snack(tr("已导出 {{count}} 项任务和 {{folders}} 个列表，导出备份已保存在系统Download/GetDone文件夹中", { count: data.tasks.length, folders: data.folders.length }));
        return;
      }
      const to = saved.path ?? (saved.folder ? `${saved.folder}/${saved.name}` : saved.name);
      snack(tr("已导出 {{count}} 项任务和 {{folders}} 个列表到 {{to}}", { count: data.tasks.length, folders: data.folders.length, to }));
    } catch (e) {
      snack(forUser(tr("导出数据"), e));
    }
  };

  return (
    <div className="group">
      <Action
        label={tr("导出数据")}
        sub={app === "android" ? tr("把全部任务和列表层级保存到系统 Download/GetDone 文件夹。") : tr("把全部任务和列表层级保存为文件，由你选择存放位置。")}
        icon={<Upload size={20} />}
        onClick={() => void doExport()}
      />
    </div>
  );
}

/** 系统: deleting everything one created, kept apart from importing so it is not reached by mistake. */
export function ClearData() {
  const { board } = useView();
  const commit = useCommit();
  const { snack, confirm } = useFeedback();
  const [busy, setBusy] = useState(false);

  const clearAll = async () => {
    if (busy) return;
    const body = tr("将删除你创建的全部事项、列表、标签、完成记录和附件，且无法撤销。他人共享给你的内容、账号、外观和同步设置会保留，建议先导出备份。");
    if (!(await confirm({ title: tr("删除所有数据？"), body, ok: tr("删除"), danger: true }))) return;
    setBusy(true);
    try {
      const ops = clearDataOps(board);
      const BATCH = 900;
      for (let i = 0; i < ops.length; i += BATCH) {
        if (!commit(ops.slice(i, i + BATCH))) return;
      }
      snack(tr("已删除所有数据"));
    } catch (e) {
      snack(forUser(tr("删除所有数据"), e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="group">
      <Action danger label={tr("删除所有数据")} sub={tr("清空创建的全部事项、列表、标签和记录，无法撤销。")} icon={<Icon of={Trash2} size={20} />} onClick={() => void clearAll()} />
    </div>
  );
}
