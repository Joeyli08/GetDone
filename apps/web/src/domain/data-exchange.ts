// Business-data exchange: export the folders and tasks on this device to a portable JSON file, and
// import them back as mutations. Unlike a backup (docs/local.md), this carries the tasks and their
// folder hierarchy only — it goes through `store.commit`, so the current sync (drive or server)
// carries on after an import, and replace/merge are both possible.

import { v7 as uuidv7 } from "uuid";
import { cmp, type Board } from "./board";
import type { Op } from "../api/types/Op";
import type { Due } from "../api/types/Due";
import type { DueAfter } from "../api/types/DueAfter";
import type { Remind } from "../api/types/Remind";
import type { RemindAt } from "../api/types/RemindAt";
import type { Subtask } from "../api/types/Subtask";
import type { TagStyles } from "../api/types/TagStyles";
import type { SortBy } from "../api/types/SortBy";
import { generateNKeysBetween } from "fractional-indexing";
import { tr } from "../i18n";
import { tar, untar, file as tarFile } from "./tar";

/** The version of the exchange file, so future formats can be read. */
const FORMAT = 1;
/** The name of the data file inside the archive. */
const DATA_FILE = "getdone.json";
const MANIFEST = "backup.json";

/** A folder in the exchange file. `parent` is the parent's index, or null for the root. */
interface XFolder {
  name: string;
  parent: number | null;
  sort_key: string;
  sort_by?: SortBy;
  color?: string | null;
  icon?: string | null;
  description?: string;
}

/** A task in the exchange file. `folder` is the folder's index, or null for the root. */
export interface XTask {
  folder: number | null;
  title: string;
  description?: string;
  start?: string | null;
  start_time?: string;
  due?: Due | null;
  due_after?: DueAfter;
  start_reminders?: Remind[];
  remind_at?: RemindAt[];
  tags?: string[];
  subtasks?: Subtask[];
  sort_key: string;
  done?: boolean;
  done_at?: number | null;
  paused?: boolean;
}

/** A dependency, by task indices. */
interface XDep {
  before: number;
  after: number;
}

/** A time a repeating task was done, by task index. */
export interface XCompletion {
  task: number;
  due: string;
  done: string;
  again: number;
  deleted?: boolean;
}

export interface ExchangeFile {
  format: number;
  /** Which app wrote the file. Absent in files from before this was added. */
  app?: string;
  exported_at: number;
  folders: XFolder[];
  tasks: XTask[];
  dependencies: XDep[];
  completions?: XCompletion[];
  tag_styles?: TagStyles;
}

