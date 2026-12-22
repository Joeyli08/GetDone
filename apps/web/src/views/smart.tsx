// 「星标」和「计划内」两个智能列表：星标是带 ⭐ 标签的未完成任务，计划内是设了截止日期的未完成任务。

import { useMemo } from "react";
import type { Task } from "../api/types/Task";
import type { Board } from "../domain/board";
import { dueKind } from "../domain/dates";
import { STAR } from "../domain/tags";
import { useView } from "../session";
import { Fold, FoldTitle } from "../ui/fold";
import { useTaskActions } from "./actions";
import { useBatch, useListed } from "./batch";
import { setGroupClosed, useClosedGroups } from "./closed-groups";
import { useLingering } from "./marks";
import { useSelection } from "./nav";
import { TaskRow } from "./rows";
import { tr } from "../i18n";

/** Open tasks the user has starred. */
export function starredTasks(board: Board): Task[] {
  return board.byDue(board.snapshot.tasks.filter((t) => t.done_at === null && board.mine(t) && board.shows(t.folder_id, "tree") && !!t.tags?.includes(STAR)), (t) => t);
}

/** Open tasks with a due date, earliest first. */
export function plannedTasks(board: Board): Task[] {
  return board.byDue(board.snapshot.tasks.filter((t) => t.done_at === null && !!t.due && board.mine(t) && board.shows(t.folder_id, "tree")), (t) => t);
}

/** The rows of a smart list: each task as elsewhere, with its folder, choosing and opening as usual. */
export function SmartBody({ tasks, now, empty, leaving }: { tasks: Task[]; now: Date; empty: string; leaving?: (t: Task) => boolean }) {
  const { board } = useView();
  const { selected } = useSelection();
  const actions = useTaskActions();
  const batch = useBatch();
  useListed(tasks.filter((t) => t.done_at === null));
  return (
    <div className="group tasks smart-page">
      {tasks.length ? (
        tasks.map((t) => (
          <TaskRow
            key={t.id}
            task={t}
            board={board}
            now={now}
            path
            batchable={t.done_at === null}
            leaving={t.done_at !== null && !!leaving?.(t)}
            selected={selected === t.id}
            actions={actions}
          />
        ))
      ) : (
        <p className="empty">
          {batch.on ? tr("没有可选择的任务") : empty}
        </p>
      )}
    </div>
  );
}

export function StarredBody({ now }: { now: Date }) {
  const { board } = useView();
  const open = useMemo(() => starredTasks(board), [board]);
  // Just done, they stay where they were a moment to show the tick and its burst, then fold away.
  const { tasks: done, leaving } = useLingering((t) => !!t.tags?.includes(STAR) && board.mine(t) && board.shows(t.folder_id, "tree"));
  const tasks = useMemo(() => board.byDue([...open, ...done], (t) => t), [board, open, done]);
  return <SmartBody tasks={tasks} now={now} leaving={leaving} empty={tr("还没有星标任务。在任务菜单里点“标星”，就会出现在这里。")} />;
}

const GROUPS: [ReturnType<typeof dueKind>, string, string][] = [
  ["overdue", tr("已逾期"), "overdue"],
  ["today", tr("今天"), "today"],
  ["week", tr("7 天内"), ""],
  ["later", tr("以后"), ""],
];

export function PlannedBody({ now }: { now: Date }) {
  const { board } = useView();
  const open = useMemo(() => plannedTasks(board), [board]);
  // Just done, they stay where they were a moment to show the tick and its burst, then fold away.
  const { tasks: done, leaving } = useLingering((t) => !!t.due && board.mine(t) && board.shows(t.folder_id, "tree"));
  const tasks = useMemo(() => board.byDue([...open, ...done], (t) => t), [board, open, done]);
  const closed = useClosedGroups(board.me);
  if (!tasks.length) return <SmartBody tasks={tasks} now={now} leaving={leaving} empty={tr("还没有计划内任务。给任务设置截止日期，就会出现在这里。")} />;
  const groups = GROUPS.map(([kind, label, cls]) => [kind, label, cls, tasks.filter((t) => t.due && dueKind(t.due, now) === kind)] as const).filter(([, , , list]) => list.length > 0);
  return (
    <div className="smart-planned">
      {groups.map(([kind, label, cls, list]) => {
        const group = `planned-${kind}` as const;
        const open = !closed.has(group);
        return (
          <section key={kind}>
            <FoldTitle label={label} className={cls} open={open} count={tr("{{count}} 项", { count: list.length })} onToggle={() => setGroupClosed(board.me, group, open)} />
            <Fold open={open}>
              <SmartBody tasks={list} now={now} leaving={leaving} empty="" />
            </Fold>
          </section>
        );
      })}
    </div>
  );
}
