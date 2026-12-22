// The task index, in the settings: every task with its #number, to look one up by what it says or by
// when it happened. Results are shown with their details, the number among them, as nowhere else is.

import { KeyRound, User } from "lucide-react";
import { useMemo, useState } from "react";
import { useSearchParams } from "wouter";
import type { Task } from "../api/types/Task";
import type { Board, Status } from "../domain/board";
import { day, formatDay, formatMoment, isoDate, startLabel, upperFirst } from "../domain/dates";
import { PIN, STAR, finds, searching } from "../domain/tags";
import { useView } from "../session";
import { Box, Select } from "../ui/controls";
import { useNow } from "../ui/hooks";
import { Icon, Search, X } from "../ui/icons";
import { dueText } from "./detail-head";
import { source } from "./detail-text";
import { TagChips } from "./tags";
import { tr } from "../i18n";

/** Which time of a task the range filters by. */
type TimeField = "created" | "updated" | "due" | "start" | "done";

const TIME_FIELDS: [TimeField, string][] = [
  ["created", tr("创建时间")],
  ["updated", tr("更新时间")],
  ["due", tr("截止日期")],
  ["start", tr("可做时间")],
  ["done", tr("完成时间")],
];

const STATUS: Record<Exclude<Status, "ready">, string> = {
  waiting: tr("等待中"),
  paused: tr("已暂停"),
  done: tr("已完成"),
  dropped: tr("已放弃"),
};

/** How many found tasks are shown at once; the rest come on asking. */
const PAGE = 60;

const dayOf = (ms: number) => isoDate(new Date(ms));

/** `创建于 11月2日 10:29`, `Bob 创建于 …`: when, and by whom when not the user themselves. */
function made(board: Board, user: string, via: string | null, at: number, now: Date) {
  const who = source(board, user, via);
  const when = formatMoment(at, now);
  return who ? tr("{{who}} 创建于 {{when}}", { who, when }) : tr("创建于 {{when}}", { when });
}

/** `，修改于 …`, `，Bob 修改于 …`. */
function edited(board: Board, user: string, via: string | null, at: number, now: Date) {
  const who = source(board, user, via);
  const when = formatMoment(at, now);
  return who ? tr("，{{who}} 修改于 {{when}}", { who, when }) : tr("，修改于 {{when}}", { when });
}

/** The days of `t` that `field` can be in: a task done on days of some, all of them. */
function daysOf(board: Board, t: Task, field: TimeField): string[] {
  switch (field) {
    case "created":
      return [dayOf(t.created_at)];
    case "updated":
      return [dayOf(t.updated_at)];
    case "due":
      return t.due ? [t.due.date] : [];
    case "start":
      return t.start ? [t.start] : [];
    case "done": {
      const days = t.done_at !== null ? [dayOf(t.done_at)] : [];
      for (const c of board.completions(t.id)) if (!c.deleted) days.push(c.done);
      return days;
    }
  }
}