/** Builds the portable file from what the board shows. */
export function exportData(board: Board): ExchangeFile {
  const s = board.snapshot;
  // The snapshot's folders come ordered by id, not by where the user put them in the list tree. Put
  // parents before their children, siblings in manual order, so the file itself carries that order
  // even for readers that only walk the array (merging imports, other GetDone readers).
  const byId = new Map(s.folders.map((f) => [f.id, f]));
  const ordered = board.everyFolder().flatMap((id) => {
    const f = id === null ? undefined : byId.get(id);
    return f ? [f] : [];
  });
  const orderedIds = new Set(ordered.map((f) => f.id));
  for (const f of s.folders) if (!orderedIds.has(f.id)) ordered.push(f);
  const folderIndex = new Map(ordered.map((f, i) => [f.id, i]));
  return {
    format: FORMAT,
    app: "getdone",
    exported_at: Date.now(),
    folders: ordered.map((f) => ({
      name: f.name,
      parent: f.parent_id === null ? null : (folderIndex.get(f.parent_id) ?? null),
      sort_key: f.sort_key,
      ...(f.sort_by !== undefined && { sort_by: f.sort_by }),
      ...(f.color !== undefined && { color: f.color }),
      ...(f.icon !== undefined && { icon: f.icon }),
      ...(f.description && { description: f.description }),
    })),
    tasks: s.tasks.map((t) => ({
      folder: t.folder_id === null ? null : (folderIndex.get(t.folder_id) ?? null),
      title: t.title,
      ...(t.description && { description: t.description }),
      ...(t.start != null && { start: t.start }),
      ...(t.start_time !== undefined && { start_time: t.start_time }),
      ...(t.due != null && { due: t.due }),
      ...(t.due_after !== undefined && { due_after: t.due_after }),
      ...(t.start_reminders !== undefined && { start_reminders: t.start_reminders }),
      ...(t.remind_at !== undefined && { remind_at: t.remind_at }),
      ...(t.tags !== undefined && { tags: t.tags }),
      ...(t.subtasks !== undefined && { subtasks: t.subtasks }),
      sort_key: t.sort_key,
      ...(t.done_at !== null && { done: true, done_at: t.done_at }),
      ...(t.paused !== undefined && { paused: t.paused }),
    })),
    dependencies: s.dependencies.flatMap((d) => {
      const before = s.tasks.findIndex((t) => t.id === d.before);
      const after = s.tasks.findIndex((t) => t.id === d.after);
      return before >= 0 && after >= 0 ? [{ before, after }] : [];
    }),
    completions: s.completions.flatMap((c) => {
      const task = s.tasks.findIndex((t) => t.id === c.task_id);
      return task >= 0 && !c.deleted ? [{ task, due: c.due, done: c.done, again: c.again }] : [];
    }),
    ...(s.prefs?.tag_styles !== undefined && { tag_styles: s.prefs.tag_styles }),
  };
}

/** Reads and validates a file. Throws a user-facing message when it is not a GetDone exchange file. */
export function parseImport(text: string): ExchangeFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(tr("文件不是有效的 JSON。"));
  }
  if (!data || typeof data !== "object") throw new Error(tr("文件内容不正确。"));
  const f = data as ExchangeFile;
  if (f.format !== FORMAT) throw new Error(tr("不支持的导入文件格式（版本 {{v}}）。", { v: String(f.format) }));
  if (!Array.isArray(f.folders) || !Array.isArray(f.tasks)) throw new Error(tr("文件缺少列表或任务数据。"));
  return f;
}

/** Packs the exchange file into a tar whose layout mirrors a GetDone local backup: a `backup.json`
 * manifest, the data file, and a `files/` entry, matching the familiar shape of a GetDone backup. */
export function toTar(data: ExchangeFile): Uint8Array {
  const manifest = new TextEncoder().encode(JSON.stringify({ format: 1, app: "getdone" }));
  const body = new TextEncoder().encode(JSON.stringify(data, null, 2));
  return tar([
    { name: MANIFEST, data: manifest, dir: false },
    { name: DATA_FILE, data: body, dir: false },
    { name: "files/", data: new Uint8Array(), dir: true },
  ]);
}

/**
 * Reads a GetDone exchange file:
 *  - a GetDone exchange tar (`backup.json` + `getdone.json`),
 *  - a bare JSON file from an earlier GetDone export.
 */
export async function parseExchange(bytes: Uint8Array): Promise<ExchangeFile> {
  const text = new TextDecoder().decode(bytes);
  const trimmed = text.trimStart();

  // A bare JSON file (an earlier GetDone export).
  if (trimmed.startsWith("{")) return parseImport(text);

  // A tar: find the data file by name.
  let entries;
  try {
    entries = untar(bytes);
  } catch {
    throw new Error(tr("无法识别的导入文件。"));
  }
  const data = tarFile(entries, DATA_FILE);
  if (!data) throw new Error(tr("导入文件中没有找到数据。"));
  const f = parseImport(new TextDecoder().decode(data));
  return { ...f, app: f.app ?? "getdone" };
}

/** What the user chose for an import. */
export type ImportMode = "replace" | "merge";

/** Turns what the user owns into deletions: their tasks at the root and their own lists (whose deletion
 * takes everything inside with it), their AI organizing jobs, and the list and tag preferences that point
 * at them. Data in lists others shared with them, account settings and appearance stay. */
