// Rows in lists: tasks, folders, and the folder view's tasks with the dependency rail on the left.

import { ArrowUpRight, CalendarArrowRight, CheckCheck, ChevronDown, ChevronRight, Copy, FolderInput, Check as CheckIcon, type LucideIcon, PanelRightOpen, Pause, Play, RotateCcw, SkipForward, Sparkles, Star, StarOff } from "lucide-react";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { copyText } from "../ui/clipboard";
import { useLocation } from "wouter";
import type { Attachment } from "../api/types/Attachment";
import type { Completion } from "../api/types/Completion";
import type { FolderId } from "../api/types/FolderId";
import type { Op } from "../api/types/Op";
import type { Folder } from "../api/types/Folder";
import type { Task } from "../api/types/Task";
import type { TaskId } from "../api/types/TaskId";
import { type Board, type Dated, makes } from "../domain/board";
import { completionKey } from "../domain/apply";
import { dueAfterLabel, dueKind, dueLabel, formatDueDate, isoDate, upperFirst } from "../domain/dates";
import { readdable } from "../domain/jobs";
import { folderRows, plainRail, railLayout } from "../domain/rail";
import { firstWords } from "../domain/reminders";
import { skippable } from "../domain/repeat";
import { STAR } from "../domain/tags";
import { asShown, moves, sortOp } from "../domain/reorder";
import { inPanel, inWidget } from "../desktop";
import { useAiOn, useCommit, useSession, useUndo, useView } from "../session";
import { Tip, useFeedback } from "../ui/feedback";
import { useNow, useWideWindow } from "../ui/hooks";
import { Box, Check } from "../ui/controls";
import { Clock, Ellipsis, Icon, Inbound, Outbound, Paperclip, Repeat, Trash2 } from "../ui/icons";
import { AttachmentChip } from "../ui/attachment-chip";
import { type MenuItem, OpenMenu, type Rect, useRightClick } from "../ui/menu";
import type { SwipeAction } from "../plugins/api";
import { useBadgeSorts } from "./badge-sort";
import { useChoice } from "./batch";
import { SLOP, inPlace, nearest, useRowDrag } from "./drag";
import { FolderContextMenu } from "./FolderMenu";
import { folderUrl, useFolderView } from "./nav";
import { useMarks } from "./marks";
import { FolderPicker } from "./pickers";
import { useDays } from "./reschedule";
import { useTaskColor } from "./folder-look";
import { tint } from "../ui/tint";
import { pinching, swipeDone, useSwipeAction } from "../ui/swipe";
import { Avatars, FolderName } from "./share";
import { EdgeBadges, TitleBadges, useRowBadges } from "./badges";
import { usePluginMenu } from "./plugin-menus";
import { TagsMeta, useHasStar } from "./tags";
import { useFolderPaths } from "../widget";
import { tr } from "../i18n";
import { useListDir } from "./list-dir";
import { ARRIVE_MS, HIGHLIGHT_MS, justAdded, justArrived } from "../arrivals";
import { textScale } from "../text-scale";
import { pace, useDensity } from "../theme";
import { useChainOn, useRowNotes } from "../prefs";

export interface RowActions {
  open(t: Task): void;
  /** Opens the task's folder and shows it there. */
  reveal(t: Task): void;
  toggle(t: Task): void;
  /** Stops a repeating task so that it is done. */
  endRepeat(t: Task): void;
  /** Takes back the last time a repeating task was done (docs/ui/dialogs.md, 撤销上一次完成). */
  undoLastDone(t: Task): void;
  /** Moves a repeating task on to its next time without counting it done. */
  skip(t: Task): void;
  /** Pauses a repeating task, or takes it up again (docs/design/repeat.md#暂停). */
  pause(t: Task): void;
  resume(t: Task): void;
  /** Puts the star on it, or takes it off (docs/design/tags.md#星标). */
  star(t: Task): void;
  move(t: Task, folder: FolderId | null): void;
  /** Moves its due date to `date`, at `time`, with none for `null` or as it is for none given (docs/ui.md#事项菜单). */
  reschedule(t: Task, date: string, time?: string | null): void;
  /** Copies it right after it, open again (docs/design.md#事项). */
  copy(t: Task): void;
  /** Hands it back to AI add, as a job (docs/ai.md#重新添加). */
  readd(t: Task): void;
  remove(t: Task): void;
  /** Subtasks under it: one level, tickets of their own, never counted as tasks. */
  subtaskAdd(t: Task, title: string): boolean;
  subtaskToggle(t: Task, id: string): void;
  subtaskRename(t: Task, id: string, title: string): boolean;
  subtaskRemove(t: Task, id: string): void;
}

/** How many of the attachments a search found a task's row shows; more are counted. */
const FOUND_SHOWN = 3;

/** `overdue` or `today` for a pending task due then, which is when the date is coloured. */
export function dueClass(t: Task, now: Date): string {
  if (t.done_at !== null || t.paused || !t.due) return "";
  const kind = dueKind(t.due, now);
  return kind === "overdue" || kind === "today" ? kind : "";
}

