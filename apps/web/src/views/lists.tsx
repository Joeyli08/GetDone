// The bodies of the main pages: what is next, what is done, a folder (the root too), search results.

import { ArrowDown, ArrowUp, ChevronsDownUp, Folders, type LucideIcon } from "lucide-react";
import { Fragment, type ReactNode, lazy, Suspense, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useLocation } from "wouter";
import type { Folder } from "../api/types/Folder";
import type { Op } from "../api/types/Op";
import type { FolderId } from "../api/types/FolderId";
import type { AiJob } from "../api/types/AiJob";
import type { Task } from "../api/types/Task";
import type { TaskId } from "../api/types/TaskId";
import { type Board, keptEnded, makes } from "../domain/board";
import { finds, names, searching } from "../domain/tags";
import { completionKey } from "../domain/apply";
import { nextMoves } from "../domain/reorder";
import { type DoneOn, doneByDay, doneInOrder, endedByDay } from "../domain/calendar";
import { day, dueKind, formatDay, isoDate, monthTitle, upperFirst } from "../domain/dates";
import { useAiOn, useCommit, usePrefs, useView } from "../session";
import { useChainOn } from "../prefs";
import { widgetLabel } from "../desktop";
import { useKeptOn } from "../kept";
import { ALL, type NextFilter, endedIn, listedIn, madeWithin, narrows, readyIn, setFilter, useFilter, useWithin } from "../next-filter";
import { Fold, FoldTitle } from "../ui/fold";
import { Box, Select, Seg } from "../ui/controls";
import { type PluginPageOf, usePluginViews } from "../plugins/here";
import { Tip, useFeedback } from "../ui/feedback";
import { Icon, List, Workflow } from "../ui/icons";
import { useNear, useWide } from "../ui/hooks";
import { useTaskActions } from "./actions";
import { useOpenAttachment } from "./attachments";
import { rankBy, useBadgeSorts } from "./badge-sort";
import { BatchButton, useChoice, useListed } from "./batch";
import { Chain, goesOn, useChains } from "./chain";
import { type DueGroup, type FolderGroup, setGroupClosed, useClosedGroups } from "./closed-groups";
import { moved, nearest, useIntoDrag, useRowDrag } from "./drag";
import { usePlaceFolder } from "./FolderMenu";
import { setListDir, useListDir } from "./list-dir";
import { useMarking, useMarks, useReturning } from "./marks";
import { type FolderView, folderUrl, pluginViewKey, useFolderView, useSelection, useShowing } from "./nav";
import { said } from "./plugin-switches";
import { JobRows } from "./jobs";
import { foldAway, setFolderOpen, useOpenFolders } from "./open-folders";
import { FolderRow, RailList, TaskRow, TimeDoneRow } from "./rows";
import { tr } from "../i18n";
import { PluginPanels } from "./PluginPanels";
import { EmptyArt } from "../ui/theme-art";

const GROUPS: [DueGroup, string, string][] = [
  ["overdue", tr("已逾期"), "overdue"],
  ["today", tr("今天"), "today"],
  ["week", tr("7 天内"), ""],
  ["later", tr("以后"), ""],
  ["none", tr("无任务时间"), ""],
];

const BY_FOLDER = "getdone.nextByFolder";

/** Whether “待办” is grouped by folder rather than by when due, as picked on this device; not in a
 * desktop widget, which has no such choice. */
function useByFolder(): [boolean, (on: boolean) => void] {
  const [on, keep] = useKeptOn(BY_FOLDER);
  return [on && widgetLabel === null, keep];
}

/** The button in “待办”'s title row grouping it by folder, pressed while it does. */
export function ByFolderButton() {
  const [on, set] = useByFolder();
  return (
    <Tip label={tr("按列表分组")}>
      <button type="button" className="icon-btn" aria-pressed={on} onClick={() => set(!on)}>
        <Icon of={Folders} />
      </button>
    </Tip>
  );
}

/** “待办”'s 批量操作, when there is something to choose. */
export function NextBatchButton() {
  const { board } = useView();
  const filter = useFilter(board, "next");
  return readyIn(board, filter).length > 0 && <BatchButton />;
}

/** `tasks`, in their order, by folder: in the order of the folder tree, those others share with the user
 * last; those of plugins' folders out of the folder tree too. */
function inFolders(board: Board, tasks: Task[]): [FolderGroup, string, string, Task[]][] {
  const of = new Map<FolderId | null, Task[]>();
  for (const t of tasks) of.set(t.folder_id, [...(of.get(t.folder_id) ?? []), t]);
  return board.everyFolder().filter((f) => of.has(f)).map((f) => [`folder:${f ?? "root"}`, board.place(f), "", of.get(f)!]);
}

const drawers = new Set<(id: TaskId) => void>();

