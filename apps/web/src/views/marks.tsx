// Short-lived marks after completing a task: its check pops, it stays in place a moment before
// folding away, and the tasks it unlocked flash.

import { type ReactNode, createContext, useContext, useLayoutEffect, useMemo, useState } from "react";
import type { Task } from "../api/types/Task";
import type { TaskId } from "../api/types/TaskId";
import type { Dated } from "../domain/board";
import { useView } from "../session";
import { pace } from "../theme";

interface Marks {
  /** Ticked, for as long as what ticking does takes. */
  pop: Set<TaskId>;
  /** Each with the deadline of a task after it that it was listed by in “待办” (`Board.dueBy`):
   * once done it has none, and completing it may have fixed or ended those after it. */
  linger: ReadonlyMap<TaskId, Dated | undefined>;
  /** Of those lingering, repeating ones: the time just done, as it was, shown in its place meanwhile, the next
   * time once it has gone (docs/ui.md#交互细节). */
  was: ReadonlyMap<TaskId, Task>;
  /** Lingering, now folding away. */
  leaving: Set<TaskId>;
  /** Being deleted, folding away before the change that takes them out is made. */
  removing: Set<TaskId>;
  /** The next time of a repeating task just done, fading in where it is. */
  fresh: Set<TaskId>;
  flash: Set<TaskId>;
  /** Reopened, on its way back to its list: each as it was done, so that 已完成 still shows it folding away
   * a moment, and its list has it rising in (docs/ui.md#交互细节). */
  returned: ReadonlyMap<TaskId, Task>;
}

interface Marking {
  pop(id: TaskId): void;
  /** `was`: a repeating task's time done, as it was. */
  completed(id: TaskId, unlocked: TaskId[], by: Dated | undefined, was?: Task): void;
  /** Tasks just unlocked, by a repeating task moving on or by several completed at once. */
  flash(ids: TaskId[]): void;
  /** Reopened: `was` it as it was done. */
  returned(was: Task): void;
  /** Takes tasks out of their lists: each folds away where it is, then `done` makes the change. */
  removing(ids: TaskId[], done: () => void): void;
}

const MarksContext = createContext<Marks>({ pop: new Set(), linger: new Map(), was: new Map(), leaving: new Set(), removing: new Set(), fresh: new Set(), flash: new Set(), returned: new Map() });
const MarkingContext = createContext<Marking>(null!);

export const useMarks = () => useContext(MarksContext);
export const useMarking = () => useContext(MarkingContext);

/** The tasks just done that a page lists by `belongs`, still where they were until they fold away: as they
 * are now, or a repeating task's time just done, and whether each is folding away now. */
export function useLingering(belongs: (t: Task) => boolean) {
  const { board } = useView();
  const { linger, was, leaving } = useMarks();
  const tasks = [...linger.keys()]
    .map((id) => was.get(id) ?? board.task(id))
    .filter((t): t is Task => !!t && t.done_at !== null && belongs(t));
  return { tasks, leaving: (t: Task) => leaving.has(t.id) };
}

/** The tasks just reopened, which 已完成 still shows a moment where they were, folding away: each as it was
 * done, of those `belongs` lets through. */
export function useReturning(belongs: (t: Task) => boolean) {
  const { returned } = useMarks();
  return [...returned.values()].filter(belongs);
}

/** How long a task done stays where it was, ticked, before it goes; the reminder card's too. Long enough to
 * see the tick drawn and the title struck through as the sound plays, and to take it in. */
export const LINGER_MS = 1200;
/** As long as `.task.leaving` takes to fade and fold (styles/lists.css). */
const LEAVE_MS = 400;
/** As long as `.task.removing` takes to fade and fold (styles/lists.css). */
const REMOVE_MS = 240;
/** As long as `.task.fresh` takes to fade in (styles/lists.css). */
const FRESH_MS = 200;
/** As long as `.task.returned` takes to fade and fold, and `.task.reopened` to rise in (styles/lists.css). */
const RETURN_MS = 400;
const FLASH_MS = 1700;
/** As long as the longest of what ticking does takes (styles/themes.css), at GetDone's own pace. */
const POP_MS = 700;