export function TaskRow({
  task: t,
  board,
  now,
  path,
  underFolder,
  step,
  dueBy,
  dueTimeOnly,
  railX,
  leaving,
  batchable,
  dragHold,
  selected,
  chain,
  theirs,
  found,
  actions,
}: {
  task: Task;
  board: Board;
  now: Date;
  /** Show the folder, in lists that mix folders. */
  path?: boolean;
  /** Under a group titled with its folder, as in “待办” by folder: the folder not written again. */
  underFolder?: boolean;
  /** Show which step it is, in “待办”, which has no rail to show it (docs/design.md#关联进度). */
  step?: boolean;
  /** In “待办”, the deadline of a task after it that it is to make (docs/design/dates.md#后续的截止). */
  dueBy?: Dated;
  dueTimeOnly?: boolean;
  /** Where the check sits on the rail. */
  railX?: number;
  /** Folding away out of its list, completed (docs/ui.md#交互细节). */
  leaving?: boolean;
  /** On a page where tasks can be chosen for [batch operations](docs/ui/batch.md). */
  batchable?: boolean;
  /** A finger's long press is a drag here, which enters choosing as it lifts the row (custom order). */
  dragHold?: boolean;
  selected: boolean;
  /** In “待办”, for an open task with open ones after it: whether they are unfolded under the row
   * (docs/ui/next.md#待办里的后续). */
  chain?: { open: boolean; toggle(): void };
  /** In the calendar's lists, one not the user's to do, drawn fainter (docs/ui/sharing.md). */
  theirs?: boolean;
  /** In a search's results, its attachments whose names have what was looked for, which open from a line
   * of their own (docs/ui/attachments.md#搜索附件). */
  found?: { list: Attachment[]; open(a: Attachment): void };
  actions: RowActions;
}) {
  const marks = useMarks();
  const status = board.status(t);
  const [notes] = useRowNotes();
  const note = notes ? rowNote(t) : undefined;
  const paths = useFolderPaths();
  const unlocks = status === "ready" ? board.unlocks(t).length : 0;
  const meta: ReactNode[] = [];
  if (status === "paused") meta.push(<span key="paused">{tr("已暂停")}</span>);
  // Its time, should it have been, is no time to do it in while it is paused.
  const dated = !dueTimeOnly && status !== "paused";
  if (path && !underFolder && paths && t.folder_id) meta.push(<PathMeta key="path" board={board} folder={t.folder_id} />);
  // Done for today, as a repeating task done today waits for its next time: shown fainter.
  const doneToday = t.done_at === null && board.doneToday(t, isoDate(now));
  if (doneToday) {
    meta.push(
      <span key="today" className="m-done-today">
        <Icon of={CheckIcon} size={14} />
        {tr("今天已完成")}
      </span>,
    );
  }
  if (dated && t.due) {
    meta.push(
      <span key="due" className={dueClass(t, now)}>
        <Icon of={t.due.repeat ? Repeat : Clock} size={14} />
        {upperFirst(dueLabel(t.due, now))}
      </span>,
    );
    if (dueBy)
      meta.push(
        <span key="by" className="m-warn">
          {tr("晚于后续")}
        </span>,
      );
  } else if (dated && dueBy) {
    meta.push(
      <span key="due" className={dueClass({ ...dueBy, due: makes(dueBy) }, now)}>
        <Icon of={Clock} size={14} />
        {tr("后续 {{v1}}", { v1: dueLabel(makes(dueBy), now) })}
      </span>,
    );
  } else if (dated && t.due_after) {
    meta.push(
      <span key="due">
        <Icon of={Clock} size={14} />
        {dueAfterLabel(t.due_after)}
      </span>,
    );
  }
  if (status === "waiting" && board.waitingOn(t) > 0) {
    meta.push(
      <span key="wait">
        <Icon of={Inbound} size={14} />{tr("等 {{count}} 项", { count: board.waitingOn(t) })}
      </span>,
    );
  }
  const at = step ? board.step(t) : undefined;
  if (unlocks) {
    meta.push(
      <span key="unlock" className="m-unlock">
        <Icon of={Outbound} size={14} />
        {tr("解锁 {{count}} 项", { count: unlocks })}
      </span>,
    );
  }
  const files = board.attachments(t.id).length;
  if (files) {
    meta.push(
      <span key="files" aria-label={tr("{{count}} 个附件", { count: files })}>
        <Icon of={Paperclip} size={14} />
        {files}
      </span>,
    );
  }
  const badges = useRowBadges(t.id);
  if (t.tags?.length || badges.tags.length) meta.push(<TagsMeta key="tags" tags={t.tags ?? []} badges={badges.tags} />);
  const row = useRef<HTMLDivElement>(null);
  // Reopened, on its way back to its list (views/marks.tsx): one done still shown where it was, folding away.
  const returning = marks.returned.has(t.id);
  const removing = marks.removing.has(t.id);
  const foldingAway = leaving || (returning && t.done_at !== null);
  // Just added: drawn once at its height, then unfolding from nothing, and highlighted a moment after
  // so the new one is easy to spot (views/arrivals.ts).
  const [arriving, setArriving] = useState(false);
  const newRow = useRef(justArrived(t.id));
  const [highlighted, setHighlighted] = useState(() => justAdded(t.id));
  // Folding from the height it has, or rising to it.
  useLayoutEffect(() => {
    const el = row.current!;
    if (foldingAway || removing) {
      el.style.setProperty("--h", `${el.offsetHeight}px`);
      return;
    }
    if (!newRow.current) return;
    newRow.current = false;
    el.style.setProperty("--h", `${el.offsetHeight}px`);
    setArriving(true);
  }, [foldingAway, removing, t.id]);
  useEffect(() => {
    if (!arriving) return;
    const timer = setTimeout(() => setArriving(false), ARRIVE_MS * pace());
    return () => clearTimeout(timer);
  }, [arriving]);
  useEffect(() => {
    if (!highlighted) return;
    // The colour starts once the row has unfolded, so a sliver of it is never clipped into a line.
    const timer = setTimeout(() => setHighlighted(false), (arriving ? ARRIVE_MS : 0) * pace() + HIGHLIGHT_MS * pace());
    return () => clearTimeout(timer);
  }, [highlighted, arriving]);
  const choice = useChoice();
  const color = useTaskColor();
  // In a folder shared with the user only to view: opened, nothing more.
  const viewing = !board.editable(t.folder_id);
  const choosing = !!batchable && !viewing && choice.on;
  const chosen = choosing && choice.has(t.id);
  const inner = useRef<HTMLDivElement>(null);
  // The highlight is a true circle around the check, measured before the first paint: its centre and the
  // radius that still covers the whole row, which shrinks down into the circle (styles/lists.css
  // `.task-added-wash`).
  useLayoutEffect(() => {
    if (!highlighted) return;
    const el = inner.current;
    const check = el?.querySelector<HTMLElement>(".check");
    if (!el || !check) return;
    const box = el.getBoundingClientRect();
    const ring = check.getBoundingClientRect();
    const css = getComputedStyle(el);
    const w = el.clientWidth;
    const h = el.clientHeight;
    const cx = ring.left + ring.width / 2 - box.left - parseFloat(css.borderLeftWidth);
    const cy = ring.top + ring.height / 2 - box.top - parseFloat(css.borderTopWidth);
    el.style.setProperty("--added-cx", `${cx}px`);
    el.style.setProperty("--added-cy", `${cy}px`);
    el.style.setProperty("--added-r", `${Math.ceil(Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy))) + 2}px`);
  }, [highlighted]);
  const [left] = useSwipeAction("left");
  const [right] = useSwipeAction("right");
  const hasStar = useHasStar();
  const starred = !!t.tags?.includes(STAR);
  // A repeating task's time just done, lingering: its circle takes it back, where that can be done; all else
  // is the task's as it is now (docs/ui.md#交互细节).
  const { store } = useSession();
  const undoes = marks.was.get(t.id) === t;
  const live = board.task(t.id);
  const acted = (undoes && live) || t;
  const toggles = !viewing && (!undoes || (!!live && !!store.lastDone(live)));
  // Its menu, built only once it is opened, by a right click or a swipe: thousands of rows each building theirs as they
  // drew made long lists slow (docs/web.md#长列表).
  const [opened, setOpened] = useState<{ how: Opening; at: Rect | Element; n: number } | null>(null);
  const open = (how: Opening, at: Rect | Element) => setOpened((o) => ({ how, at, n: (o?.n ?? 0) + 1 }));
  const can = opens(board, acted);
  const fresh = t.done_at === null && marks.fresh.has(t.id);
  const act = (a: SwipeAction | null): Swiped | null => {
    // Not resuming a paused one, which the circle does.
    if (a === "done") return t.paused || !toggles ? null : () => actions.toggle(t);
    if (a === "delete") return () => actions.remove(acted);
    if (a === "reschedule") return can.days ? (row) => open("reschedule", row) : null;
    if (a === "move") return can.move ? (row) => open("move", row) : null;
    if (a === "star") return hasStar ? () => actions.star(acted) : null;
    if (a === "copy") return () => void copyText(acted.title);
    if (a === "more") return (row) => open("more", row);
    return null;
  };
  const rightClick = useRightClick((at) => open("more", at), choosing);
  const { ended: swiped, isOpen: swipeIsOpen, close: closeSwipe } = useSwipe(inner, choosing || viewing ? null : { left: act(left), right: act(right) });
  // A swipe that opened shows its word under the row: it does what it says only once tapped.
  const runSwipe = (side: "left" | "right") => {
    if (swiped.current) return;
    const r = row.current;
    const fn = act(side === "left" ? left : right);
    if (!r || !fn) return;
    closeSwipe();
    fn(r);
  };
  // Held still, a row on a page that can choose tasks enters choosing with it (docs/ui/batch.md); in
  // custom order a finger's hold is the list's drag, which chooses the row as it lifts it.
  const holdRef = useLongPress(() => choice.start(t.id), !!batchable && !viewing && !choice.on, !dragHold);
  const cls = ["row", "task", status, note && "noted", doneToday && "done-today", theirs && "theirs", marks.flash.has(t.id) && "unlocked", highlighted && "newly-added", leaving && "leaving", removing && "removing", arriving && "arriving", returning && (t.done_at !== null ? "returned" : "reopened"), fresh && "fresh", selected && "selected", chosen && "chosen", chain?.open && "chain-open"].filter(Boolean).join(" ");
  const tap = (e: React.MouseEvent) => {
    if (swiped.current) return;
    if (swipeIsOpen()) return closeSwipe();
    if (choosing) choice.tap(t.id, e.shiftKey);
    // Ctrl, or ⌘ on a Mac, where Control with a click is a right click.
    else if (batchable && !viewing && (e.ctrlKey || e.metaKey)) choice.start(t.id);
    else actions.open(t);
  };
  // The whole row opens the task; this button is how keyboards and screen readers get there.
  const main = (
    <button type="button" className="task-main">
      <span className="task-head">
        <span className="task-title">{t.title}</span>
        {at && (
          <span className="task-step">
            {at[0]}/{at[1]}
          </span>
        )}
        <TitleBadges badges={badges.title} />
      </span>
      {note && <span className="task-note">{note}</span>}
      {meta.length > 0 && <span className="task-meta">{meta}</span>}
      <EdgeBadges badges={badges.below} at="below" />
    </button>
  );
  // The menu is not inside the row, where its clicks and its dialogs' would also open the task.
  return (
    <>
      <div ref={(el) => { row.current = el; holdRef.current = el; }} className={cls} data-task={t.id} onClick={tap} {...rightClick}>
        <div className="swipe-bg">
          {right ? (
            <button type="button" className={right} onClick={(e) => (e.stopPropagation(), runSwipe("right"))}>
              <SwipeLabel action={right} starred={starred} />
            </button>
          ) : (
            <span />
          )}
          {left ? (
            <button type="button" className={left} onClick={(e) => (e.stopPropagation(), runSwipe("left"))}>
              <SwipeLabel action={left} starred={starred} />
            </button>
          ) : (
            <span />
          )}
        </div>
        <div {...tint("row-inner", color(t))} ref={inner}>
          {highlighted && !arriving && <span className="task-added-wash" aria-hidden />}
          <Check
            status={status}
            color={color(t)}
            pop={marks.pop.has(t.id)}
            left={railX === undefined ? undefined : railX - 12}
            label={undoes ? tr("撤销上一次完成") : undefined}
            onToggle={toggles ? () => (choosing ? choice.tap(t.id, false) : actions.toggle(t)) : undefined}
          />
          {found?.list.length ? (
            <span className="task-col">
              {main}
              {/* Its own clicks open an attachment, not the task. */}
              <span className="task-found" onClick={(e) => (e.target as Element).closest(".ref-chip") && e.stopPropagation()}>
                {found.list.slice(0, FOUND_SHOWN).map((a) => (
                  <AttachmentChip key={a.id} a={a} onOpen={found.open} />
                ))}
                {found.list.length > FOUND_SHOWN && <span>{tr("等 {{count}} 个", { count: found.list.length })}</span>}
              </span>
            </span>
          ) : (
            main
          )}
          <EdgeBadges badges={badges.end} at="end" />
          {choosing ? <Box checked={chosen} /> : t.assignees.length > 0 && <Avatars board={board} ids={t.assignees} size={22} max={3} />}
          {/* After the avatars, for the times of a day to line up. */}
          {dueTimeOnly && t.due?.time && <span className={`agenda-time ${dueClass(t, now)}`}>{t.due.time}</span>}
          {chain && !choosing && (
            <Tip label={chain.open ? tr("收起后续") : tr("展开后续")}>
              <button
                type="button"
                className={`icon-btn sm chain-btn${chain.open ? " open" : ""}`}
                aria-expanded={chain.open}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!swiped.current) chain.toggle();
                }}
              >
                <Icon of={ChevronDown} size={18} />
              </button>
            </Tip>
          )}
          {!choosing && !viewing && (
            <button
              type="button"
              className={`row-star${starred ? " on" : ""}`}
              aria-label={starred ? tr("取消标星") : tr("标星")}
              aria-pressed={starred}
              onClick={(e) => {
                e.stopPropagation();
                if (!swiped.current) actions.star(acted);
              }}
            >
              <Star size={21} strokeWidth={1.8} fill={starred ? "currentColor" : "none"} aria-hidden />
            </button>
          )}
        </div>
      </div>
      {opened && <TaskMenuAt key={opened.n} task={acted} now={now} actions={actions} selected={selected} path={path} how={opened.how} at={opened.at} />}
    </>
  );
}

