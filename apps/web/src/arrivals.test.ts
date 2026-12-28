import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ARRIVE_MS, HIGHLIGHT_MS, arrivedTasks, justAdded, justArrived } from "./arrivals";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

test("a newly added task rises in and stays highlighted longer, then is forgotten", () => {
  expect(justArrived("a")).toBe(false);
  expect(justAdded("a")).toBe(false);
  arrivedTasks(["a"]);
  expect(justArrived("a")).toBe(true);
  expect(justAdded("a")).toBe(true);
  vi.advanceTimersByTime(ARRIVE_MS * 2);
  expect(justArrived("a")).toBe(false);
  expect(justAdded("a")).toBe(true);
  vi.advanceTimersByTime(HIGHLIGHT_MS - ARRIVE_MS * 2 + 1);
  expect(justAdded("a")).toBe(false);
});

test("an empty list of arrivals keeps nothing", () => {
  arrivedTasks([]);
  expect(justAdded("a")).toBe(false);
});