/** Draws the rows of “待办” down to task `id`'s, to be brought into sight: the rest of a long list is drawn as it
 * is scrolled to. */
export const drawDownTo = (id: TaskId) => drawers.forEach((draw) => draw(id));

/** Tasks that can be done now, grouped by when they are due, or by folder. */
export function NextBody({ now }: { now: Date }) {
  const { board } = useView();
  const { linger, was, leaving } = useMarks();
  const prefs = usePrefs();
  const { selected } = useSelection();
  const actions = useTaskActions();
  const filter = useFilter(board, "next");
  // In a desktop widget, by when they are due too.
  const within = useWithin(board.me);
  const choice = useChoice();
  // A repeating task's next time once its time just done has gone, which meanwhile is where it was.
  const ready = readyIn(board, filter).filter(madeWithin(board, within, now)).filter((t) => choice.on || !was.has(t.id));
  // Not while tasks are being chosen, which those done are not among.
  const lingering = choice.on ? [] : [...linger.keys()].map((id) => was.get(id) ?? board.task(id)).filter((t): t is Task => !!t && t.done_at !== null);
  // Those ended staying in place while their chains go on, as in a folder (docs/ui/settings.md), and of them
  // and those just ended those folding away now; a repeating task's time just done goes as it came.
  const keepChains = prefs.keep_chains === true && !choice.on;
  const ended = [...lingering.filter((t) => !was.has(t.id)), ...(keepChains ? endedIn(board, filter).filter((t) => !linger.has(t.id) && madeWithin(board, within, now)(t)) : [])];
  const kept = keptEnded(board, 0, keepChains, new Set(linger.keys()), leaving)(ended);
  const staying = ended.filter((t) => kept.shown.has(t.id) && !linger.has(t.id));
  // The deadline of a task after it that it is to make (docs/design/dates.md#后续的截止); one lingering, as
  // it was listed by; one staying, as before it ended.
  const by = (t: Task) => (t.done_at === null ? board.dueBy().get(t.id) : linger.has(t.id) ? linger.get(t.id) : board.endedBy().get(t.id));
  const [byFolder] = useByFolder();
  const closed = useClosedGroups(board.me);
  const chains = useChains(board);
  const listed = board.byDue([...ready, ...lingering, ...staying], (t) => by(t) ?? t);
  const kind = (t: Task): DueGroup => {
    const s = by(t);
    const due = s ? makes(s) : t.due;
    return due ? dueKind(due, now) : "none";
  };
  const doneToday = useDoneToday(now, filter, byFolder || choice.on, new Set(staying.map((t) => t.id)));
  const groups = byFolder
    ? inFolders(board, listed)
    : GROUPS.map(([g, label, cls]): [DueGroup, string, string, Task[]] => [g, label, cls, listed.filter((t) => kind(t) === g)]).filter(([g, , , tasks]) => tasks.length > 0 || (g === "today" && doneToday.done.length > 0));
  const empty = !groups.some(([, , , tasks]) => tasks.length > 0);
  // Drawn so far: the groups, with their rows, up to `shown` of them in all.
  const [shown, setShown] = useState(ROWS_AT_ONCE);
  const [todayShown, setTodayShown] = useState(ROWS_AT_ONCE);
  const drawn: [(typeof groups)[number], Task[]][] = [];
  let left = shown;
  for (const group of groups) {
    if (left <= 0) break;
    const rows = closed.has(group[0]) ? group[3] : group[3].slice(0, left);
    if (!closed.has(group[0])) left -= rows.length;
    drawn.push([group, rows]);
  }
  const more = drawn.length < groups.length || drawn.some(([group, rows]) => rows.length < group[3].length);
  const unfolded = groups.flatMap(([g, , , tasks]) => (closed.has(g) ? [] : tasks));
  // Chosen all, or a group at once (docs/ui/batch.md), as unfolded, drawn yet or not.
  useListed(unfolded);
  useEffect(() => {
    const draw = (id: TaskId) => {
      const at = unfolded.findIndex((t) => t.id === id);
      if (at >= shown) flushSync(() => setShown(at + ROWS_AT_ONCE));
    };
    drawers.add(draw);
    return () => void drawers.delete(draw);
  });
  // Every job not done yet, wherever it was submitted; none while AI organizing is off.
  const aiOn = useAiOn();
  const jobs = aiOn ? board.snapshot.ai_jobs : [];
  const none = within === undefined ? undefined : within === 7 ? tr("7 天内暂无要截止的可做事项") : tr("今天暂无要截止的可做事项");
  return (
    <>
      {within === undefined && <PluginPanels at="next" view={{ byFolder }} />}
      {jobs.length > 0 && (
        <section>
          <h2 className="group-title">{tr("AI 整理")}</h2>
          <div className="group">
            <JobRows jobs={jobs} board={board} path />
          </div>
        </section>
      )}
      {empty && !jobs.length && !narrows(filter) && (
        <p className="empty">
          <EmptyArt />
          {none ?? tr("暂无可做的事项。可在列表中添加。")}
        </p>
      )}
      {empty && narrows(filter) && (
        <div className="empty">
          <EmptyArt />
          <p>{none ?? (filter.tags.length || filter.except_tags.length || filter.badges || filter.except_badges ? tr("暂无符合筛选的可做事项") : tr("这些列表中暂无可做的事项"))}</p>
          <button className="text-btn" onClick={() => setFilter(board.me, "next", { ...ALL, badges: undefined, except_badges: undefined })}>
            {tr("查看全部")}
          </button>
        </div>
      )}
      {drawn.map(([[g, label, cls, tasks], rows]) => {
        const open = !closed.has(g);
        return (
          <section key={g}>
            {choice.on ? (
              <GroupChoice label={label} className={cls} tasks={tasks} open={open} onOpen={() => setGroupClosed(board.me, g, false)} />
            ) : (
              <FoldTitle label={label} className={cls} open={open} count={tr("{{count}} 项", { count: tasks.filter((t) => t.done_at === null).length })} onToggle={() => setGroupClosed(board.me, g, open)} />
            )}
            <Fold open={open}>
              <NextGroup listed={listed} tasks={rows} by={(t) => by(t) ?? t}>
                {rows.map((t) => {
                  const follows = t.done_at === null && board.after(t).some((a) => a.done_at === null && goesOn(board)(a));
                  const unfolded = follows && chains.open.has(t.id);
                  return (
                    <Fragment key={t.id}>
                      <TaskRow
                        task={t}
                        board={board}
                        now={now}
                        path
                        underFolder={byFolder}
                        step
                        // Not in a desktop widget, which keeps to its view; nor one done a moment ago, lingering.
                        batchable={widgetLabel === null && t.done_at === null}
                        dueBy={by(t)}
                        leaving={t.done_at !== null && (was.has(t.id) ? leaving.has(t.id) : kept.folding.has(t.id))}
                        selected={selected === t.id}
                        chain={follows ? { open: unfolded, toggle: () => chains.toggle(t) } : undefined}
                        actions={actions}
                      />
                      <Fold open={unfolded}>
                        <Chain task={t} board={board} now={now} selected={selected} actions={actions} off={choice.on} />
                      </Fold>
                    </Fragment>
                  );
                })}
              </NextGroup>
              {g === "today" && rows.length === tasks.length && doneToday.done.length > 0 && (
                <DoneFold label={tr("今天已完成 {{count}} 项", { count: doneToday.done.length })} open={doneToday.open} onToggle={() => doneToday.setOpen(!doneToday.open)}>
                  {doneToday.done.slice(0, todayShown).map((d) =>
                    d.record ? (
                      <TimeDoneRow key={`record ${completionKey(d.record)}`} task={d.task} record={d.record} actions={actions} />
                    ) : (
                      <TaskRow key={d.task.id} task={d.task} board={board} now={now} path selected={selected === d.task.id} actions={actions} />
                    ),
                  )}
                  {doneToday.done.length > todayShown && <More key={todayShown} onNear={() => setTodayShown(todayShown + ROWS_AT_ONCE)} />}
                </DoneFold>
              )}
            </Fold>
          </section>
        );
      })}
      {more && <More key={shown} onNear={() => setShown(shown + ROWS_AT_ONCE)} />}
    </>
  );
}