/** A time a repeating task is due later, or was `done`: not a task to tick, but one to open; with its
 * folder's `path` in lists of tasks from many folders. The last time done can be taken back by its circle,
 * `onUndo`. */
export function Occurrence({
  task,
  meta,
  done,
  path,
  time,
  onOpen,
  onUndo,
}: {
  task: Task;
  meta: string;
  done?: boolean;
  path?: boolean;
  time?: string | null;
  onOpen(): void;
  onUndo?: () => void;
}) {
  const { board } = useView();
  const color = useTaskColor();
  const paths = useFolderPaths();
  const badges = useRowBadges(task.id);
  return (
    <div className={["row task occurrence", done && "done", !board.mine(task) && "theirs"].filter(Boolean).join(" ")} onClick={onOpen}>
      <div className="row-inner">
        {onUndo ? (
          <Check status="done" color={color(task)} label={tr("撤销上一次完成")} onToggle={onUndo} />
        ) : (
          <span {...tint(`check ${done ? "done" : "waiting"}`, color(task))} aria-hidden>
            <Icon of={CheckIcon} size={15} width={2.6} />
          </span>
        )}
        <button type="button" className="task-main">
          <span className="task-head">
            <span className="task-title">{task.title}</span>
            <TitleBadges badges={badges.title} />
          </span>
          <span className="task-meta">
            {path && paths && task.folder_id && <PathMeta board={board} folder={task.folder_id} />}
            <span>{meta}</span>
            {!!(task.tags?.length || badges.tags.length) && <TagsMeta tags={task.tags ?? []} badges={badges.tags} />}
          </span>
          <EdgeBadges badges={badges.below} at="below" />
        </button>
        <EdgeBadges badges={badges.end} at="end" />
        {task.assignees.length > 0 && <Avatars board={board} ids={task.assignees} size={22} max={3} />}
        {time && <span className="agenda-time">{time}</span>}
      </div>
    </div>
  );
}