export function clearDataOps(board: Board): Op[] {
  const s = board.snapshot;
  const ops: Op[] = [];
  for (const job of s.ai_jobs) ops.push({ op: "ai_job.delete", id: job.id });
  for (const task of s.tasks) if (task.folder_id === null) ops.push({ op: "task.purge", id: task.id });
  for (const task of board.trash()) if (task.folder_id === null) ops.push({ op: "task.purge", id: task.id });
  for (const folder of s.folders) if (folder.parent_id === null && board.ownerOf(folder.id) === board.me) ops.push({ op: "folder.delete", id: folder.id });
  if (s.prefs) {
    ops.push({
      op: "prefs.set",
      tag_styles: null,
      filters: null,
      hidden_from_next: null,
      calendar_only_mine: null,
      add_to: null,
      root_name: null,
      root_color: null,
      root_icon: null,
      root_sort_by: null,
    });
  }
  return ops;
}

/** Turns a parsed file into mutations. `board` is the data to replace or merge into. */
export function importOps(data: ExchangeFile, board: Board, mode: ImportMode): Op[] {
  const ops: Op[] = [];
  const s = board.snapshot;

  if (mode === "replace") {
    // Delete tasks first (a folder can't be deleted while it holds tasks), then the root folders.
    for (const t of s.tasks) ops.push({ op: "task.purge", id: t.id });
    for (const t of board.trash()) ops.push({ op: "task.purge", id: t.id });
    for (const f of s.folders) if (f.parent_id === null) ops.push({ op: "folder.delete", id: f.id });
  }

  // New ids for everything imported, so merge never collides and replace starts clean.
  const folderIds = data.folders.map(() => uuidv7());

  // Siblings keep the file's manual order: by sort_key, then by their place in files without one.
  // That order decides both which folder is made first and the fresh keys merge gives them.
  const parentOf = (i: number): number | null => {
    const parent = data.folders[i].parent;
    return typeof parent === "number" && Number.isInteger(parent) && parent >= 0 && parent < data.folders.length && parent !== i ? parent : null;
  };
  const siblings = new Map<number | null, number[]>();
  for (let i = 0; i < data.folders.length; i++) {
    const parent = parentOf(i);
    const list = siblings.get(parent);
    if (list) list.push(i);
    else siblings.set(parent, [i]);
  }
  for (const list of siblings.values()) list.sort((a, b) => cmp(data.folders[a].sort_key, data.folders[b].sort_key) || a - b);

  // Make parents before their subfolders, whatever order the file lists them in.
  const folderOrder: number[] = [];
  const visited = new Set<number>();
  const visit = (parent: number | null) => {
    for (const i of siblings.get(parent) ?? []) {
      if (visited.has(i)) continue;
      visited.add(i);
      folderOrder.push(i);
      if (siblings.has(i)) visit(i);
    }
  };
  visit(null);
  // Folders in a cycle have no root to reach them; still make each once.
  for (let i = 0; i < data.folders.length; i++) {
    if (visited.has(i)) continue;
    visited.add(i);
    folderOrder.push(i);
    visit(i);
  }

  // In merge mode, append at the end under each parent in the order above; in replace mode keep the
  // file's keys as they are.
  const folderKeys = new Map<number, string>();
  if (mode === "merge") {
    for (const [parent, list] of siblings) {
      const existing = parent === null ? s.folders.filter((f) => f.parent_id === null).map((f) => f.sort_key) : [];
      const max = existing.reduce<string | null>((m, k) => (m === null || cmp(k, m) > 0 ? k : m), null);
      const keys = generateNKeysBetween(max, null, list.length);
      list.forEach((i, n) => folderKeys.set(i, keys[n]));
    }
  }

  for (const i of folderOrder) {
    const f = data.folders[i];
    const parentIndex = parentOf(i);
    const parent = parentIndex === null ? null : folderIds[parentIndex];
    ops.push({
      op: "folder.create",
      id: folderIds[i],
      name: f.name,
      ...(parent && { parent_id: parent }),
      sort_key: mode === "replace" ? f.sort_key : folderKeys.get(i)!,
      ...(f.sort_by !== undefined && { sort_by: f.sort_by }),
      ...(f.color !== undefined && { color: f.color as never }),
      ...(f.icon !== undefined && { icon: f.icon as never }),
      ...(f.description !== undefined && { description: f.description as never }),
    });
  }

  const taskIds = data.tasks.map(() => uuidv7());
  const taskKeySeq = new Map<number | null, string[]>();
  const seenTask = new Map<number | null, number>();
  // Completion records of repeating tasks, by task index, for tasks whose history can be replayed.
  const histories = new Map<number, XCompletion[]>();
  for (const c of data.completions ?? []) {
    if (c.deleted || !Number.isInteger(c.task) || c.task < 0 || c.task >= data.tasks.length) continue;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(c.due) || !/^\d{4}-\d{2}-\d{2}$/.test(c.done)) continue;
    histories.set(c.task, [...(histories.get(c.task) ?? []), c]);
  }
  data.tasks.forEach((t, i) => {
    const folder = t.folder === null ? null : (folderIds[t.folder] ?? null);
    const indexInParent = seenTask.get(t.folder) ?? 0;
    seenTask.set(t.folder, indexInParent + 1);
    let sortKey: string;
    if (mode === "replace") sortKey = t.sort_key;
    else {
      if (!taskKeySeq.has(t.folder)) {
        const existing = s.tasks.filter((x) => x.folder_id === folder).map((x) => x.sort_key);
        taskKeySeq.set(t.folder, generateNKeysBetween(existing.length ? existing.reduce((a, b) => (a > b ? a : b)) : null, null, data.tasks.filter((x) => x.folder === t.folder).length));
      }
      sortKey = taskKeySeq.get(t.folder)![indexInParent];
    }
    ops.push({
      op: "task.create",
      id: taskIds[i],
      title: t.title,
      ...(folder && { folder_id: folder }),
      ...(t.description !== undefined && { description: t.description as never }),
      ...(t.start != null && { start: t.start as never }),
      ...(t.start_time != null && { start_time: t.start_time as never }),
      ...(t.due != null && { due: t.due }),
      ...(t.due_after !== undefined && { due_after: t.due_after }),
      ...(t.start_reminders !== undefined && { start_reminders: t.start_reminders }),
      ...(t.remind_at !== undefined && { remind_at: t.remind_at }),
      ...(t.tags !== undefined && { tags: t.tags as never }),
      ...(t.subtasks !== undefined && { subtasks: t.subtasks as never }),
      sort_key: sortKey,
      ...(t.done && { done: true, ...(t.done_at != null && { done_at: t.done_at }) }),
    });
    // A repeating task still open: replay its completion history, each time a done occurrence on its own
    // date, then put its due date back where the file has it. This is how 已完成 gets each date's row.
    const records = histories.get(i);
    if (records?.length && !t.done && t.due?.repeat) {
      const seen = new Set<string>();
      const sorted = [...records].sort((a, b) => a.due.localeCompare(b.due) || a.again - b.again || a.done.localeCompare(b.done));
      for (const c of sorted) {
        const key = `${c.due}#${c.again}`;
        if (seen.has(key)) continue;
        seen.add(key);
        ops.push({ op: "task.update", id: taskIds[i], due: { ...t.due, date: c.due }, done: true, today: c.done });
      }
      // Some repeat rules end on their last time; keep the imported task open as the file has it.
      ops.push({ op: "task.update", id: taskIds[i], done: false, due: t.due, ...(t.start != null && { start: t.start as never }) });
    }
    // `paused` is not a field of task.create; set it with a follow-up update.
    if (t.paused !== undefined) ops.push({ op: "task.update", id: taskIds[i], paused: t.paused });
  });

  for (const d of data.dependencies) {
    const before = taskIds[d.before];
    const after = taskIds[d.after];
    if (before && after) ops.push({ op: "dep.add", before, after });
  }

  return ops;
}