/** Whether `t` has `text` in its title, description, attachments or tags, or is the task `#number` names. */
function matchesText(board: Board, t: Task, text: string, q: ReturnType<typeof searching>): boolean {
  if (!text) return true;
  const ref = /^(?:@[^\s#]+)?#(\d+)$/.exec(text) ?? /^(\d+)$/.exec(text);
  if (ref && t.number === Number(ref[1])) return true;
  return finds(q, t, board.attachments(t.id));
}

export function TaskIndex() {
  const { board } = useView();
  const now = useNow();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(() => params.get("q") ?? "");
  const [field, setField] = useState<TimeField>("created");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [shown, setShown] = useState({ key: "", limit: PAGE });
  const text = query.trim();
  const q = useMemo(() => searching(text), [text]);
  const badRange = from !== "" && to !== "" && from > to;
  const ranged = from !== "" || to !== "";
  const filtering = text !== "" || ranged;
  const hits = useMemo(() => {
    if (badRange) return [];
    return board.snapshot.tasks
      .filter((t) => board.shows(t.folder_id, "tree"))
      .filter((t) => matchesText(board, t, text, q))
      .filter((t) => {
        if (!ranged) return true;
        return daysOf(board, t, field).some((day) => (from === "" || day >= from) && (to === "" || day <= to));
      })
      .sort((a, b) => b.created_at - a.created_at || b.number - a.number);
  }, [board, text, q, field, from, to, ranged, badRange]);
  // A new search or range starts from the first page.
  const key = `${text}\u0000${field}\u0000${from}\u0000${to}`;
  const limit = shown.key === key ? shown.limit : PAGE;
  return (
    <div className="task-index">
      <label className="search task-index-search">
        <Icon of={Search} size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={tr("搜索标题、描述、标签或 #编号")}
          autoComplete="off"
        />
      </label>
      <div className="group settings task-index-filter">
        <Select<TimeField> look="row" label={tr("按时间筛选")} items={TIME_FIELDS} value={field} onChange={setField} />
        <div className="row">
          <div className="row-inner task-index-range">
            <label className="task-index-date">
              <span>{tr("从")}</span>
              <input
                type="date"
                value={from}
                max={to || undefined}
                aria-label={tr("开始日期")}
                onChange={(e) => setFrom(e.target.value)}
              />
            </label>
            <label className="task-index-date">
              <span>{tr("到")}</span>
              <input
                type="date"
                value={to}
                min={from || undefined}
                aria-label={tr("结束日期")}
                onChange={(e) => setTo(e.target.value)}
              />
            </label>
            {ranged && (
              <button
                type="button"
                className="text-btn task-index-clear"
                onClick={() => {
                  setFrom("");
                  setTo("");
                }}
              >
                <Icon of={X} size={16} />
                {tr("清除")}
              </button>
            )}
          </div>
        </div>
      </div>
      {badRange ? (
        <p className="group-note error-text">{tr("开始日期不能晚于结束日期")}</p>
      ) : (
        <>
          <h2 className="group-title">{tr("{{count}} 个结果", { count: hits.length })}</h2>
          {hits.length === 0 ? (
            <p className="empty">{filtering ? tr("没有符合条件的任务") : tr("暂无任务")}</p>
          ) : (
            <>
              <div className="task-index-list">
                {hits.slice(0, limit).map((t) => (
                  <TaskIndexItem key={t.id} board={board} task={t} now={now} />
                ))}
              </div>
              {hits.length > limit && (
                <button className="tonal-btn task-index-more" onClick={() => setShown({ key, limit: limit + PAGE })}>
                  {tr("显示更多（还有 {{count}} 项）", { count: hits.length - limit })}
                </button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}

function TaskIndexItem({ board, task: t, now }: { board: Board; task: Task; now: Date }) {
  const status = board.status(t);
  const start = t.start ? upperFirst(startLabel(t.start, t.start_time, now)) : "";
  const due = dueText(t.due, t.due_after, now);
  const done = t.done_at !== null ? formatMoment(t.done_at, now) : "";
  const records = board.completionsOf(t);
  const doneTimes = board.completions(t.id)
    .filter((c) => !c.deleted)
    .map((c) => upperFirst(formatDay(day(c.done).getTime(), now)));
  const files = board.attachments(t.id);
  const subtasks = t.subtasks ?? [];
  const tags = t.tags?.filter((g) => g !== PIN && g !== STAR) ?? [];
  const label = t.number > 0 ? board.label(t) : "#—";
  return (
    <article className={`task-index-item ${status}`}>
      <div className="task-index-head">
        <span className="task-index-num">{label}</span>
        <span className="task-index-title">{t.title}</span>
        {status !== "ready" && <span className={`pill ${status}`}>{STATUS[status]}</span>}
      </div>
      <dl className="task-index-fields">
        <div>
          <dt>{tr("列表")}</dt>
          <dd>{board.place(t.folder_id)}</dd>
        </div>
        {start && (
          <div>
            <dt>{tr("可做时间")}</dt>
            <dd>{start}</dd>
          </div>
        )}
        {due && (
          <div>
            <dt>{tr("任务时间")}</dt>
            <dd>{due}</dd>
          </div>
        )}
        {done && (
          <div>
            <dt>{t.dropped ? tr("放弃时间") : tr("完成时间")}</dt>
            <dd>{done}</dd>
          </div>
        )}
        {records && (
          <div>
            <dt>{tr("完成记录")}</dt>
            <dd>
              {tr("已完成 {{count}} 次", { count: records.count })}
              {doneTimes.length > 0 && tr("：{{times}}", { times: doneTimes.join(tr("、")) })}
            </dd>
          </div>
        )}
        {files.length > 0 && (
          <div>
            <dt>{tr("附件")}</dt>
            <dd>{files.map((a) => a.name).join(tr("、"))}</dd>
          </div>
        )}
      </dl>
      <p className="task-index-provenance">
        <Icon of={t.created_via ? KeyRound : User} size={14} />
        {made(board, t.created_by, t.created_via, t.created_at, now)}
        {t.updated_at !== t.created_at && edited(board, t.updated_by, t.updated_via, t.updated_at, now)}
      </p>
      {tags.length > 0 && (
        <div className="task-index-tags">
          <TagChips tags={tags} />
        </div>
      )}
      {t.description && <p className="task-index-desc">{t.description}</p>}
      {subtasks.length > 0 && (
        <ul className="task-index-sub">
          {subtasks.map((s) => (
            <li key={s.id}>
              <Box checked={s.done} />
              <span>{s.title}</span>
            </li>
          ))}
        </ul>
      )}
    </article>
  );
}