/** A time repeating task `task` was done, its `record`, in lists of what was done (docs/design.md#已完成):
 * only the deadline planned for that time. The latest is taken back by its circle, where that can be done. */
export function TimeDoneRow({ task, record, actions }: { task: Task; record: Completion; actions: RowActions }) {
  const { board } = useView();
  const { store } = useSession();
  const now = useNow();
  const made = board.editable(task.folder_id) ? store.lastDoneRecord(task) : undefined;
  const latest = made !== undefined && completionKey(made) === completionKey(record);
  return (
    <Occurrence
      path
      done
      task={task}
      meta={formatDueDate({ date: record.due }, now)}
      onOpen={() => actions.open(task)}
      onUndo={latest ? () => actions.undoLastDone(task) : undefined}
    />
  );
}

/** A task's menu (docs/ui.md#事项菜单), which a right click opens, and a swipe set to: “打开” unless it is
 * `selected`, “在列表中显示” in lists that show the `path`; only those where the user can only view it.
 * With its page of the `days` to move it to, those not done; `move` opening the folder picker; and the
 * dialogs they open. */
export function useTaskMenu(t: Task, now: Date, actions: RowActions, { selected, path }: { selected?: boolean; path?: boolean }) {
  const { board } = useView();
  const ai = useAiOn();
  const [moving, setMoving] = useState(false);
  const plugins = usePluginMenu({ task: t.id });
  const hasStar = useHasStar();
  const dates = useDays(isoDate(now), (date) => actions.reschedule(t, date), t.due?.date);
  // In a plugin's folder out of the folder tree, it stays there and has no folder page to show it on.
  const listed = board.shows(t.folder_id, "tree");
  const seeing: MenuItem[] = [
    ...(selected ? [] : [{ icon: PanelRightOpen, label: tr("打开"), onSelect: () => actions.open(t) }]),
    // In the lists of tasks from many folders; not in a desktop widget, which keeps to its own view.
    ...(path && !inWidget && listed ? [{ icon: ArrowUpRight, label: tr("在列表中显示"), onSelect: () => actions.reveal(t) }] : []),
  ];
  if (!board.editable(t.folder_id)) return { menu: [...seeing, ...plugins.items], days: null, move: null, picker: plugins.dialog };
  const open = t.done_at === null;
  const move = () => setMoving(true);
  const menu: MenuItem[] = [
    t.paused
      ? { row: true, icon: Play, label: tr("恢复", { context: "pause" }), onSelect: () => actions.resume(t) }
      : open
        ? { row: true, icon: CheckIcon, label: tr("完成"), onSelect: () => actions.toggle(t) }
        : { row: true, icon: RotateCcw, label: tr("重新打开"), onSelect: () => actions.toggle(t) },
    ...(open ? [{ row: true, icon: CalendarArrowRight, label: tr("改期"), items: dates.items }] : []),
    ...(listed ? [{ row: true, icon: FolderInput, label: tr("移动"), onSelect: move }] : []),
    { row: true, icon: Trash2, label: tr("删除"), danger: true, onSelect: () => actions.remove(t) },
    ...seeing,
    ...(hasStar
      ? [t.tags?.includes(STAR) ? { icon: StarOff, label: tr("取消标星"), onSelect: () => actions.star(t) } : { icon: Star, label: tr("标星"), onSelect: () => actions.star(t) }]
      : []),
    ...(!t.paused && skippable(t, isoDate(now)) ? [{ icon: SkipForward, label: tr("跳过这一次"), onSelect: () => actions.skip(t) }] : []),
    ...(open && t.due?.repeat && !t.paused ? [{ icon: Pause, label: tr("暂停"), onSelect: () => actions.pause(t) }] : []),
    ...(t.due?.repeat ? [{ icon: CheckCheck, label: tr("结束重复并完成"), onSelect: () => actions.endRepeat(t) }] : []),
    ...(ai && readdable(board, t) ? [{ icon: Sparkles, label: tr("AI 重新添加"), onSelect: () => actions.readd(t) }] : []),
    { icon: Copy, label: tr("复制一份"), onSelect: () => actions.copy(t) },
    ...plugins.items,
  ];
  const picker = (
    <>
      {moving && <FolderPicker mode="move" current={t.folder_id} onPick={(f: FolderId | null) => actions.move(t, f)} onClose={() => setMoving(false)} />}
      {dates.dialog}
      {plugins.dialog}
    </>
  );
  const can = opens(board, t);
  return { menu, days: can.days ? dates.items : null, move: can.move ? move : null, picker };
}