/** What was done `now`'s day that “待办” lists below “今天”, of what `filter` lets through, folded away unless
 * opened on this device (docs/design.md#待办): as the calendar has it, but for what still lingers where it
 * was, and those ended `staying` there, the earlier times of one repeating aside; none when `off`. */
export function useDoneToday(now: Date, filter: NextFilter, off: boolean, staying: ReadonlySet<TaskId>) {
  const { board } = useView();
  const { linger } = useMarks();
  const [open, setOpen] = useKeptOn("getdone.todayDoneOpen");
  const listed = listedIn(board, filter);
  const keep = (t: Task) => board.mine(t) && board.shows(t.folder_id, "next") && listed(t);
  const today = off ? [] : (doneByDay(board, keep).get(isoDate(now)) ?? []);
  // Just reopened, still on today a moment, folding away.
  const back = useReturning((t) => !off && keep(t) && isoDate(new Date(t.done_at!)) === isoDate(now));
  return { done: doneInOrder(board, [...today.filter((d) => !linger.has(d.task.id) && !(staying.has(d.task.id) && !d.record)), ...back.map((task) => ({ task }))]), open, setOpen };
}

/** Completed tasks in a box of their own, under a foldable title like the date groups in “已完成”. */
export function DoneFold({ label, open, instant, onToggle, children }: { label: string; open: boolean; instant?: boolean; onToggle(): void; children: ReactNode }) {
  return (
    <section className="done-fold">
      <FoldTitle label={label} open={open} onToggle={onToggle} />
      <Fold open={open} instant={instant}>
        <div className="group tasks">{children}</div>
      </Fold>
    </section>
  );
}

