// The recycle bin, under the settings' system page (docs/design.md#回收站): the tasks deleted, kept for
// thirty days, to bring back or delete for good.

import { useState } from "react";
import type { Task } from "../api/types/Task";
import { formatEnded } from "../domain/dates";
import { useCommit, useUndo, useView } from "../session";
import { Action } from "../ui/controls";
import { useFeedback } from "../ui/feedback";
import { useNow } from "../ui/hooks";
import { Icon, Trash2 } from "../ui/icons";
import { tr } from "../i18n";
import { More } from "./lists";

const DAY = 24 * 60 * 60 * 1000;
const ROWS_AT_ONCE = 50;
/** How long a task stays in the recycle bin before it is deleted for good. */
const KEEP_DAYS = 30;
/** The most operations in one change, as the server takes. */
const BATCH = 900;

/** How many days it has left, from 0 to 30. */
export const daysLeft = (t: Task, now: number) => Math.max(0, Math.min(KEEP_DAYS, Math.ceil(((t.deleted_at ?? now) + KEEP_DAYS * DAY - now) / DAY)));

/** Where the task was: its folder's path, or the root. */
function placeOf(board: ReturnType<typeof useView>["board"], t: Task): string {
  if (t.folder_id === null || !board.folder(t.folder_id)) return tr("根目录");
  return board.folderPath(t.folder_id) || tr("根目录");
}

/** The entry under the system settings: how many tasks are kept, and the page of them. */
export function TrashEntry({ onOpen }: { onOpen(): void }) {
  const { board } = useView();
  const count = board.trash().length;
  return (
    <div className="group">
      <Action
        label={tr("回收站")}
        sub={tr("删除的事项保留 30 天，到期后自动永久删除。")}
        value={count > 0 ? tr("{{count}} 项", { count }) : tr("空")}
        icon={<Icon of={Trash2} size={20} />}
        onClick={onOpen}
      />
    </div>
  );
}

/** 回收站: the tasks deleted, newest first, each to bring back or delete for good. */
export function TrashPage() {
  const { board } = useView();
  const commit = useCommit();
  const undo = useUndo();
  const { snack, confirm } = useFeedback();
  const now = useNow().getTime();
  const trash = board.trash();
  const [shown, setShown] = useState(ROWS_AT_ONCE);

  const restore = (t: Task) => {
    const r = commit([{ op: "task.restore", id: t.id }]);
    if (!r) return;
    snack({ text: tr("已恢复“{{title}}”", { title: t.title }), action: tr("撤销"), onAction: () => undo(r.id) });
  };

  const purge = async (t: Task) => {
    if (
      !(await confirm({
        title: tr("永久删除“{{title}}”？", { title: t.title }),
        body: tr("永久删除后无法恢复，它的附件和完成记录也会一并删除。"),
        ok: tr("永久删除"),
        danger: true,
      }))
    )
      return;
    const r = commit([{ op: "task.purge", id: t.id }]);
    if (r) snack(tr("已永久删除“{{title}}”", { title: t.title }));
  };

  const emptyAll = async () => {
    if (
      !(await confirm({
        title: tr("清空回收站？"),
        body: tr("回收站中的 {{count}} 项将被永久删除，无法恢复，它们的附件和完成记录也会一并删除。", { count: trash.length }),
        ok: tr("清空"),
        danger: true,
      }))
    )
      return;
    const ops = trash.map((t) => ({ op: "task.purge" as const, id: t.id }));
    for (let i = 0; i < ops.length; i += BATCH) {
      if (!commit(ops.slice(i, i + BATCH))) return;
    }
    snack(tr("已清空回收站"));
  };

  return (
    <div className="trash-page">
      <p className="group-note trash-note">{tr("删除的事项会保留 30 天，到期后自动永久删除。")}</p>
      {trash.length === 0 ? (
        <p className="empty">{tr("回收站是空的")}</p>
      ) : (
        <>
          <div className="group trash-list">
            {trash.slice(0, shown).map((t) => {
              const left = daysLeft(t, now);
              const canEdit = board.editable(t.folder_id);
              const when = t.deleted_at === null ? "" : formatEnded(t.deleted_at, new Date(now));
              const meta = [placeOf(board, t), tr("删除于 {{when}}", { when }), left > 0 ? tr("还有 {{count}} 天自动删除", { count: left }) : tr("即将自动删除")].join(" · ");
              return (
                <div className="row trash-row" key={t.id}>
                  <div className="row-inner">
                    <span className="folder-main">
                      <span className="trash-title">{t.title}</span>
                      <span className="folder-sub full">{meta}</span>
                    </span>
                    {canEdit && (
                      <span className="trash-actions">
                        <button type="button" className="text-btn" onClick={() => restore(t)}>
                          {tr("恢复")}
                        </button>
                        <button type="button" className="text-btn danger-text" onClick={() => void purge(t)}>
                          {tr("永久删除")}
                        </button>
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {trash.length > shown && <More key={shown} onNear={() => setShown(shown + ROWS_AT_ONCE)} />}
          </div>
          <div className="group trash-all">
            <Action
              danger
              label={tr("清空回收站")}
              sub={tr("永久删除回收站中的全部事项，无法恢复。")}
              icon={<Icon of={Trash2} size={20} />}
              onClick={() => void emptyAll()}
            />
          </div>
        </>
      )}
    </div>
  );
}