/** What a task's menu opens on besides its menu, as a swipe opens it: the days to move it to. */
type Opening = "reschedule" | "move" | "more";

/** What a task's menu has that a swipe can open by itself: the days to move it to, while it is open; the folder
 * picker, while it is in the folder tree. Neither in a folder only viewed. */
function opens(board: Board, t: Task) {
  const editable = board.editable(t.folder_id);
  return { days: editable && t.done_at === null, move: editable && board.shows(t.folder_id, "tree") };
}

/** Task `task`'s menu as `how` opens it, built only now: the days to move it to or all of it, hung `at` a point
 * right-clicked or a box on the page, as of a row in a plugin's frame, or in a row; or the folder picker. With the
 * dialogs they open, which it stays for once the menu closes. */
function TaskMenuAt({
  task,
  now = new Date(),
  actions,
  selected,
  path = true,
  how,
  at,
}: {
  task: Task;
  now?: Date;
  actions: RowActions;
  selected?: boolean;
  path?: boolean;
  how: Opening;
  at: Rect | Element;
}) {
  const { menu, days, move, picker } = useTaskMenu(task, now, actions, { selected, path });
  const [held, setHeld] = useState(how !== "move");
  useEffect(() => {
    if (how === "move") move?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as it opens
  }, []);
  const items = how === "reschedule" ? days : menu;
  const shown = held && items && (at instanceof Element ? createPortal(<OpenMenu items={items} onClose={() => setHeld(false)} />, at) : <OpenMenu items={items} at={at} onClose={() => setHeld(false)} />);
  return (
    <>
      {shown}
      {picker}
    </>
  );
}

/** `TaskMenuAt` for the `n`th swipe in a frame, as the app hands it to the frames (plugins/host.tsx `SwipedMenus`). */
export const swipedMenu = ({ n, ...swiped }: { task: Task; how: Opening; at: Rect; actions: RowActions; n: number }) => <TaskMenuAt key={n} {...swiped} />;

/** Each swipe's icon and name, as under the row swiped and in the settings. */
export const SWIPES: Record<SwipeAction, [LucideIcon, string]> = {
  done: [CheckIcon, tr("完成")],
  reschedule: [CalendarArrowRight, tr("改期")],
  move: [FolderInput, tr("移动到")],
  star: [Star, tr("标星")],
  copy: [Copy, tr("复制标题")],
  more: [Ellipsis, tr("更多")],
  delete: [Trash2, tr("删除")],
};

function SwipeLabel({ action, starred }: { action: SwipeAction; starred: boolean }) {
  const [icon, label] = action === "star" && starred ? [StarOff, tr("取消标星")] : SWIPES[action];
  return (
    <>
      <Icon of={icon} size={18} />
      {label}
    </>
  );
}

/** What a swipe does, told the row swiped. */
type Swiped = (row: Element) => void;

/** How far a row slides open to show the action its swipe reveals. */
const SWIPE_OPEN = 96;
/** The row whose swipe is open, closed when another opens or it goes away. */
let revealed: (() => void) | null = null;