/** A group's title while tasks are being chosen: choosing all of its `tasks`, unfolded first, or letting
 * them go. */
function GroupChoice({ label, className, tasks, open, onOpen }: { label: string; className: string; tasks: Task[]; open: boolean; onOpen(): void }) {
  const choice = useChoice();
  const ids = tasks.map((t) => t.id);
  const chosen = ids.filter((id) => choice.has(id)).length;
  const choose = () => {
    if (!open) onOpen();
    choice.group(ids);
  };
  return (
    <h2 className={`group-title ${className}`}>
      <button className="fold-title" aria-pressed={chosen === ids.length} onClick={choose}>
        {label}
        <Box checked={chosen === ids.length ? true : chosen > 0 && "mixed"} />
      </button>
    </h2>
  );
}

/** What a folder holds to list: its pending tasks in dependency order and its sort, or a plugin's here,
 * with those ended kept in place among them, those of them folding away now, and the rest ended. */
function useHeld() {
  const { board } = useView();
  const { linger, was, leaving } = useMarks();
  const prefs = usePrefs();
  const kept = keptEnded(board, prefs.keep_done ?? 0, prefs.keep_chains === true, new Set(linger.keys()), leaving);
  const sortedBy = useBadgeSorts();
  const dirs = useListDir();
  return (folder: FolderId | null) => {
    const finished = board.ended(folder);
    const { shown, folding } = kept(finished);
    const plugin = sortedBy(folder);
    // A repeating task's time just done stays where it was until its next time comes in its place: in order as
    // it was before then, by the deadline it went by, shown done.
    const done = (t: Task) => (!leaving.has(t.id) && was.get(t.id)) || undefined;
    const before = (t: Task) => {
      const d = done(t);
      const by = linger.get(t.id);
      return d ? { ...d, done_at: null, ...(by && { due: makes(by) }) } : t;
    };
    const open = board
      .order(
        board
          .contents(folder)
          .filter((t) => t.done_at === null || shown.has(t.id))
          .map(before),
        (t) => t.done_at === null,
        board.sortBy(folder),
        plugin && rankBy(board, plugin),
        dirs(folder),
      )
      .map((t) => done(t) ?? t);
    return { open, folding, done: finished.filter((t) => !shown.has(t.id)) };
  };
}

type Holding = { folders: Folder[]; open: Task[]; folding: Set<TaskId>; jobs: AiJob[] };
type Unfolding = ReturnType<typeof useUnfolding>;

/** Which folders are unfolded in place here, and what a folder unfolds to: its folders, its AI jobs and
 * its pending tasks, or nothing when it holds none of them (docs/ui.md#布局). */
function useUnfolding(held: ReturnType<typeof useHeld>) {
  const { board } = useView();
  const aiOn = useAiOn();
  const opened = useOpenFolders(board.me);
  const holds = (f: FolderId): Holding | null => {
    const { open, folding } = held(f);
    const folders = board.subfolders(f);
    const jobs = aiOn ? board.snapshot.ai_jobs.filter((j) => j.folder_id === f) : [];
    return folders.length + open.length + jobs.length > 0 ? { folders, open, folding, jobs } : null;
  };
  /** The tasks unfolded under `folders` that can be chosen, in order: not those of folders shared with
   * the user only to view. */
  const choosableUnder = (folders: Folder[]): Task[] =>
    folders.flatMap((f) => {
      const u = opened.has(f.id) ? holds(f.id) : null;
      return u ? [...choosableUnder(u.folders), ...(board.editable(f.id) ? u.open : [])] : [];
    });
  return { opened, holds, choosableUnder };
}

/** The arrow beside a folder's “事项” title: down lists its tasks earliest first, up latest first
 * (views/list-dir.ts, docs/ui.md#交互细节). */
function SortDirButton({ folder }: { folder: FolderId | null }) {
  const { board } = useView();
  const desc = useListDir()(folder);
  return (
    <button
      type="button"
      className="sort-dir"
      aria-label={desc ? tr("时间从后到前") : tr("时间从前到后")}
      aria-pressed={desc}
      onClick={() => setListDir(board.me, folder, !desc)}
    >
      <Icon of={desc ? ArrowUp : ArrowDown} size={16} width={3} />
    </button>
  );
}

