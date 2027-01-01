// A task's details: title, folder, who is to do it, due date, description, attachments, what it
// waits for and what waits for it.

import { AppWindow, CalendarCheck, Check as CheckIcon, ChevronRight, ListChecks, ListTree, type LucideIcon, Star } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocation } from "wouter";
import type { Attachment } from "../api/types/Attachment";
import type { Completion } from "../api/types/Completion";
import type { Subtask } from "../api/types/Subtask";
import type { Task } from "../api/types/Task";
import type { TaskId } from "../api/types/TaskId";
import type { TaskFields } from "../domain/apply";
import type { Board, Status } from "../domain/board";
import { completionDateOps, completionTimeOps } from "../domain/calendar";
import { formatDueDate, isoDate, isoTime } from "../domain/dates";
import { readdable } from "../domain/jobs";
import { skippable } from "../domain/repeat";
import { PIN, STAR } from "../domain/tags";
import { type Dropped, draggingFiles, dropped, filesIn, reference } from "../attach";
import { inPanel, openMain } from "../desktop";
import { appended } from "../domain/text";
import { useAiOn, useCommit, useSession, useUndo, useView } from "../session";
import { useBack } from "../ui/back";
import { Box, Check } from "../ui/controls";
import { Modal, Tip, useFeedback } from "../ui/feedback";
import { useWide } from "../ui/hooks";
import { Icon, Plus, X } from "../ui/icons";
import { tint } from "../ui/tint";
import { useTaskActions } from "./actions";
import { nearest, useRowDrag, type Place } from "./drag";
import { useAddFiles, useAttachments, useLinkDropped } from "./attachments";
import { Calendar as DatePicker, TimeRow } from "./day-time";
import { DatesEditor } from "./due";
import { useTaskColor } from "./folder-look";
import { useMarks } from "./marks";
import { useChainOn } from "../prefs";
import { folderUrl, inMainWindow, taskIndexUrl, useSelection } from "./nav";
import { FolderPicker, TaskPicker } from "./pickers";
import { AssigneePicker } from "./share";
import { TagPicker } from "./tags";
import { Title, DescriptionSection, DescriptionView } from "./detail-text";
import { FolderPath, PropChips } from "./detail-head";
import { tr } from "../i18n";
import { PluginPanels } from "./PluginPanels";
import { PluginTaskMenu } from "./plugin-menus";

const STATUS: Record<Exclude<Status, "ready">, string> = { waiting: tr("等待中"), paused: tr("已暂停"), done: tr("已完成") };

type Panel = "folder" | "tags" | "assignees" | "due" | "pred" | "succ" | "completions" | "doneAt" | null;

/** `closing`: the desktop pane is sliding away with this task still in it. Its panels close at once,
 * so their focus trap does not hold on to focus that has moved on, such as to a quick add. */
