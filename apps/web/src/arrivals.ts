// Tasks just added, so that the row for one rises in where it comes and stays highlighted a little after
// (views/rows.tsx). Noted where the change is made, in useCommit, and read once by its row as it mounts.

import type { TaskId } from "./api/types/TaskId";

/** As long as `.task.arriving` takes to unfold (styles/lists.css). */
export const ARRIVE_MS = 300;
/** As long as `.task.newly-added` takes to fill, gather into the circle and go (styles/lists.css). */
export const HIGHLIGHT_MS = 500;
/** How long the tasks stay noted: at least through the rise-in, then the highlight. */
const KEEP_MS = ARRIVE_MS * 2 + HIGHLIGHT_MS;

/** The tasks added just now, and when. */
const arrived = new Map<TaskId, number>();

/** Notes the tasks a change has just added, those few added by hand: a whole import's are not drawn
 * rising in one by one. */
export function arrivedTasks(ids: TaskId[]): void {
  if (!ids.length) return;
  const at = performance.now();
  for (const id of ids) arrived.set(id, at);
  setTimeout(() => {
    for (const id of ids) if (arrived.get(id) === at) arrived.delete(id);
  }, KEEP_MS);
}

/** Whether task `id` was added just now, its row to rise in where it comes. */
export function justArrived(id: TaskId): boolean {
  const at = arrived.get(id);
  return at !== undefined && performance.now() - at < ARRIVE_MS * 2;
}

/** Whether task `id` was added just now, its row to stay highlighted so it is easy to spot. */
export function justAdded(id: TaskId): boolean {
  return arrived.has(id);
}