/** A folder's subfolders and tasks. The root is the default list: it only holds the tasks put right in
 * it, not the user's lists, which the drawer and sidebar list. */
export function FolderBody({ folder, now }: { folder: FolderId | null; now: Date }) {
  const { board } = useView();
  const marking = useMarking();
  const [showing, revealed] = useShowing(board, folder);
  const { selected } = useSelection();
  const actions = useTaskActions();
  const [doneOpen, setDoneOpen] = useState(false);
  const [openShown, setOpenShown] = useState(ROWS_AT_ONCE);
  const [doneShown, setDoneShown] = useState(ROWS_AT_ONCE);
  const subs = folder === null ? [] : board.subfolders(folder);
  const held = useHeld();
  const { open, folding, done } = held(folder);
  // Just reopened here, still shown a moment among those done, where its time done puts it.
  const back = useReturning((t) => t.folder_id === folder);
  const ended = [...back, ...done].sort((a, b) => b.done_at! - a.done_at!);
  const unfolding = useUnfolding(held);
  const { opened, holds, choosableUnder } = unfolding;
  // A task to show here: in the middle, flashing, out of the folded completed ones if it is one of them.
  if (showing && !doneOpen && done.some((t) => t.id === showing.id)) setDoneOpen(true);
  const show = showing?.id;
  useEffect(() => {
    if (!show) return;
    document.querySelector(`[data-task="${show}"]`)?.scrollIntoView({ block: "center" });
    marking.flash([show]);
    revealed();
  }, [show, marking, revealed]);
  const aiOn = useAiOn();
  const jobs = aiOn ? board.snapshot.ai_jobs.filter((j) => j.folder_id === folder) : [];
  // On a computer, the folders others share are in the sidebar.
  const wide = useWide();
  const theirs = folder === null && !wide ? board.sharedWithMe() : [];
  useListed([...choosableUnder(subs), ...choosableUnder(theirs), ...open, ...(doneOpen ? ended : [])]);
  const listed = [...subs, ...theirs];
  const unfolded = listed.some((f) => opened.has(f.id) && holds(f.id));
  const inside = (folders: Folder[]): FolderId[] => folders.flatMap((f) => [f.id, ...inside(board.subfolders(f.id))]);
  return (
    <>
      <PluginPanels at="folder" folder={folder} />
      {subs.length > 0 && (
        <>
          <h2 className="group-title">
            <span>{tr("列表")}</span>
            {unfolded && (
              <Tip label={tr("全部收起")}>
                <button className="icon-btn fold-all" onClick={() => foldAway(board.me, inside(listed))}>
                  <Icon of={ChevronsDownUp} size={16} />
                </button>
              </Tip>
            )}
          </h2>
          <FolderList folder={folder} folders={subs} depth={0} now={now} unfolding={unfolding} />
        </>
      )}
      {theirs.length > 0 && (
        <>
          <h2 className="group-title">{tr("共享给我")}</h2>
          <div className="group folder-list">
            {theirs.map((f) => (
              <FolderItem key={f.id} folder={f} depth={0} now={now} unfolding={unfolding} />
            ))}
          </div>
        </>
      )}
      {open.length + ended.length + jobs.length > 0 ? (
        <>
          <h2 className="group-title">
            <span>{tr("事项")}</span>
            {open.length > 0 && <SortDirButton folder={folder} />}
          </h2>
          {(jobs.length > 0 || open.length > 0) && (
            <div className="group tasks">
              {jobs.length > 0 && <JobRows jobs={jobs} board={board} />}
              {open.length > 0 && <RailList tasks={open.slice(0, openShown)} folding={folding} board={board} now={now} selected={selected} actions={actions} />}
              {open.length > openShown && <More key={openShown} onNear={() => setOpenShown(openShown + ROWS_AT_ONCE)} />}
            </div>
          )}
          {ended.length > 0 && (
            <DoneFold label={tr("已完成 {{count}} 项", { count: done.length })} open={doneOpen} instant={showing !== null} onToggle={() => setDoneOpen(!doneOpen)}>
              {ended.slice(0, doneShown).map((t) => (
                <TaskRow key={t.id} task={t} board={board} now={now} batchable selected={selected === t.id} actions={actions} />
              ))}
              {ended.length > doneShown && <More key={doneShown} onNear={() => setDoneShown(doneShown + ROWS_AT_ONCE)} />}
            </DoneFold>
          )}
        </>
      ) : (
        subs.length === 0 && (
          <p className="empty">
            <EmptyArt />
            {board.editable(folder) ? tr("暂无事项。可在下方输入。") : tr("暂无事项")}
          </p>
        )
      )}
    </>
  );
}

/** The folders in `folder`, `depth` levels in, which can be dragged into another order or into one
 * another unless it is shared with the user only to view. */