export function Detail({ id, now, closing, onClose }: { id: TaskId; now: Date; closing?: boolean; onClose?: () => void }) {
  const { board } = useView();
  const t = board.task(id);
  const { pop, was, leaving } = useMarks();
  const actions = useTaskActions();
  const ai = useAiOn();
  const [chain] = useChainOn();
  const color = useTaskColor();
  const commit = useCommit();
  const { snack } = useFeedback();
  const { select } = useSelection();
  const [location, navigate] = useLocation();
  const wide = useWide();
  const [panel, setPanel] = useState<Panel>(null);
  const update = (fields: TaskFields) => commit([{ op: "task.update", id, ...fields }]);
  const { store } = useSession();
  const undo = useUndo();
  /** Puts text where the description is being edited, while it is. */
  const editing = useRef<((text: string) => boolean) | null>(null);
  /** Puts `text` in the description, saying so with `done`: where it is being edited, else on a line of
   * its own after what is there. */
  const put = (text: string, done: string) => {
    if (editing.current) {
      if (!editing.current(text)) return;
    } else {
      // Deleted meanwhile, as while the files were being picked.
      const task = store.getView().board.task(id);
      if (!task) return snack(tr("该事项已删除"));
      const c = appended(task.description, text);
      if (!c.ok) return snack(c.error);
      if (!update({ description: c.value })) return;
    }
    snack(done);
  };
  const refer = (a: Attachment) => put(reference(a), tr("已在描述中引用"));
  const link = (links: string) => put(links, tr("已在描述中添加链接"));
  const addFiles = useAddFiles();
  const add = (files: File[]) => addFiles(id, files);
  // In a folder shared with the user only to view: everything shows, nothing changes; a panel open
  // when it came to be so closes.
  const viewing = !!t && !board.editable(t.folder_id);
  const listed = !!t && board.shows(t.folder_id, "tree");
  if ((closing || viewing) && panel) setPanel(null);
  const attachments = useAttachments(id, refer, link, add, !viewing);
  const linkDropped = useLinkDropped();
  const take = ({ files, folders }: Dropped) => {
    if (files.length) void add(files);
    linkDropped(folders, link);
  };
  const dropping = useFileDrop(id, viewing ? null : take);
  const top = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    top.current!.closest(".sheet-scroll, .pane-inner")!.scrollTop = 0;
  }, []);
  if (!t) return <div className="detail-empty">{tr("该事项已删除")}</div>;
  const status = board.status(t);
  // A repeating task's time just done stays done a moment in the check, which takes it back (docs/ui.md#交互细节).
  const ghost = !leaving.has(id) && was.get(id);
  const shown = ghost ? "done" : status;
  const shared = board.sharedRoot(t.folder_id);
  // The deadline of a task after it that it is to make (docs/design/dates.md#后续的截止).
  const by = board.dueBy().get(t.id);
  const lastDone = store.lastDone(t);
  // The times a repeating task was done, also once it no longer repeats.
  const done = board.completionsOf(t);
  const today = board.doneToday(t, isoDate(now));
  const starred = !!t.tags?.includes(STAR);
  const record = (t.due?.repeat || done) && (
    <Prop
      icon={CalendarCheck}
      label={tr("完成记录")}
      value={done ? tr("有完成记录") : tr("暂无完成记录")}
      cls={done ? "" : "muted"}
      onClick={done && !viewing ? () => setPanel("completions") : undefined}
    />
  );

  const crumb = (
    <div className="d-crumb" data-drag>
      <FolderPath
        board={board}
        folder={t.folder_id}
        // Out of the folder tree, it can't be moved, nor shown in its folder (docs/design/plugins/folders.md).
        onClick={viewing || !listed ? undefined : () => setPanel("folder")}
        // On a phone, not while the folder is the page under the details.
        onReveal={listed && (wide || location !== folderUrl(t.folder_id)) ? () => actions.reveal(t) : undefined}
      />
      <Tip label={starred ? tr("取消标星") : tr("标星")}>
        <button type="button" className={`icon-btn d-star${starred ? " on" : ""}`} aria-pressed={starred} disabled={viewing} onClick={() => actions.star(t)}>
          <Icon of={Star} />
        </button>
      </Tip>
      <PluginTaskMenu task={t.id} />
      {inPanel && (
        <Tip label={tr("在主窗口打开")}>
          <button className="icon-btn" onClick={() => void openMain(inMainWindow(location, t.id))}>
            <Icon of={AppWindow} />
          </button>
        </Tip>
      )}
      {onClose && (
        <Tip label={tr("关闭")}>
          <button className="icon-btn" onClick={onClose}>
            <Icon of={X} />
          </button>
        </Tip>
      )}
    </div>
  );

  return (
    <div ref={top} className="detail" {...dropping.handlers}>
      {dropping.on && <div className="drop-cover">{tr("松开添加附件")}</div>}
      {crumb}
      <div className="d-head" data-drag>
        <Check
          status={shown}
          color={color(t)}
          large
          pop={pop.has(t.id)}
          label={ghost ? tr("撤销上一次完成") : undefined}
          onToggle={viewing || (ghost && !lastDone) ? undefined : () => actions.toggle(ghost || t)}
        />
        <div className="d-title-wrap">
          {viewing ? <h2 className="d-title">{t.title}</h2> : <Title key={t.id} task={t} onSave={(title) => update({ title })} />}
          <div className="d-status">
            {shown !== "ready" && <span className={`pill ${shown}`}>{STATUS[shown]}</span>}
            {/* What it waits for. */}
            {status === "waiting" && board.waitingOn(t) > 0 && <span>{tr("尚有 {{count}} 项前置未完成", { count: board.waitingOn(t) })}</span>}
            {t.due?.repeat && today && <span>{tr("今天已完成")}</span>}
            {by && <span className="m-warn">{t.due ? tr("晚于后续“{{title}}”", { title: by.title }) : tr("后续“{{title}}”已设任务时间", { title: by.title })}</span>}
          </div>
          {/* Anew for another task, as on a phone: its reminders' menu and dialog are this one's. */}
          <PropChips key={`${t.id} chips`} board={board} task={t} now={now} shared={!!shared} onOpen={viewing ? undefined : setPanel} update={update} />
        </div>
      </div>

      {viewing ? (
        <DescriptionView text={t.description} attachments={board.attachments(t.id)} onAttachment={attachments.open} />
      ) : (
        <DescriptionSection
          key={t.id}
          task={t}
          attachments={board.attachments(t.id)}
          onEditing={(insert) => (editing.current = insert)}
          onSave={(description) => update({ description })}
          onFiles={add}
          onAttachment={attachments.open}
        />
      )}
      <Subtasks task={t} actions={actions} viewing={viewing} />

      {attachments.section}
      <PluginPanels at="detail" task={t.id} />

      {chain && (
        <>
          <Links
            title={tr("前置")}
            note={tr("以下事项完成后，才能开始此项")}
            board={board}
            list={board.before(t)}
            onOpen={(o) => select(o.id)}
            edit={!viewing && { remove: (o) => actions.unlink(o.id, t.id), add: () => setPanel("pred"), label: tr("添加前置") }}
          />
          <Links
            title={tr("后续")}
            note={tr("此项完成后，才能开始以下事项")}
            board={board}
            list={board.after(t)}
            onOpen={(o) => select(o.id)}
            edit={!viewing && { remove: (o) => actions.unlink(t.id, o.id), add: () => setPanel("succ"), label: tr("添加后续") }}
          />
        </>
      )}

      <div className="group detail-index">
        <button type="button" className="row" onClick={() => navigate(taskIndexUrl(t.number))}>
          <div className="row-inner">
            <span className="token-ic">
              <Icon of={ListTree} size={18} />
            </span>
            <span className="folder-main">
              <span>{tr("任务索引")}</span>
              <span className="folder-sub full">{tr("查看创建、修改和完成时间")}</span>
            </span>
            <span className="chev">
              <Icon of={ChevronRight} size={18} />
            </span>
          </div>
        </button>
      </div>
      {(record || !viewing) && (
        <div className="group detail-actions">
          {record}
          {!viewing && (
            <>
              {ai && readdable(board, t) && (
                <button className="row end-repeat" onClick={() => actions.readd(t)}>
                  <div className="row-inner">{tr("AI 重新添加")}</div>
                </button>
              )}
              <button className="row end-repeat" onClick={() => update(t.tags?.includes(PIN) ? { untag: [PIN] } : { tag: [PIN] })}>
                <div className="row-inner">{t.tags?.includes(PIN) ? tr("移出今日待办") : tr("加入今日待办")}</div>
              </button>
              <button className="row end-repeat" onClick={() => actions.copy(t)}>
                <div className="row-inner">{tr("复制一份")}</div>
              </button>
              {lastDone && (
                <button className="row end-repeat" onClick={() => actions.undoLastDone(t)}>
                  <div className="row-inner">{tr("撤销上一次完成")}</div>
                </button>
              )}
              {!t.paused && skippable(t, isoDate(now)) && (
                <button className="row end-repeat" onClick={() => actions.skip(t)}>
                  <div className="row-inner">{tr("跳过这一次")}</div>
                </button>
              )}
              {t.due?.repeat && t.done_at === null && (
                <button className="row end-repeat" onClick={() => (t.paused ? actions.resume(t) : actions.pause(t))}>
                  <div className="row-inner">{t.paused ? tr("恢复", { context: "pause" }) : tr("暂停")}</div>
                </button>
              )}
              {t.due?.repeat && (
                <button className="row end-repeat" onClick={() => actions.endRepeat(t)}>
                  <div className="row-inner">{tr("结束重复并完成")}</div>
                </button>
              )}
              <button className="row danger" onClick={() => actions.remove(t)}>
                <div className="row-inner">{tr("删除事项")}</div>
              </button>
            </>
          )}
        </div>
      )}

      {panel === "folder" && (
        <FolderPicker
          mode="move"
          current={t.folder_id}
          onPick={(f) => actions.move(t, f)}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "tags" && <TagPicker tasks={[t]} onTag={(name, on) => !!update(on ? { tag: [name] } : { untag: [name] })} onClose={() => setPanel(null)} />}
      {panel === "assignees" && shared && (
        <AssigneePicker
          folder={shared}
          chosen={t.assignees}
          onToggle={(user, on) => update(on ? { assign: [user] } : { unassign: [user] })}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "due" && (
        <DatesEditor
          task={t}
          prereqs={board.before(t).length > 0}
          endedAs={status === "done" ? STATUS.done : null}
          onSave={(f) => update(f)}
          onClose={() => setPanel(null)}
        />
      )}
      {(panel === "pred" || panel === "succ") && (
        <TaskPicker
          link={{ task: t, dir: panel, onCreate: (title, folder) => actions.linkNew(t, panel, title, folder) }}
          onPick={(o) => (panel === "pred" ? actions.link(o.id, t.id) : actions.link(t.id, o.id))}
          onClose={() => setPanel(null)}
        />
      )}
      {panel === "doneAt" && t.done_at !== null && (
        <DoneAtEditor at={t.done_at} now={now} onClose={() => setPanel(null)} onSave={(done_at) => {
          if (done_at === t.done_at) return;
          const r = commit(completionTimeOps(board, t, done_at));
          if (r) snack({ text: tr("已修改完成时间"), action: tr("撤销"), onAction: () => undo(r.id) });
        }} />
      )}
      {panel === "completions" && done && (
        <Completions records={board.completions(t.id).filter((c) => !c.deleted)} count={done.count} now={now} onClose={() => setPanel(null)} onSave={(c, done) => {
          if (c.done === done) return;
          const r = commit(completionDateOps(board, t, c, done));
          if (r) snack({ text: tr("已修改完成日期"), action: tr("撤销"), onAction: () => undo(r.id) });
        }} />
      )}
    </div>
  );
}

function DoneAtEditor({ at, now, onSave, onClose }: { at: number; now: Date; onSave(at: number): void; onClose(): void }) {
  const [date, setDate] = useState(() => isoDate(new Date(at)));
  const [time, setTime] = useState(() => isoTime(new Date(at)));
  const today = isoDate(now);
  const [error, setError] = useState(false);
  const save = () => {
    const picked = new Date(`${date}T${time}`).getTime();
    if (picked > Date.now()) return setError(true);
    onSave(date === isoDate(new Date(at)) && time === isoTime(new Date(at)) ? at : picked);
    onClose();
  };
  return (
    <Modal title={tr("完成时间")} onClose={onClose} footer={
      <>
        {error && <p className="form-error" role="alert">{tr("时间不能晚于当前时间")}</p>}
        <button className="filled-btn" onClick={save}>{tr("保存")}</button>
      </>
    }>
      <DatePicker value={date} max={today} onChange={(d) => {
        setDate(d);
        if (d === today && time > isoTime(now)) setTime(isoTime(now));
        setError(false);
      }} />
      <div className="group">
        <TimeRow value={time} max={date === today ? isoTime(now) : undefined} onChange={(t) => {
          if (date === today && t > isoTime(now)) return setError(true);
          setTime(t);
          setError(false);
        }} />
      </div>
    </Modal>
  );
}

/** The times a repeating task was done, the latest first, `count` in all: those done before there were
 * records are only counted. */
function Completions({ records, count, now, onClose, onSave }: { records: Completion[]; count: number; now: Date; onClose(): void; onSave(record: Completion, date: string): void }) {
  const [editing, setEditing] = useState<Completion | null>(null);
  const [date, setDate] = useState("");
  if (editing) {
    return (
      <Modal title={tr("完成日期")} onClose={() => setEditing(null)}>
        <DatePicker value={date} max={isoDate(now)} onChange={setDate} onPicked={(picked) => {
          onSave(editing, picked);
          setEditing(null);
        }} />
      </Modal>
    );
  }
  const unrecorded = count - records.length;
  return (
    <Modal title={tr("完成记录")} onClose={onClose}>
      <div className="group">
        {records.map((c) => (
          <button key={`${c.due} ${c.again}`} className="row prop" onClick={() => { setEditing(c); setDate(c.done); }}>
            <div className="row-inner controls">
              <span className="row-name">{tr("计划截止")}</span>
              <span className="row-value">{formatDueDate({ date: c.due }, now)}</span>
            </div>
          </button>
        ))}
      </div>
      {unrecorded > 0 && <p className="group-note">{tr("更早的 {{count}} 次无记录", { count: unrecorded })}</p>}
    </Modal>
  );
}

/** A property of the task; one without `onClick` is only shown. */
function Prop({ icon, label, value, cls = "", onClick }: { icon: LucideIcon; label: string; value: string; cls?: string; onClick?(): void }) {
  const inner = (
    <div className="row-inner">
      <Icon of={icon} />
      <span className="row-name">{label}</span>
      <span className={`row-value long ${cls}`}>{value}</span>
    </div>
  );
  return onClick ? (
    <button className="row prop" onClick={onClick}>
      {inner}
    </button>
  ) : (
    <div className="row prop">{inner}</div>
  );
}

/** What is dropped on the details is for `take`, and files pasted while nothing that takes text has the
 * focus; while files are dragged over, `on`. One dropped in the description's editor goes there. None of
 * it without `take`, where the task can only be viewed. */
function useFileDrop(task: TaskId, take: ((d: Dropped) => void) | null) {
  const [on, setOn] = useState(false);
  // Entering a child of the details leaves the one before.
  const depth = useRef(0);
  const latest = useRef(take);
  useEffect(() => {
    latest.current = take;
  });
  const taking = take !== null;
  useEffect(() => {
    if (!taking) return;
    const paste = (e: ClipboardEvent) => {
      const files = filesIn(e.clipboardData);
      if (!files.length || (e.target as Element).closest("input, textarea, [contenteditable]")) return;
      e.preventDefault();
      latest.current?.({ files, folders: [] });
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, [task, taking]);
  // Not those over a dialog opened from here, which come by React's tree too: they are the quick add's.
  const ours = (e: React.DragEvent) => draggingFiles(e) && e.target instanceof Node && e.currentTarget.contains(e.target);
  const handlers = {
    onDragEnter: (e: React.DragEvent) => {
      if (!ours(e)) return;
      depth.current++;
      setOn(true);
    },
    onDragLeave: (e: React.DragEvent) => {
      if (ours(e) && --depth.current === 0) setOn(false);
    },
    onDragOver: (e: React.DragEvent) => ours(e) && e.preventDefault(),
    onDrop: (e: React.DragEvent) => {
      if (!ours(e)) return;
      depth.current = 0;
      setOn(false);
      const d = dropped(e.dataTransfer);
      // The description's editor has taken the files.
      const taken = e.defaultPrevented;
      e.preventDefault();
      latest.current?.(taken ? { files: [], folders: d.folders } : d);
    },
  };
  return { on, handlers: taking ? handlers : {} };
}

/** A task's prerequisites or the tasks after it, under `title`. `edit`: removing and adding them, unless
 * the task can only be viewed; then the section is there only with some. */
export function Links({
  title,
  note,
  board,
  list,
  onOpen,
  edit,
}: {
  title: string;
  note: string;
  board: Board;
  list: Task[];
  onOpen(t: Task): void;
  edit: false | { remove(t: Task): void; add(): void; label: string };
}) {
  const color = useTaskColor();
  if (!edit && !list.length) return null;
  return (
    <>
      <div className="d-sec">
        <div>
          <h3>{title}</h3>
          <p>{note}</p>
        </div>
      </div>
      <div className="group">
        {list.map((o) => {
          const status = board.status(o);
          return (
            <div key={o.id} className={`row dep ${status}`} onClick={() => onOpen(o)}>
              <div className="row-inner">
                <span {...tint(`dot ${status}`, color(o))} />
                <button type="button" className="dep-main">
                  <span className="dep-title">{o.title}</span>
                  <span className="dep-path">{board.place(o.folder_id)}</span>
                </button>
                {edit && (
                  <Tip label={tr("移除此依赖")}>
                    <button
                      className="icon-btn sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        edit.remove(o);
                      }}
                    >
                      <Icon of={X} size={16} />
                    </button>
                  </Tip>
                )}
              </div>
            </div>
          );
        })}
        {edit && (
          <button className="row add-row" onClick={edit.add}>
            <div className="row-inner">
              <Icon of={Plus} />
              {edit.label}
            </div>
          </button>
        )}
      </div>
    </>
  );
}

const SUBTASK_ROWS = ".subtask-row:not(.add-row)";

/** One level of subtasks under the task: ticked, renamed, added, removed, chosen in bulk and dragged into a
 * new order here; none counted as a task. A finger's long press picks up the row to reorder it and enters
 * choosing at the same time, as a task row does in custom order (docs/ui/batch.md, docs/ui/drag.md). */
function Subtasks({ task, actions, viewing }: { task: Task; actions: ReturnType<typeof useTaskActions>; viewing: boolean }) {
  const [text, setText] = useState("");
  const subs = task.subtasks ?? [];
  const [chosen, setChosen] = useState<Set<string> | null>(null);
  const anchor = useRef<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const commit = useCommit();
  const undo = useUndo();
  const { confirm, snack } = useFeedback();
  useBack("dialog", chosen ? () => setChosen(null) : null);
  const choosing = chosen !== null;
  const all = subs.length > 0 && chosen?.size === subs.length;
  const tap = (s: Subtask, run: boolean) => {
    if (!chosen) return;
    setChosen((c) => {
      if (!c) return c;
      const ids = new Set(c);
      const from = anchor.current ? subs.findIndex((x) => x.id === anchor.current) : -1;
      const to = subs.findIndex((x) => x.id === s.id);
      if (run && from >= 0 && to >= 0) for (const x of subs.slice(Math.min(from, to), Math.max(from, to) + 1)) ids.add(x.id);
      else if (!ids.delete(s.id)) ids.add(s.id);
      return ids;
    });
    anchor.current = s.id;
  };
  const places = (from: number): Place[] =>
    [...Array(subs.length).keys()].map((at) => {
      const rows = [...Array(subs.length).keys()].filter((i) => i !== from);
      rows.splice(at, 0, from);
      return { at, rows: () => rows };
    });
  useRowDrag(list, SUBTASK_ROWS, {
    off: viewing,
    hold(from) {
      if (!chosen) setChosen(new Set([subs[from].id]));
    },
    places,
    drop(from, target) {
      const order = nearest(places(from), target).rows().map((i) => subs[i]);
      if (order.every((s, i) => s.id === subs[i].id)) return;
      commit([{ op: "task.update", id: task.id, subtasks: order }]);
    },
    canInto: () => false,
    into() {},
  });
  const done = subs.filter((s) => s.done).length;
  const add = () => {
    if (!text.trim()) return;
    if (actions.subtaskAdd(task, text)) setText("");
  };
  /** Saves the whole list as one change, leaving choosing and offering the undo. */
  const save = (next: Subtask[], message: string) => {
    const r = commit([{ op: "task.update", id: task.id, subtasks: next }]);
    if (r) {
      setChosen(null);
      snack({ text: message, action: tr("撤销"), onAction: () => undo(r.id) });
    }
  };
  const setDone = (to: boolean) => {
    if (!chosen) return;
    const count = subs.filter((s) => chosen.has(s.id) && s.done !== to).length;
    if (!count) return;
    save(
      subs.map((s) => (chosen.has(s.id) ? { ...s, done: to } : s)),
      to ? tr("已完成 {{count}} 个子任务", { count }) : tr("已取消 {{count}} 个子任务的完成", { count }),
    );
  };
  const remove = async () => {
    if (!chosen) return;
    const count = chosen.size;
    if (!(await confirm({ title: tr("删除 {{count}} 个子任务？", { count }), body: tr("可撤销。"), ok: tr("删除"), danger: true }))) return;
    save(subs.filter((s) => !chosen.has(s.id)), tr("已删除 {{count}} 个子任务", { count }));
  };
  const rows = subs.map((s) => {
    const picked = chosen?.has(s.id) ?? false;
    return (
      <div
        key={s.id}
        className={`row subtask-row${s.done ? " done" : ""}${picked ? " chosen" : ""}`}
        onClick={choosing ? (e) => tap(s, e.shiftKey) : undefined}
      >
        <div className="row-inner">
          <button
            type="button"
            role="checkbox"
            aria-checked={s.done}
            aria-label={s.title}
            className={`subtask-check${s.done ? " done" : ""}`}
            disabled={viewing}
            onClick={(e) => {
              e.stopPropagation();
              if (choosing) tap(s, false);
              else actions.subtaskToggle(task, s.id);
            }}
          >
            {s.done && <Icon of={CheckIcon} size={12} width={3} />}
          </button>
          {choosing || viewing ? (
            <span className="subtask-title">{s.title}</span>
          ) : (
            <SubtaskTitle key={`${s.id}:${s.title}`} title={s.title} onSave={(title) => actions.subtaskRename(task, s.id, title)} />
          )}
          {choosing ? (
            <Box checked={picked} />
          ) : (
            !viewing && (
              <button type="button" className="icon-btn sm" aria-label={tr("删除子任务")} onClick={() => actions.subtaskRemove(task, s.id)}>
                <Icon of={X} size={16} />
              </button>
            )
          )}
        </div>
      </div>
    );
  });
  const adding = !viewing && (
    <div className="row subtask-row add-row" data-fixed>
      <div className="row-inner">
        <Icon of={Plus} />
        <input
          className="subtask-input"
          placeholder={tr("添加子任务")}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
      </div>
    </div>
  );
  return (
    <>
      <div className="d-sec">
        <div>
          <h3>{choosing ? (chosen.size ? tr("已选 {{count}} 项", { count: chosen.size }) : tr("选择子任务")) : tr("子任务")}</h3>
          <p>{subs.length ? tr("已完成 {{done}}/{{count}}", { done, count: subs.length }) : tr("把事项拆成步骤，仅一层")}</p>
        </div>
        {!viewing && subs.length > 0 && (
          choosing ? (
            <button type="button" className="text-btn" onClick={() => setChosen(null)}>
              {tr("退出", { context: "batch" })}
            </button>
          ) : (
            <Tip label={tr("批量操作")}>
              <button
                type="button"
                className="icon-btn sm"
                onClick={() => {
                  anchor.current = null;
                  setChosen(new Set());
                }}
              >
                <Icon of={ListChecks} />
              </button>
            </Tip>
          )
        )}
      </div>
      {choosing && (
        <div className="subtask-tools">
          <button className="text-btn" onClick={() => setChosen(new Set(all ? [] : subs.map((s) => s.id)))}>
            {all ? tr("全不选") : tr("全选")}
          </button>
          <button className="tonal-btn" disabled={!chosen.size || subs.every((s) => !chosen.has(s.id) || s.done)} onClick={() => setDone(true)}>
            {tr("完成")}
          </button>
          <button className="tonal-btn" disabled={!chosen.size || subs.every((s) => !chosen.has(s.id) || !s.done)} onClick={() => setDone(false)}>
            {tr("取消完成")}
          </button>
          <button className="tonal-btn danger-text" disabled={!chosen.size} onClick={() => void remove()}>
            {tr("删除")}
          </button>
        </div>
      )}
      <div className={`group${choosing ? " choosing" : ""} reorderable`} ref={list}>
        {rows}
        {adding}
      </div>
    </>
  );
}

/** A subtask's title in place, saved as it is left or entered. */
function SubtaskTitle({ title, onSave }: { title: string; onSave(title: string): boolean }) {
  const [value, setValue] = useState(title);
  const cancelled = useRef(false);
  const save = () => {
    if (cancelled.current) {
      cancelled.current = false;
      setValue(title);
      return;
    }
    if (value.trim() === title) return;
    if (!onSave(value)) setValue(title);
  };
  return (
    <input
      className="subtask-input"
      value={value}
      aria-label={tr("子任务")}
      onChange={(e) => setValue(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        } else if (e.key === "Escape") {
          cancelled.current = true;
          e.currentTarget.blur();
        }
      }}
    />
  );
}
