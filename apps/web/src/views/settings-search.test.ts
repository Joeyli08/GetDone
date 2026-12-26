// The settings' search: by a setting's name, a word for it, or its page, every word of the query matching.

import { expect, test } from "vitest";
import type { SettingsSection } from "./nav";
import { searchSettings } from "./settings-search";

const titles: Partial<Record<SettingsSection, string>> = {
  account: "账号",
  appearance: "外观",
  lists: "列表",
  reminders: "提醒",
  about: "关于",
  system: "系统",
};
const all = new Set<SettingsSection>([
  "account",
  "import",
  "export",
  "local",
  "webdav",
  "server",
  "log",
  "index",
  "appearance",
  "lists",
  "chain",
  "tags",
  "reminders",
  "widget",
  "plugins",
  "ai",
  "attachments",
  "guide",
  "about",
  "open-source",
  "thanks",
  "lock",
  "system",
  "trash",
]);
const sectionTitle = (s: SettingsSection) => titles[s] ?? s;

test("a setting is found by its name, the closest first", () => {
  const found = searchSettings("完成音效", all, sectionTitle);
  expect(found[0]).toMatchObject({ section: "lists", label: "完成音效" });
});

test("a word the setting is known by finds it too", () => {
  const found = searchSettings("深色", all, sectionTitle);
  expect(found[0]).toMatchObject({ section: "appearance", label: "明暗" });
});

test("every word must match, in the setting or its page", () => {
  const found = searchSettings("提醒 隐藏", all, sectionTitle);
  expect(found[0]).toMatchObject({ section: "reminders", label: "隐藏通知内容" });
  expect(searchSettings("没有这个设置", all, sectionTitle)).toEqual([]);
});

test("settings of pages not available here are left out", () => {
  const withoutAccount = new Set<SettingsSection>([...all].filter((s) => s !== "account"));
  expect(searchSettings("修改密码", all, sectionTitle)[0]).toMatchObject({ section: "account" });
  expect(searchSettings("修改密码", withoutAccount, sectionTitle)).toEqual([]);
});

test("the tutorial is found as 教程 and tutorial", () => {
  expect(searchSettings("教程", all, sectionTitle)[0]).toMatchObject({ section: "guide", label: "教程" });
  expect(searchSettings("tutorial", all, sectionTitle)[0]).toMatchObject({ section: "guide", label: "教程" });
});
