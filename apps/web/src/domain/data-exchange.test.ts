import { expect, test } from "vitest";
import { type Data, apply, fromSnapshot, toSnapshot } from "./apply";
import { Board } from "./board";
import { type ExchangeFile, exportData, importOps } from "./data-exchange";

const ME = "019a4b2c-0000-7000-8000-0000000000ee";
const id = (n: number) => `019a4b2c-0000-7000-8000-${String(n).padStart(12, "0")}`;
const NOW = { today: "2026-11-20" };
const cx = { me: ME, now: 1000, local: { today: "2026-11-20" }, effectsOf: () => undefined, effectsAfter: () => [], pluginOf: () => null, lastDone: () => undefined };
const board = (d: Data) => new Board(toSnapshot(d), NOW, ME);

const empty = () => ({
  folders: [],
  tasks: [],
  dependencies: [],
  completions: [],
  attachments: [],
  ai_jobs: [],
  shares: [],
  people: [],
  prefs: {},
  plugins: [],
  plugin_data: [],
  plugin_badges: [],
  plugin_marks: [],
  plugin_cards: [],
  reminder_handles: [],
  next_order: [],
});

const folder = (n: number, name: string, sort_key: string, parent_id: string | null = null) => ({
  id: id(n),
  parent_id,
  name,
  sort_key,
  color: null,
  icon: null,
  description: "",
  created_at: 0,
  updated_at: 0,
});

test("export lists folders in tree order, parents before children, and replace import keeps it", () => {
  // As the server's snapshot gives them: by id, which is creation order, not by where they sit in the tree.
  const d = fromSnapshot({
    ...empty(),
    folders: [
      folder(1, "A", "a2"),
      folder(2, "B", "a0"),
      folder(3, "C", "a1"),
      folder(4, "B 二", "a1", id(2)),
      folder(5, "B 一", "a0", id(2)),
    ],
    tasks: [task(9, "在 A", id(1))],
  });
  const file = exportData(board(d));
  expect(file.folders.map((f) => f.name)).toEqual(["B", "B 一", "B 二", "C", "A"]);
  expect(file.folders.map((f) => f.sort_key)).toEqual(["a0", "a0", "a1", "a1", "a2"]);
  expect(file.folders[0].parent).toBe(null);
  expect([file.folders[1].parent, file.folders[2].parent]).toEqual([0, 0]);
  // Tasks point at the folder's new place in the file.
  expect(file.tasks[0].folder).toBe(4);

  const fresh = fromSnapshot(empty());
  apply(fresh, importOps(file, board(fresh), "replace"), cx);
  const b = board(fresh);
  expect(b.subfolders(null).map((f) => f.name)).toEqual(["B", "C", "A"]);
  const bFolder = b.subfolders(null).find((f) => f.name === "B")!;
  expect(b.subfolders(bFolder.id).map((f) => f.name)).toEqual(["B 一", "B 二"]);
  expect(b.contents(b.subfolders(null).find((f) => f.name === "A")!.id).map((t) => t.title)).toEqual(["在 A"]);
});

test("merge import appends imported lists in their own order, parents before children", () => {
  const target = fromSnapshot({ ...empty(), folders: [folder(20, "已有", "a0")] });
  const targetBoard = board(target);
  // A file whose array is neither in tree order nor parent-first; its sort keys say where each list goes.
  const file: ExchangeFile = {
    format: 1,
    exported_at: 0,
    folders: [
      { name: "第一", parent: null, sort_key: "a0" },
      { name: "第三 二", parent: 3, sort_key: "a1" },
      { name: "第三 一", parent: 3, sort_key: "a0" },
      { name: "第三", parent: null, sort_key: "a2" },
      { name: "第二", parent: null, sort_key: "a1" },
    ],
    tasks: [{ folder: 3, title: "在第三", sort_key: "a0" }],
    dependencies: [],
  };
  const ops = importOps(file, targetBoard, "merge");
  const parentAt = ops.findIndex((o) => o.op === "folder.create" && o.name === "第三");
  const childAt = ops.findIndex((o) => o.op === "folder.create" && o.name === "第三 一");
  expect(parentAt).toBeGreaterThanOrEqual(0);
  expect(childAt).toBeGreaterThan(parentAt);

  apply(target, ops, cx);
  const b = board(target);
  expect(b.subfolders(null).map((f) => f.name)).toEqual(["已有", "第一", "第二", "第三"]);
  const third = b.subfolders(null).find((f) => f.name === "第三")!;
  expect(b.subfolders(third.id).map((f) => f.name)).toEqual(["第三 一", "第三 二"]);
  expect(b.contents(third.id).map((t) => t.title)).toEqual(["在第三"]);
});

function task(n: number, title: string, folder_id: string | null) {
  return {
    id: id(n),
    number: n,
    folder_id,
    title,
    description: "",
    start: null,
    due: null,
    sort_key: "a0",
    done_at: null,
    deleted_at: null,
    paused: false,
    created_at: 0,
    updated_at: 0,
    created_by: ME,
    updated_by: ME,
    assignees: [],
    created_via: null,
    updated_via: null,
  };
}