function FolderList({ folder, folders, depth, now, unfolding }: { folder: FolderId | null; folders: Folder[]; depth: number; now: Date; unfolding: Unfolding }) {
  const { board } = useView();
  const place = usePlaceFolder();
  const list = useRef<HTMLDivElement>(null);
  useRowDrag(list, ".folder-row", {
    places: (from) => folders.map((_, at) => ({ at, rows: () => moved(folders.length, from, at) })),
    drop: (from, to) => place(folders[from].id, folder, folders.filter((_, i) => i !== from)[to]?.id ?? null),
    canInto: (from, into) => into !== folder && board.canMove(folders[from].id, into),
    into: (from, into) => place(folders[from].id, into, null),
    off: !board.editable(folder),
  });
  return (
    <div className={`${depth === 0 ? "group " : ""}reorderable folder-list`} ref={list}>
      {folders.map((f) => (
        <FolderItem key={f.id} folder={f} depth={depth} now={now} unfolding={unfolding} />
      ))}
    </div>
  );
}

/** Folder `folder`'s row, and under it what it holds, unfolded in place while it is (docs/ui.md#布局). */
function FolderItem({ folder, depth, now, unfolding }: { folder: Folder; depth: number; now: Date; unfolding: Unfolding }) {
  const { board } = useView();
  const [, navigate] = useLocation();
  const holding = unfolding.holds(folder.id);
  const open = holding !== null && unfolding.opened.has(folder.id);
  return (
    <>
      <FolderRow
        folder={folder}
        board={board}
        depth={depth}
        unfold={holding && { open, toggle: () => setFolderOpen(board.me, folder.id, !open) }}
        onOpen={() => navigate(folderUrl(folder.id))}
      />
      {holding && (
        <Fold open={open}>
          <Unfolded folder={folder.id} holding={holding} depth={depth + 1} now={now} unfolding={unfolding} />
        </Fold>
      )}
    </>
  );
}

/** What folder `folder` holds, `depth` levels in: its folders, then its AI jobs and its pending tasks,
 * which stand where a folder's glyph does at that depth. */
function Unfolded({ folder, holding, depth, now, unfolding }: { folder: FolderId; holding: Holding; depth: number; now: Date; unfolding: Unfolding }) {
  const { board } = useView();
  const { selected } = useSelection();
  const actions = useTaskActions();
  const indent = 12 + 16 * depth;
  return (
    <div className="unfolded" style={{ "--indent": `${indent}px` }}>
      {holding.folders.length > 0 && <FolderList folder={folder} folders={holding.folders} depth={depth} now={now} unfolding={unfolding} />}
      {holding.jobs.length > 0 && <JobRows jobs={holding.jobs} board={board} />}
      {holding.open.length > 0 && <RailList tasks={holding.open} folding={holding.folding} board={board} now={now} selected={selected} actions={actions} unfolded={{ folder, indent }} />}
    </div>
  );
}

/** How folder `folder` shows here: as chosen, but as a list for a plugin's view not here now or not for it. */
export function useShownView(folder: FolderId | null): "list" | "graph" | PluginPageOf {
  const [view] = useFolderView();
  const [chainOn] = useChainOn();
  const views = usePluginViews(folder);
  if (view === "list" || (view === "graph" && chainOn)) return view;
  return views.find((v) => pluginViewKey(v.plugin.id, v.page.id) === view) ?? "list";
}

/** The switch between the views of `folder`: on a phone a select, once plugins add views to the two. */
export function FolderViewSeg({ folder }: { folder: FolderId | null }) {
  const [, setView] = useFolderView();
  const [chainOn] = useChainOn();
  const shown = useShownView(folder);
  const views = usePluginViews(folder);
  const wide = useWide();
  const value = typeof shown === "string" ? shown : pluginViewKey(shown.plugin.id, shown.page.id);
  const plugins = views.map((v): [FolderView, string] => [pluginViewKey(v.plugin.id, v.page.id), said(v.page.title)]);
  if (!chainOn && !plugins.length) return null;
  const items: [FolderView, string][] = [["list", tr("列表")], ...(chainOn ? [["graph", tr("关系图")] as [FolderView, string]] : []), ...plugins];
  if (!wide && plugins.length) return <Select label={tr("视图")} items={items} value={value} onChange={setView} />;
  return <Seg label={tr("视图")} items={items.map(([key, label]) => [key, label, key === "list" ? List : key === "graph" ? Workflow : undefined]) as [FolderView, string, LucideIcon][]} value={value} onChange={setView} />;
}

// The graph pulls in React Flow and ELK, so it loads when first shown.
const Graph = lazy(() => import("./Graph"));