/** A swipe far enough to the left or the right (or a quick flick, `swipeDone`) slides the row open with that
 * side's word showing; it does nothing more until the word is tapped (`runSwipe`). A tap on the row, a scroll,
 * a tap elsewhere or a swipe back closes it. None on a side without. One finger, or pen, at a time: once
 * sideways, that one; a second finger down, none, a pinch, which takes it back as if the browser had taken
 * the touch. Until a direction is clear the move is followed rather than given up on the first slanted
 * pixel, and if it turns vertical it lets the page scroll again.
 * Returns whether a swipe just ended, which is then not also a tap; whether a row is open; and how to close
 * it. Taken, a swipe goes no further: not also the calendar's page turning under it (`useSwipeTurn`), which
 * goes by the same moves and so finds it sideways at the same one, after the row. */
function useSwipe(inner: React.RefObject<HTMLDivElement | null>, sides: { left: Swiped | null; right: Swiped | null } | null) {
  const swiped = useRef(false);
  const shown = useRef(false);
  const closeRef = useRef<() => void>(() => {});
  const latest = useRef(sides);
  useEffect(() => {
    latest.current = sides;
  });
  const canSwipe = !!sides;
  useEffect(() => {
    if (!canSwipe) closeRef.current();
  }, [canSwipe]);
  useEffect(() => {
    const el = inner.current!;
    const row = el.parentElement!;
    let open: "left" | "right" | null = null;
    let s: { id: number; x: number; y: number; at: number; dx: number; pos: number; start: number; active: boolean } | null = null;
    const offset = (side: "left" | "right") => (side === "left" ? -SWIPE_OPEN : SWIPE_OPEN);
    const onScroll = () => close();
    const outside = (e: PointerEvent) => {
      if (!row.contains(e.target as Node)) close();
    };
    function unlisten() {
      document.removeEventListener("pointerdown", outside, true);
      removeEventListener("scroll", onScroll, true);
    }
    function close() {
      open = null;
      shown.current = false;
      row.classList.remove("swipe-open");
      el.style.transform = "";
      if (revealed === close) revealed = null;
      unlisten();
    }
    function reveal(side: "left" | "right") {
      if (revealed && revealed !== close) revealed();
      if (revealed !== close) {
        document.addEventListener("pointerdown", outside, true);
        addEventListener("scroll", onScroll, true);
      }
      open = side;
      shown.current = true;
      row.classList.add("swipe-open");
      el.style.transform = `translateX(${offset(side)}px)`;
      revealed = close;
    }
    closeRef.current = close;
    const start = (e: PointerEvent) => {
      if (s?.active) return;
      if (e.pointerType !== "mouse" && e.isPrimary && !pinching(e)) s = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, dx: 0, pos: 0, start: 0, active: false };
    };
    const move = (e: PointerEvent) => {
      // A row picked up to be dragged elsewhere doesn't swipe.
      const sides = latest.current;
      if (s?.id !== e.pointerId || !sides || "lifted" in row.dataset) return;
      if (pinching(e)) return end(e);
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (!s.active) {
        // Clearly scrolling up and down: leave the page's own scrolling alone, closing an open row.
        if (Math.abs(dy) > 12 && Math.abs(dy) > Math.abs(dx) * 1.3) {
          close();
          s = null;
          return;
        }
        if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return;
        const side = dx > 0 ? "right" : "left";
        // An open row only goes back its way; nothing that way is no swipe.
        if (open ? side === open : !sides[side]) {
          s = null;
          return;
        }
        s.active = true;
        s.at = e.timeStamp;
        s.start = open ? offset(open) : 0;
        row.setPointerCapture(e.pointerId);
        row.classList.add("swiping");
      } else if (Math.abs(dy) > Math.abs(dx) + 24 && Math.abs(dy) > 40) {
        // Turned vertical mid-swipe: give the touch back rather than holding the row across the scroll.
        return end(e);
      }
      e.stopPropagation();
      let pos: number;
      if (s.start === 0) pos = dx;
      else if (s.start < 0) pos = Math.max(-SWIPE_OPEN, Math.min(0, s.start + dx));
      else pos = Math.min(SWIPE_OPEN, Math.max(0, s.start + dx));
      s.dx = dx;
      s.pos = pos;
      el.style.transform = `translateX(${pos}px)`;
    };
    const end = (e: PointerEvent) => {
      const ended = s;
      if (ended?.id !== e.pointerId) return;
      s = null;
      if (!ended.active) return;
      e.stopPropagation();
      swiped.current = true;
      setTimeout(() => (swiped.current = false), 50);
      row.classList.remove("swiping");
      if (row.hasPointerCapture?.(e.pointerId)) row.releasePointerCapture(e.pointerId);
      const was = ended.start === 0 ? null : ended.start < 0 ? "left" : "right";
      let show: "left" | "right" | null = null;
      if (e.type === "pointerup" && !pinching(e)) {
        const ms = Math.max(1, e.timeStamp - ended.at);
        if (was) {
          const back = Math.sign(ended.dx) === -Math.sign(ended.start);
          const flickedBack = back && Math.abs(ended.dx) > 40 && Math.abs(ended.dx) / ms > 0.35;
          if (Math.abs(ended.pos) >= SWIPE_OPEN / 2 && !flickedBack) show = was;
        } else {
          const side = ended.dx > 0 ? "right" : "left";
          if (latest.current?.[side] && swipeDone(ended.dx, ms)) show = side;
        }
      } else {
        show = was;
      }
      if (show) reveal(show);
      else close();
    };
    row.addEventListener("pointerdown", start);
    row.addEventListener("pointermove", move);
    row.addEventListener("pointerup", end);
    row.addEventListener("pointercancel", end);
    return () => {
      if (revealed === close) revealed = null;
      unlisten();
      row.classList.remove("swiping", "swipe-open");
      el.style.transform = "";
      row.removeEventListener("pointerdown", start);
      row.removeEventListener("pointermove", move);
      row.removeEventListener("pointerup", end);
      row.removeEventListener("pointercancel", end);
    };
  }, [inner]);
  return { ended: swiped, isOpen: () => shown.current, close: () => closeRef.current() };
}

