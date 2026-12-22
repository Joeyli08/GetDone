import { expect, test } from "vitest";
import { MORE, arranged, keyAt } from "./page-order";

const own = ["calendar", "folders", "settings"];
const kept = (k: { bar?: string[]; order?: string[] } = {}) => ({ order: [], hidden: [], last: null, ...k });

test("the plugins' pages go into 更多, the newest last, behind those put in order", () => {
  const here = ["today", "starred", "planned", ...own, "a/x main", "b/y main", "c/z main"];
  expect(arranged(kept(), here)).toEqual({
    bar: ["today", "starred", "planned", MORE],
    more: ["calendar", "folders", "settings", "a/x main", "b/y main", "c/z main"],
  });
  expect(arranged(kept({ order: ["c/z main", "a/x main"] }), here).more).toEqual(["c/z main", "a/x main", "calendar", "folders", "settings", "b/y main"]);
});

test("a page moved off the tab bar is in 更多 where it was put; one of a plugin off keeps its place", () => {
  const here = [...own, "a/x main"];
  const k = kept({ bar: ["gone/p main", "a/x main", "folders", MORE, "settings"], order: ["calendar"] });
  expect(arranged(k, here)).toEqual({ bar: ["a/x main", "folders", MORE, "settings"], more: ["calendar"] });
  expect(arranged(k, [...here, "gone/p main"]).bar).toEqual(["gone/p main", "a/x main", "folders", MORE, "settings"]);
});

test("the old 待办 page is no longer here, so an old bar keeps it out", () => {
  const k = kept({ bar: ["next", "folders", MORE, "settings"] });
  expect(arranged(k, [...own, "a/x main"])).toEqual({ bar: ["folders", MORE, "settings"], more: ["calendar", "a/x main"] });
});

test("a plugin back on finding the tab bar full puts its page first in 更多", () => {
  const k = kept({ bar: ["today", "starred", "a/x main", "folders", MORE, "settings", "b/y main"], order: ["calendar"] });
  expect(arranged(k, ["today", "starred", "planned", ...own, "a/x main", "b/y main"])).toEqual({
    bar: ["today", "starred", "folders", MORE, "settings"],
    more: ["a/x main", "b/y main", "calendar", "planned"],
  });
});

test("what was done and just added belongs to 列表", () => {
  const all = { calendar: true };
  expect(keyAt("/today", all)).toBe("today");
  expect(keyAt("/starred", all)).toBe("starred");
  expect(keyAt("/planned", { calendar: false })).toBe("planned");
  expect(keyAt("/done", all)).toBe("folders");
  expect(keyAt("/added/m1", all)).toBe("folders");
  expect(keyAt("/attachments", all)).toBe("folders");
  expect(keyAt("/plugins/someone/todo.plus/main", all)).toBe("someone/todo.plus main");
});

test("an address of no page here shows 今日待办", () => {
  expect(keyAt("/", { calendar: true })).toBe("today");
  expect(keyAt("/calendar", { calendar: false })).toBe("today");
  expect(keyAt("/calendar", { calendar: true })).toBe("calendar");
  expect(keyAt("/agenda", { calendar: true })).toBe("today");
});