export function FolderGraph(props: { folder: FolderId | null; across: boolean; now: Date }) {
  return (
    <Suspense fallback={<div className="graph-area" />}>
      <Graph key={props.folder ?? "root"} {...props} />
    </Suspense>
  );
}

/** `tasks`, a group of rows the app orders, which drag into a folder of the sidebar where there is one. */
/** Whether `t` may be dragged into `folder` in the sidebar: not out of a plugin's folder out of the folder tree,
 * which keeps what is in it. */
const movesInto = (board: Board, t: Task, folder: FolderId | null) => folder !== t.folder_id && board.editable(t.folder_id) && board.shows(t.folder_id, "tree") && board.editable(folder);

function IntoGroup({ tasks, children }: { tasks: Task[]; children: ReactNode }) {
  const { board } = useView();
  const actions = useTaskActions();
  const choice = useChoice();
  const sidebar = useWide();
  const list = useRef<HTMLDivElement>(null);
  useIntoDrag(list, ".row.task", {
    off: !sidebar || choice.on,
    noHold: true,
    canInto: (from, folder) => movesInto(board, tasks[from], folder),
    into: (from, folder) => actions.move(tasks[from], folder),
  });
  return (
    <div className="group tasks" ref={list}>
      {children}
    </div>
  );
}

/** A group of “待办”, `tasks` of `listed` as it lists them by `by` (`Board.byDue`): those due at once can be dragged
 * into the user's own order there, and on a computer any into a folder in the sidebar (docs/ui/drag.md). */
function NextGroup({ listed, tasks, by, children }: { listed: Task[]; tasks: Task[]; by: (t: Task) => Task; children: ReactNode }) {
  const { board } = useView();
  const actions = useTaskActions();
  const choice = useChoice();
  const sidebar = useWide();
  const commit = useCommit();
  const { snack } = useFeedback();
  const list = useRef<HTMLDivElement>(null);
  useRowDrag(list, ".row.task", {
    off: choice.on,
    noHold: true,
    stacked: true,
    places: (from) => nextMoves(board, listed, tasks, from, by),
    drop(from, target) {
      const to = nextMoves(board, listed, tasks, from, by);
      if (target < to[0].at || target > to.at(-1)!.at) return void snack(tr("只能在截止相同的事项之间移动"));
      const place = nearest(to, target);
      if (place.rows().some((r, i) => r !== i)) commit(place.keys().map(({ id, sort_key }): Op => ({ op: "next.order", task: id, sort_key })));
    },
    canInto: (from, folder) => sidebar && movesInto(board, tasks[from], folder),
    into: (from, folder) => actions.move(tasks[from], folder),
  });
  return (
    <div className="group tasks reorderable" ref={list}>
      {children}
    </div>
  );
}

/** How many rows a list draws at first, and more each time its end comes near: thousands at once took
 * seconds on a phone (docs/web.md#长列表). */
export const ROWS_AT_ONCE = 50;

/** The user's ended tasks from every folder and the times repeating ones were done, by the day, the latest
 * first: on each, the tasks, the latest ended first, then the times. */
