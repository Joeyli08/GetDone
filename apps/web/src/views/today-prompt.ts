// 「今日待办」完成时的日期询问 (docs/design/today-date-prompt.md).
// When a task with no due date is completed on the 今日待办 page, ask the user — through a snackbar —
// whether to set its due date to today. Today is the default: only 「暂不修改」 leaves it unset, and a
// dismissal without tapping also sets today.
// Completion time (`done_at`) is recorded as usual and is kept separate from the due date.

import type { Task } from "../api/types/Task";
import { useCallback } from "react";
import { useLocation } from "wouter";
import { isoDate } from "../domain/dates";
import { rescheduled } from "../domain/reschedule";
import { useCommit, useSession } from "../session";
import { useFeedback } from "../ui/feedback";
import { tr } from "../i18n";

/** The page a task can be completed on for the prompt to apply. */
export const TODAY_PATH = "/today";

/** Whether completing `task` on `page` should ask about the date.
 * Pure so it can be unit-tested. A task qualifies when it is on 今日待办, is being completed (caller
 * passes an open task), and had no due date and no relative due (`due_after`) — i.e. no deadline at all. */
export function askableOnComplete(task: Task, page: string): boolean {
  if (page !== TODAY_PATH) return false;
  if (task.done_at !== null) return false;
  if (task.paused) return false;
  // A repeat's completion rolls it to the next occurrence rather than simply ending it.
  if (task.due?.repeat) return false;
  // No deadline: neither a fixed due date nor a relative one counted from prerequisites.
  return task.due === null && task.due_after === undefined;
}

/** The tasks from a batch that qualify for the date prompt. */
export function askableBatch(tasks: readonly Task[], page: string): Task[] {
  return page === TODAY_PATH ? tasks.filter((t) => askableOnComplete(t, page)) : [];
}

export interface TodayDatePrompt {
  /** Whether the current page is 今日待办. */
  onToday: boolean;
  /** Ask for one task just completed on 今日待办. Returns whether a prompt was shown. */
  askOne(task: Task): boolean;
  /** Ask for a batch of just-completed tasks on 今日待办. Returns whether a prompt was shown. */
  askBatch(tasks: Task[]): boolean;
}

/** Wires the date prompt to the app's commit and snackbar. */
export function useTodayDatePrompt(): TodayDatePrompt {
  const [location] = useLocation();
  const { store } = useSession();
  const commit = useCommit();
  const { snack } = useFeedback();

  /** Sets the due date of `tasks` to today, without a time, as one change. Re-reads each task so a
   * task done or edited elsewhere meanwhile is left alone. */
  const setToday = useCallback(
    (tasks: Task[]) => {
      const today = isoDate(new Date());
      const b = store.getView().board;
      const ops = tasks.flatMap((was) => {
        const t = b.task(was.id);
        if (!t) return [];
        const op = rescheduled(b, t, today);
        return op ? [op] : [];
      });
      if (ops.length) commit(ops);
    },
    [store, commit],
  );

  const askOne = useCallback(
    (task: Task) => {
      if (!askableOnComplete(task, location)) return false;
      snack({
        text: tr("是否将任务日期修改为今天？"),
        actions: [
          { label: tr("暂不修改"), onAction: () => {} },
          { label: tr("修改为今天"), primary: true, onAction: () => setToday([task]) },
        ],
        onDismiss: () => setToday([task]),
      });
      return true;
    },
    [location, snack, setToday],
  );

  const askBatch = useCallback(
    (tasks: Task[]) => {
      const askable = askableBatch(tasks, location);
      if (!askable.length) return false;
      snack({
        text: tr("是否将这 {{count}} 项的日期都修改为今天？", { count: askable.length }),
        actions: [
          { label: tr("暂不修改"), onAction: () => {} },
          { label: tr("全部修改为今天"), primary: true, onAction: () => setToday(askable) },
        ],
        onDismiss: () => setToday(askable),
      });
      return true;
    },
    [location, snack, setToday],
  );

  return { onToday: location === TODAY_PATH, askOne, askBatch };
}