/** How long a press is held still before a row enters choosing (docs/ui/batch.md). */
const HOLD_MS = 500;

/** A press held still on the row calls `hold` while `on`, as a finger or a mouse; moving away cancels it, so
 * scrolling, swiping and dragging are left as they were, and the click it ends with does not open the task.
 * With `touch` false, a finger's press is left to the list's drag, which enters choosing as it lifts it. */
function useLongPress(hold: () => void, on: boolean, touch = true): React.MutableRefObject<HTMLDivElement | null> {
  const el = useRef<HTMLDivElement>(null);
  const latest = useRef({ hold, on, touch });
  useEffect(() => {
    latest.current = { hold, on, touch };
  });
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    let press: { id: number; x: number; y: number; fired: boolean; timer?: ReturnType<typeof setTimeout> } | null = null;
    const spent = { current: false };
    // Choosing redraws the list, so a finger still down when the hold fires may lift onto another
    // row and click it: swallow that click until shortly after the finger lifts.
    let stopping: { stop: (e: Event) => void; lift: () => void; timer?: ReturnType<typeof setTimeout> } | null = null;
    const stopLiftClick = () => {
      if (stopping) return;
      const stop = (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
      };
      const lift = () => {
        window.removeEventListener("pointerup", lift, true);
        window.removeEventListener("pointercancel", lift, true);
        stopping!.timer = setTimeout(() => {
          window.removeEventListener("click", stop, true);
          stopping = null;
        }, 120);
      };
      stopping = { stop, lift };
      window.addEventListener("click", stop, true);
      window.addEventListener("pointerup", lift, true);
      window.addEventListener("pointercancel", lift, true);
    };
    const cancelStop = () => {
      if (!stopping) return;
      clearTimeout(stopping.timer);
      window.removeEventListener("click", stopping.stop, true);
      window.removeEventListener("pointerup", stopping.lift, true);
      window.removeEventListener("pointercancel", stopping.lift, true);
      stopping = null;
    };
    const clear = () => {
      if (press?.timer !== undefined) clearTimeout(press.timer);
      press = null;
    };
    const down = (e: PointerEvent) => {
      if (!latest.current.on || !e.isPrimary || e.button !== 0 || e.ctrlKey) return;
      if (!latest.current.touch && e.pointerType !== "mouse") return;
      if ((e.target as Element).closest("input, textarea")) return;
      clear();
      spent.current = false;
      const held: NonNullable<typeof press> = { id: e.pointerId, x: e.clientX, y: e.clientY, fired: false };
      held.timer = setTimeout(() => {
        held.timer = undefined;
        if ("lifted" in node.dataset || !latest.current.on) {
          press = null;
          return;
        }
        held.fired = true;
        spent.current = true;
        navigator.vibrate?.(10);
        stopLiftClick();
        latest.current.hold();
      }, HOLD_MS);
      press = held;
    };
    const move = (e: PointerEvent) => {
      if (press?.id === e.pointerId && !press.fired && Math.hypot(e.clientX - press.x, e.clientY - press.y) > SLOP) clear();
    };
    const up = (e: PointerEvent) => {
      if (press?.id !== e.pointerId) return;
      clear();
      // The click right after is not the row's; none at all (let go elsewhere) leaves the next real one heard.
      if (spent.current) setTimeout(() => (spent.current = false), 80);
    };
    const click = (e: MouseEvent) => {
      if (!spent.current) return;
      spent.current = false;
      e.stopPropagation();
      e.preventDefault();
    };
    const menu = (e: Event) => {
      if (press || spent.current) e.preventDefault();
    };
    node.addEventListener("pointerdown", down);
    addEventListener("pointermove", move, true);
    addEventListener("pointerup", up, true);
    addEventListener("pointercancel", up, true);
    node.addEventListener("click", click, true);
    node.addEventListener("contextmenu", menu);
    return () => {
      clear();
      cancelStop();
      removeEventListener("pointermove", move, true);
      removeEventListener("pointerup", up, true);
      removeEventListener("pointercancel", up, true);
      node.removeEventListener("pointerdown", down);
      node.removeEventListener("click", click, true);
      node.removeEventListener("contextmenu", menu);
    };
  }, []);
  return el;
}

/** Folder `folder`'s row in a list, `depth` levels in from the page's own folders, with the arrow that
 * unfolds what it holds in place, when it holds something to unfold (docs/ui.md#布局). */
export function FolderRow({
  folder,
  board,
  depth = 0,
  unfold,
  onOpen,
}: {
  folder: Folder;
  board: Board;
  depth?: number;
  unfold: { open: boolean; toggle(): void } | null;
  onOpen(): void;
}) {
  const pending = board.within(folder.id).filter((t) => t.done_at === null);
  const sub = pending.length ? tr("{{count}} 项待办", { count: pending.length }) : tr("{{count}} 个列表", { count: board.subfolders(folder.id).length });
  return (
    <FolderContextMenu folder={folder.id}>
      <button className="row folder-row" data-into={folder.id} style={{ "--depth": depth }} onClick={onOpen}>
        <div className="row-inner">
          <span
            className={`unfold${unfold?.open ? " open" : ""}`}
            onClick={(e) => {
              if (!unfold) return;
              e.stopPropagation();
              unfold.toggle();
            }}
          >
            <span className="tw">{unfold && <Icon of={ChevronRight} size={14} width={2.2} />}</span>
          </span>
          <span className="folder-main">
            <span>
              <FolderName board={board} id={folder.id} />
            </span>
            <span className="folder-sub">{sub}</span>
          </span>
          <span className="chev">
            <Icon of={ChevronRight} size={18} />
          </span>
        </div>
      </button>
    </FolderContextMenu>
  );
}

