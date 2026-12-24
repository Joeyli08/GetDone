import { expect, test } from "vitest";
import type { Task } from "../api/types/Task";
import type { TaskId } from "../api/types/TaskId";
import { PIN } from "../domain/tags";
import { TODAY_PATH, askableBatch, askableOnComplete } from "./today-prompt";

const task = (extra: Partial<Task> = {}): Task => ({
  id: "t1" as TaskId,
  number: 1,
  folder_id: null,
  title: "交报告",
  description: "",
  done_at: null,
  deleted_at: null,
  start: null,
  due: null,
  sort_key: "a1",
  created_at: 0,
  updated_at: 0,
  assignees: [],
  created_by: "me",
  updated_by: "me",
  created_via: null,
  updated_via: null,
  ...extra,
});

// A. 判定触发：无日期任务
test("a task with no due date completed on 今日待办 asks to set its date to today", () => {
  expect(askableOnComplete(task(), TODAY_PATH)).toBe(true);
  expect(askableOnComplete(task({ tags: [PIN] as Task["tags"] }), TODAY_PATH)).toBe(true);
});

// A2. 判定不触发：有日期任务
test("a task that already has a due date is not asked about", () => {
  expect(askableOnComplete(task({ due: { date: "2026-12-21" } }), TODAY_PATH)).toBe(false);
});

// A3. 判定不触发：非今日待办页
test("completing on another page is never asked about", () => {
  expect(askableOnComplete(task(), "/")).toBe(false);
  expect(askableOnComplete(task(), "/folders")).toBe(false);
  expect(askableOnComplete(task(), "/calendar")).toBe(false);
  expect(askableOnComplete(task(), "/done")).toBe(false);
});

// A4. 判定不触发：取消完成（重新打开）—— 已完成的任务不能再触发
test("an already completed task is not asked about (reopening never triggers)", () => {
  expect(askableOnComplete(task({ done_at: 123 }), TODAY_PATH)).toBe(false);
});

// 暂停与重复任务不触发
test("paused and repeating tasks are not asked about", () => {
  expect(askableOnComplete(task({ paused: true }), TODAY_PATH)).toBe(false);
  expect(askableOnComplete(task({ due: { date: "2026-12-21", repeat: { every: 1, unit: "day", from: "due" } } }), TODAY_PATH)).toBe(false);
});

// A6. 批量筛选无日期任务：只挑出无日期的那 N 项
test("a batch asks only about the tasks with no due date", () => {
  const open = [task({ id: "a" as TaskId }), task({ id: "b" as TaskId, due: { date: "2026-12-21" } }), task({ id: "c" as TaskId })];
  expect(askableBatch(open, TODAY_PATH).map((t) => t.id)).toEqual(["a", "c"]);
  expect(askableBatch(open, "/")).toEqual([]);
});
