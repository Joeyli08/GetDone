// Settings › Reminders: the tasks that already have reminders, so they can be checked and cleared
// (docs/ui/settings.md).

import { useState } from "react";
import { useLocation } from "wouter";
import type { Task } from "../api/types/Task";
import { fromRemindLabel, remindAtLabel, remindLabel, startRemindLabel } from "../domain/dates";
import { tr } from "../i18n";
import { useView } from "../session";
import { Action } from "../ui/controls";
import { Modal } from "../ui/feedback";
import { useNow } from "../ui/hooks";
import { Bell, Icon, Search } from "../ui/icons";
import { tint } from "../ui/tint";
import { useTaskColor } from "./folder-look";
import { taskIndexUrl } from "./nav";

/** All the reminders set on `t`, in the words the details show. */
function labels(t: Task, now: Date): string[] {
  return [
    ...(t.due?.reminders ?? []).map(remindLabel),
    ...(t.due?.from?.reminders ?? []).map(fromRemindLabel),
    ...(t.start_reminders ?? []).map(startRemindLabel),
    ...(t.remind_at ?? []).map((r) => remindAtLabel(r, now)),
  ];
}

/** The unfinished tasks that have at least one reminder, soonest due first. */
function reminded(board: ReturnType<typeof useView>["board"], now: Date): [Task, string[]][] {
  return board
    .sort(board.snapshot.tasks.filter((t) => t.done_at === null && labels(t, now).length > 0))
    .map((t) => [t, labels(t, now)] as [Task, string[]]);
}

/** The row under the default reminders: how many tasks have reminders, opening their list. */
export function RemindedEntry() {
  const { board } = useView();
  const now = useNow();
  const [open, setOpen] = useState(false);
  const count = reminded(board, now).length;
  return (
    <>
      <div className="group">
        <Action
          label={tr("已设置提醒的事项")}
          sub={tr("查看已经设置了提醒的事项，点一条可修改或取消提醒")}
          value={count > 0 ? tr("{{count}} 项", { count }) : tr("空")}
          icon={<Icon of={Bell} size={20} />}
          onClick={() => setOpen(true)}
        />
      </div>
      {open && <RemindedModal onClose={() => setOpen(false)} />}
    </>
  );
}

/** The tasks that already have reminders, each with the reminders it has; tapping one opens its details. */
function RemindedModal({ onClose }: { onClose(): void }) {
  const { board } = useView();
  const now = useNow();
  const [, navigate] = useLocation();
  const color = useTaskColor();
  const [query, setQuery] = useState("");
  const all = reminded(board, now);
  const q = query.trim().toLowerCase();
  const found = q ? all.filter(([t, ls]) => t.title.toLowerCase().includes(q) || ls.some((l) => l.toLowerCase().includes(q))) : all;
  return (
    <Modal title={tr("已设置提醒的事项")} onClose={onClose}>
      <label className="search">
        <Icon of={Search} size={18} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr("搜索")} autoComplete="off" />
      </label>
      {found.length > 0 ? (
        <div className="group picker">
          {found.slice(0, 100).map(([t, ls]) => (
            <button
              key={t.id}
              className={`row dep ${board.status(t)}`}
              onClick={() => (navigate(taskIndexUrl(t.number)), onClose())}
            >
              <div className="row-inner">
                <span {...tint(`dot ${board.status(t)}`, color(t))} />
                <span className="dep-main">
                  <span className="dep-title">{t.title}</span>
                  <span className="dep-path">{ls.join(tr("、"))}</span>
                  <span className="dep-path">{board.place(t.folder_id)}</span>
                </span>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <p className="empty">{q ? tr("未找到包含“{{v1}}”的事项。", { v1: query.trim() }) : tr("没有已设置提醒的事项。")}</p>
      )}
    </Modal>
  );
}