/** What a row shows of the task's description, when the lists show it: its first line with words on it.
 * A row with it is taller, and the rail goes by it (domain/rail.ts). */
const rowNote = (t: Task) => firstWords(t.description);

/** How many lanes the rail may take before the list goes without it: on a phone, on a computer. */
export const MAX_LANES = { narrow: 3, wide: 5 };

export function RailList({
  tasks,
  folding,
  board,
  now,
  selected,
  actions,
  unfolded,
}: {
  tasks: Task[];
  /** Those folding away, completed. */
  folding: Set<TaskId>;
  board: Board;
  now: Date;
  selected: TaskId | null;
  actions: RowActions;
  /** The tasks are those of `folder`, unfolded in place in the folder above, `indent` further in
   * (docs/ui.md#布局). */
  unfolded?: { folder: FolderId; indent: number };
}) {
  // With more lanes the titles get squeezed: the graph view shows them better.
  const [notes] = useRowNotes();
  const [chainOn] = useChainOn();
  const noted = notes ? tasks.map((t) => rowNote(t) !== undefined) : [];
  const layout = railLayout(tasks, board, MAX_LANES[useWideWindow() ? "wide" : "narrow"], folderRows(textScale(), noted, useDensity()));
  const rail = layout ?? { ...plainRail, x: () => plainRail.x };
  const indent = unfolded?.indent ?? 0;
  const [, setView] = useFolderView();
  const [, navigate] = useLocation();
  const commit = useCommit();
  const { snack } = useFeedback();
  const undo = useUndo();
  const list = useRef<HTMLDivElement>(null);
  const choice = useChoice();
  // Sorted otherwise than by hand, they are moved as they show, which the move saves as the manual order
  // (docs/design.md#排序).
  const folder = tasks[0].folder_id;
  const sorted = board.sortBy(folder) !== undefined;
  const desc = useListDir()(folder);
  const shown = () => (sorted ? asShown(board, tasks, desc) : { list: tasks, keys: [] });
  // Only into a folder while listed by a plugin's badges, the user's own order, which would become all members'
  // by hand.
  const byBadges = useBadgeSorts()(folder) !== undefined;
  const editable = !tasks.some((t) => !board.editable(t.folder_id));
  // In custom order a finger's long press chooses the row and lifts it at once: it may be dragged into
  // place or let go as chosen; while choosing the same holds and the selection stays untouched
  // (docs/ui/batch.md).
  const dragChoosing = editable && !sorted && !byBadges;
  useRowDrag(list, ".row.task", {
    off: !editable || (choice.on && !dragChoosing),
    noHold: !dragChoosing,
    hold(from) {
      if (!choice.on) choice.start(tasks[from].id);
    },
    places: (from) => (byBadges ? inPlace(list, ".row.task", from) : moves(board, shown().list, from, desc).to),
    drop(from, target) {
      if (byBadges) return;
      const t = tasks[from];
      const now = shown();
      const { to, follows } = moves(board, now.list, from, desc);
      // The one it follows may be done already, kept in the list.
      if (target < to[0].at) snack(tr("{{v1}}，只能排在其后", { v1: follows!.done_at === null ? tr("“{{title}}”需等待“{{title2}}”完成", { title: t.title, title2: follows!.title }) : tr("“{{title}}”在“{{title2}}”之后", { title: t.title, title2: follows!.title }) }));
      else if (target > to.at(-1)!.at) snack(tr("“{{title}}”排在“{{title2}}”之后，只能在同一串中移动", { title: t.title, title2: follows!.title }));
      else {
        const place = nearest(to, target);
        if (!place.rows().some((r, i) => r !== i)) return;
        const keys = new Map([...now.keys, ...place.keys()].map((k) => [k.id, k.sort_key]));
        const ops = [...keys].map(([id, sort_key]): Op => ({ op: "task.update", id, sort_key }));
        if (!sorted) return void commit(ops);
        const r = commit([...ops, sortOp(folder, null)]);
        if (r) snack({ text: tr("已改为自定义顺序"), action: tr("撤销"), onAction: () => undo(r.id) });
      }
    },
    canInto: (from, folder) => !choice.on && folder !== tasks[from].folder_id && board.editable(folder),
    into: (from, folder) => actions.move(tasks[from], folder),
  });
  return (
    <>
      {/* The panel and the widgets have no graph (docs/desktop.md#菜单栏小窗): the main window, a button
          away, has. */}
      {!layout &&
        (inPanel || !chainOn ? (
          <div className="row rail-note">
            <div className="row-inner">{tr("依赖较多，列表中不显示连线")}</div>
          </div>
        ) : (
          <button
            className="row rail-note"
            onClick={() => {
              if (unfolded) navigate(folderUrl(unfolded.folder));
              setView("graph");
            }}
          >
            <div className="row-inner">
              {tr("依赖较多，列表中不显示连线")}
              <span className="text-primary">{tr("查看关系图")}</span>
            </div>
          </button>
        ))}
      <div className={unfolded ? "rail-list reorderable" : "rail-list reorderable tasks"} ref={list} style={{ "--gutter": `${rail.gutter + indent}px`, "--sep-left": `${rail.gutter + indent}px` }}>
        {layout && (
          <svg className="rail" width={layout.gutter} height={layout.height} style={{ left: indent }}>
            {layout.paths.map((p) => (
              <path key={p.key} d={p.d} className={p.live ? "live" : undefined} />
            ))}
          </svg>
        )}
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} board={board} now={now} railX={rail.x(t) + indent} leaving={folding.has(t.id)} batchable dragHold={dragChoosing} selected={selected === t.id} actions={actions} />
        ))}
      </div>
    </>
  );
}

/** Where a task is, in its row: the folder's path. */
function PathMeta({ board, folder }: { board: Board; folder: FolderId }) {
  return <span className="m-path">{board.place(folder)}</span>;
}