export function DoneBody({ now }: { now: Date }) {
  const { board } = useView();
  const { selected } = useSelection();
  const actions = useTaskActions();
  const closed = useClosedGroups(board.me);
  const [shown, setShown] = useState(ROWS_AT_ONCE);
  // Just reopened, still on the day it was done a moment, folding away.
  const back = useReturning((t) => board.mine(t) && board.shows(t.folder_id, "tree"));
  const days = withReturned(board, endedByDay(board, (t) => board.mine(t) && board.shows(t.folder_id, "tree")), back);
  // Drawn up to `shown` rows in all, even when one day holds more than a batch.
  const drawn: [string, DoneOn[]][] = [];
  let left = shown;
  for (const [date, items] of days) {
    if (left <= 0) break;
    const take = items.slice(0, left);
    left -= take.length;
    drawn.push([date, take]);
  }
  const total = new Map(days);
  const drawnCount = drawn.reduce((n, [, items]) => n + items.length, 0);
  const allCount = days.reduce((n, [, items]) => n + items.length, 0);
  const months = new Map<string, [string, DoneOn[]][]>();
  for (const [date, items] of drawn) {
    const [year, month] = date.split("-");
    const key = `${year}-${month}`;
    months.set(key, [...(months.get(key) ?? []), [date, items]]);
  }
  // Chosen all, those shown, not the times done (docs/ui/batch.md).
  useListed(drawn.flatMap(([, items]) => items.flatMap((d) => (d.record ? [] : [d.task]))));
  const rows = (items: DoneOn[]) => (
    <IntoGroup tasks={items.map((d) => d.task)}>
      {items.map((d) =>
        d.record ? (
          <TimeDoneRow key={`record ${completionKey(d.record)}`} task={d.task} record={d.record} actions={actions} />
        ) : (
          <TaskRow key={d.task.id} task={d.task} board={board} now={now} path batchable selected={selected === d.task.id} actions={actions} />
        ),
      )}
    </IntoGroup>
  );
  return (
    <>
      <PluginPanels at="done" />
      {!days.length && (
        <p className="empty">
          <EmptyArt />
          {tr("暂无已完成的事项。")}
        </p>
      )}
      {[...months].map(([key, dates]) => {
        const [year, month] = key.split("-");
        const monthKey = `done-month:${key}` as const;
        const monthOpen = !closed.has(monthKey);
        const monthCount = dates.reduce((n, [date]) => n + (total.get(date)?.length ?? 0), 0);
        return (
          <section key={key}>
            <FoldTitle as="h3" label={monthTitle(Number(year), Number(month) - 1)} open={monthOpen} count={tr("{{count}} 项", { count: monthCount })} onToggle={() => setGroupClosed(board.me, monthKey, monthOpen)} />
            <Fold open={monthOpen}>
              {dates.map(([date, items]) => {
                const dayKey = `done-day:${date}` as const;
                const dayOpen = !closed.has(dayKey);
                return (
                  <section key={date}>
                    <FoldTitle as="h4" label={upperFirst(formatDay(day(date).getTime(), now))} open={dayOpen} count={tr("{{count}} 项", { count: total.get(date)?.length ?? items.length })} onToggle={() => setGroupClosed(board.me, dayKey, dayOpen)} />
                    <Fold open={dayOpen}>{rows(items)}</Fold>
                  </section>
                );
              })}
            </Fold>
          </section>
        );
      })}
      {drawnCount < allCount && <More key={shown} onNear={() => setShown(shown + ROWS_AT_ONCE)} />}
    </>
  );
}

/** `days` with the tasks just reopened, each still on the day it was done a moment, in the place its time
 * done gives it, folding away (views/marks.tsx). */
function withReturned(board: Board, days: [string, DoneOn[]][], back: Task[]): [string, DoneOn[]][] {
  if (!back.length) return days;
  const merged = new Map(days);
  for (const t of back) {
    const day = isoDate(new Date(t.done_at!));
    merged.set(day, doneInOrder(board, [...(merged.get(day) ?? []), { task: t }]));
  }
  return [...merged].sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0));
}

/** The end of a list showing only some of what it holds: `onNear` as it comes near the screen.
 * Watches only after a fold's unfolding animation has settled, and checks the row's real position,
 * so opening a fold loads just its first batch instead of pulling in the rest at once. */
export function More({ onNear }: { onNear(): void }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setArmed(true), 400);
    return () => clearTimeout(timer);
  }, []);
  return armed ? <MoreAt onNear={onNear} /> : <div />;
}

function MoreAt({ onNear }: { onNear(): void }) {
  const end = useRef<HTMLDivElement>(null);
  const near = useNear(end);
  useEffect(() => {
    if (!near) return;
    const rect = end.current?.getBoundingClientRect();
    if (rect && rect.top < window.innerHeight + 300) onNear();
  }, [near, onNear]);
  return <div ref={end} />;
}

export function SearchResults({ query, now }: { query: string; now: Date }) {
  const { board } = useView();
  const { selected } = useSelection();
  const actions = useTaskActions();
  const attachment = useOpenAttachment();
  const [shown, setShown] = useState(ROWS_AT_ONCE);
  const q = searching(query);
  const hits = board
    .sort(board.snapshot.tasks.filter((t) => board.shows(t.folder_id, "tree") && finds(q, t, board.attachments(t.id))))
    .sort((a, b) => Number(a.done_at !== null) - Number(b.done_at !== null));
  // Chosen all, the open ones shown (docs/ui/batch.md).
  useListed(hits.slice(0, shown).filter((t) => t.done_at === null));
  if (!hits.length)
    return (
      <p className="empty">
        <EmptyArt />
        {tr("未找到符合“{{v1}}”的事项。", { v1: query.trim() })}
      </p>
    );
  return (
    <>
      <h2 className="group-title">{tr("{{count}} 个结果", { count: hits.length })}</h2>
      <IntoGroup tasks={hits}>
        {hits.slice(0, shown).map((t) => (
          <TaskRow
            key={t.id}
            task={t}
            board={board}
            now={now}
            path
            batchable={t.done_at === null}
            selected={selected === t.id}
            found={{ list: board.attachments(t.id).filter((a) => names(q, a)), open: (a) => attachment.open(a, t.id) }}
            actions={actions}
          />
        ))}
      </IntoGroup>
      {hits.length > shown && <More key={shown} onNear={() => setShown(shown + ROWS_AT_ONCE)} />}
      {attachment.viewer}
    </>
  );
}
