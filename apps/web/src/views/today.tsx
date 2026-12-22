// 「今日待办」页面：默认列出今天到期的任务，加上用户用 📌 标记加入的任务（含无截止日期的）。
// 右上角发光的灯泡「建议」按钮打开抽屉，展示一批无截止日期的可做任务，供用户选择加入；任务详情里也能快速加入。
// 完成时的日期询问在 actions.ts / batch.tsx 里处理 (docs/design/today-date-prompt.md)。

import { Check as CheckIcon, Lightbulb } from "lucide-react";
import { useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { Task } from "../api/types/Task";
import { completionKey } from "../domain/apply";
import { dueKind, isoDate } from "../domain/dates";
import { PIN } from "../domain/tags";
import { useCommit, useView } from "../session";
import { useTaskActions } from "./actions";
import { useBatch, useListed } from "./batch";
import { useSelection } from "./nav";
import { TaskRow, TimeDoneRow } from "./rows";
import { DoneFold, useDoneToday } from "./lists";
import { useLingering } from "./marks";
import { useFilter, listedIn, readyIn } from "../next-filter";
import { tr } from "../i18n";
import { Icon, Plus, X } from "../ui/icons";
import { useBack } from "../ui/back";
import { RootContext, Tip } from "../ui/feedback";

/** Whether task `t` is one of 今日待办: due today or overdue, or pinned into it. */
function onToday(t: Task, now: Date, today: string): boolean {
  const kind = t.due ? dueKind(t.due, now) : null;
  return kind === "today" || kind === "overdue" || t.due?.date === today || !!t.tags?.includes(PIN);
}

/** Today's tasks: due today (or overdue) plus those pinned into 今日待办, de-duplicated. */
export function useTodayTasks(now: Date): Task[] {
  const { board } = useView();
  const filter = useFilter(board, "next");
  const today = isoDate(now);
  return useMemo(() => {
    const ready = readyIn(board, filter);
    const out: Task[] = [];
    const seen = new Set<string>();
    for (const t of ready) {
      if (onToday(t, now, today) && !seen.has(t.id)) {
        seen.add(t.id);
        out.push(t);
      }
    }
    return board.byDue(out, (t) => t);
  }, [board, filter, now, today]);
}

/** The glowing bulb at the top right of 今日待办, which opens the suggestions drawer. */
export function TodaySuggestButton({ now }: { now: Date }) {
  const { board } = useView();
  const filter = useFilter(board, "next");
  const tasks = useTodayTasks(now);
  const commit = useCommit();
  const root = useContext(RootContext);
  const [open, setOpen] = useState(false);
  const [added, setAdded] = useState<Task[]>([]);
  // Open tasks with no deadline at all, offered by 建议, not already on today's list.
  const suggestions = suggestTasks(board, filter, tasks);
  const close = useCallback(() => {
    setOpen(false);
    setAdded([]);
  }, []);
  useBack("panel", open ? close : null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, [open, close]);
  const add = (t: Task) => {
    if (!commit([{ op: "task.update", id: t.id, tag: [PIN] }])) return;
    setAdded((was) => (was.some((x) => x.id === t.id) ? was : [t, ...was]));
  };
  const drawer = open && root && (
    <div className="suggest-layer">
      <div className="suggest-scrim" onClick={close} />
      <aside className="suggest-drawer" role="dialog" aria-label={tr("建议")} aria-modal="true">
        <header className="suggest-head">
          <h2>
            <span className="suggest-bulb">
              <Icon of={Lightbulb} size={22} />
            </span>
            {tr("建议")}
          </h2>
          <button type="button" className="icon-btn" onClick={close} aria-label={tr("关闭")}>
            <Icon of={X} />
          </button>
        </header>
        <p className="group-note suggest-note">{tr("把没有截止日期的事项加入今日待办")}</p>
        <div className="suggest-list">
          {added.map((t) => (
            <SuggestionRow key={`added ${t.id}`} task={t} folder={t.folder_id ? board.place(t.folder_id) : ""} done />
          ))}
          {suggestions.map((t) => (
            <SuggestionRow key={t.id} task={t} folder={t.folder_id ? board.place(t.folder_id) : ""} onAdd={() => add(t)} />
          ))}
          {!added.length && !suggestions.length && <p className="empty">{tr("没有可加入的事项")}</p>}
        </div>
      </aside>
    </div>
  );
  return (
    <>
      <Tip label={tr("建议")}>
        <button type="button" className="icon-btn today-suggest-btn" aria-label={tr("建议")} aria-expanded={open} onClick={() => setOpen(true)}>
          <span className="bulb-glow">
            <Icon of={Lightbulb} size={22} />
          </span>
        </button>
      </Tip>
      {drawer && createPortal(drawer, root)}
    </>
  );
}

function SuggestionRow({ task, folder, done, onAdd }: { task: Task; folder: string; done?: boolean; onAdd?(): void }) {
  return (
    <button type="button" className={`suggest-row${done ? " added" : ""}`} disabled={done} onClick={onAdd}>
      <span className="folder-main">
        <span>{task.title}</span>
        {folder && <span className="folder-sub">{folder}</span>}
      </span>
      <span className="suggest-add">{done ? <Icon of={CheckIcon} size={18} /> : <Icon of={Plus} size={20} />}</span>
    </button>
  );
}

/** The body of the 今日待办 page. */
export function TodayBody({ now }: { now: Date }) {
  const { board } = useView();
  const { selected } = useSelection();
  const actions = useTaskActions();
  const filter = useFilter(board, "next");
  const open = useTodayTasks(now);
  const today = isoDate(now);
  // Just done, they stay where they were a moment to show the tick and its burst, then fold away.
  const belongs = useCallback(
    (t: Task) => board.mine(t) && board.shows(t.folder_id, "next") && listedIn(board, filter)(t) && onToday(t, now, today),
    [board, filter, now, today],
  );
  const { tasks: done, leaving } = useLingering(belongs);
  const tasks = useMemo(() => board.byDue([...open, ...done], (t) => t), [board, open, done]);
  const completed = useDoneToday(now, filter, false, new Set());
  useListed(open);
  const batch = useBatch();
  const commit = useCommit();

  const remove = (t: Task) => commit([{ op: "task.update", id: t.id, untag: [PIN] }]);

  return (
    <>
      {tasks.length ? (
        <div className="group tasks today-page">
          {tasks.map((t) => (
            <div className="today-row" key={t.id}>
              <TaskRow task={t} board={board} now={now} path batchable={t.done_at === null} leaving={t.done_at !== null && leaving(t)} selected={selected === t.id} actions={actions} />
              {!batch.on && t.done_at === null && t.tags?.includes(PIN) && t.due === null && (
                <button type="button" className="text-btn today-remove" onClick={() => remove(t)}>{tr("移出今日待办")}</button>
              )}
            </div>
          ))}
        </div>
      ) : !completed.done.length ? (
        <p className="empty">{tr("今天没有待办事项")}</p>
      ) : null}
      {completed.done.length > 0 && (
        <DoneFold label={tr("今天已完成 {{count}} 项", { count: completed.done.length })} open={completed.open} onToggle={() => completed.setOpen(!completed.open)}>
          {completed.done.map((d) =>
            d.record ? (
              <TimeDoneRow key={`record ${completionKey(d.record)}`} task={d.task} record={d.record} actions={actions} />
            ) : (
              <TaskRow key={d.task.id} task={d.task} board={board} now={now} path selected={selected === d.task.id} actions={actions} />
            ),
          )}
        </DoneFold>
      )}
    </>
  );
}

/** Open tasks with no due date and no relative due, not pinned, not already on the page. */
function suggestTasks(board: ReturnType<typeof useView>["board"], filter: ReturnType<typeof useFilter>, onPage: Task[]): Task[] {
  const on = new Set(onPage.map((t) => t.id));
  return readyIn(board, filter)
    .filter((t) => !on.has(t.id) && t.due === null && t.due_after === undefined && !t.paused && !t.tags?.includes(PIN))
    .slice(0, 20);
}