export function MarksProvider({ children }: { children: ReactNode }) {
  const { board } = useView();
  const [marks, setMarks] = useState<Marks>({ pop: new Set(), linger: new Map(), was: new Map(), leaving: new Set(), removing: new Set(), fresh: new Set(), flash: new Set(), returned: new Map() });
  const [marking, undone] = useMemo(() => {
    const change = (key: "pop" | "leaving" | "removing" | "fresh" | "flash", ids: TaskId[], add: boolean) =>
      setMarks((m) => {
        const set = new Set(m[key]);
        for (const id of ids) {
          if (add) set.add(id);
          else set.delete(id);
        }
        return { ...m, [key]: set };
      });
    const linger = (id: TaskId, add: boolean, by?: Dated, was?: Task) =>
      setMarks((m) => {
        const linger = new Map(m.linger);
        const times = new Map(m.was);
        if (add) linger.set(id, by);
        else linger.delete(id);
        if (add && was) times.set(id, was);
        else times.delete(id);
        return { ...m, linger, was: times };
      });
    /** The lingering tasks' timers. */
    const timers = new Map<TaskId, ReturnType<typeof setTimeout>[]>();
    /** The ticked tasks' timers: one ticked again keeps its mark the longer, others theirs. */
    const ticks = new Map<TaskId, ReturnType<typeof setTimeout>>();
    const pop = (id: TaskId) => {
      clearTimeout(ticks.get(id));
      change("pop", [id], true);
      ticks.set(id, setTimeout(() => (ticks.delete(id), change("pop", [id], false)), POP_MS * pace()));
    };
    const flash = (ids: TaskId[]) => {
      if (!ids.length) return;
      change("flash", ids, true);
      setTimeout(() => change("flash", ids, false), FLASH_MS);
    };
    /** The tasks on their way out, while they fold away. */
    const taking = new Set<TaskId>();
    /** The reopened tasks' timers. */
    const backs = new Map<TaskId, ReturnType<typeof setTimeout>>();
    const back = (id: TaskId, was?: Task) => {
      clearTimeout(backs.get(id));
      backs.delete(id);
      setMarks((m) => {
        const returned = new Map(m.returned);
        if (was) returned.set(id, was);
        else {
          if (!returned.has(id)) return m;
          returned.delete(id);
        }
        return { ...m, returned };
      });
      if (!was) return;
      backs.set(
        id,
        setTimeout(() => {
          backs.delete(id);
          setMarks((m) => {
            const returned = new Map(m.returned);
            returned.delete(id);
            return { ...m, returned };
          });
        }, RETURN_MS),
      );
    };
    const marking: Marking = {
      pop,
      flash,
      completed(id, unlocked, by, was) {
        pop(id);
        // Completed again after an undo, it starts over.
        for (const t of timers.get(id) ?? []) clearTimeout(t);
        back(id);
        change("leaving", [id], false);
        change("fresh", [id], false);
        linger(id, true, by, was);
        timers.set(id, [
          setTimeout(() => {
            change("leaving", [id], true);
            if (was) change("fresh", [id], true);
          }, LINGER_MS),
          setTimeout(() => (timers.delete(id), linger(id, false), change("leaving", [id], false)), LINGER_MS + LEAVE_MS),
          // In a folder it comes as the time done goes, in “待办” once that has folded away.
          ...(was ? [setTimeout(() => change("fresh", [id], false), LINGER_MS + LEAVE_MS + FRESH_MS)] : []),
        ]);
        flash(unlocked);
      },
      returned: (was) => back(was.id, was),
      removing(ids, done) {
        // One already on its way out is not asked for twice.
        const going = ids.filter((id) => !taking.has(id));
        if (!going.length) return;
        for (const id of going) taking.add(id);
        change("removing", going, true);
        setTimeout(() => {
          for (const id of going) taking.delete(id);
          change("removing", going, false);
          done();
        }, REMOVE_MS * pace());
      },
    };
    const undone = (id: TaskId) => {
      for (const t of timers.get(id) ?? []) clearTimeout(t);
      timers.delete(id);
      back(id);
      linger(id, false);
      change("leaving", [id], false);
      change("fresh", [id], false);
    };
    return [marking, undone] as const;
  }, []);
  // A time just done taken back while it lingers, by its undo, from the history or on another device: the
  // task as it is again.
  useLayoutEffect(() => {
    for (const [id, was] of marks.was) if ((board.task(id)?.completions?.count ?? 0) <= (was.completions?.count ?? 0)) undone(id);
  }, [board, marks.was, undone]);
  return (
    <MarkingContext value={marking}>
      <MarksContext value={marks}>{children}</MarksContext>
    </MarkingContext>
  );
}
