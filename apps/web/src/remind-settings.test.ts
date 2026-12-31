import { expect, test } from "vitest";
import type { Prefs } from "./api/types/Prefs";
import { Board } from "./domain/board";
import { defaultReminders, dueWithDefaults, jobReminders } from "./remind-settings";
import { Store } from "./sync/store";

const ME = "019a4b2c-0000-7000-8000-0000000000ee";

function board(prefs: Prefs) {
  const { prefs: _, ...base } = Store.empty().base;
  return new Board({ ...base, prefs }, { today: "2026-12-26", time: "09:00" }, ME);
}

test("hidden default reminders of older accounts do not apply", () => {
  const b = board({
    reminders: {
      timed: [],
      dated: [],
      timed_from: [{ before: 60 }],
      dated_from: [{ days: 0, time: "09:00" }],
      timed_start: [{ before: 60 }],
      dated_start: [{ days: 0, time: "09:00" }],
    },
  });
  expect(defaultReminders(b)).toEqual({ timed: [], dated: [] });
  expect(dueWithDefaults(b, "2026-12-26", undefined, "09:00")).toEqual({ date: "2026-12-26", from: { date: "2026-12-26", time: "09:00" } });
  expect(jobReminders(b)).toBeUndefined();
});

test("the date-only setting does not add reminders to new tasks", () => {
  const b = board({ reminders: { timed: [], dated: [{ days: 0, time: "09:00" }] } });
  expect(dueWithDefaults(b, "2026-12-26")).toEqual({ date: "2026-12-26" });
  expect(jobReminders(b)).toBeUndefined();
});
