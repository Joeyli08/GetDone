import { beforeEach, expect, test, vi } from "vitest";
import { latestFile, latestVersion } from "./releases";

const GITHUB_LATEST = "https://api.github.com/repos/Joeyli08/GetDone/releases/latest";
const GITHUB_FILE = "https://github.com/Joeyli08/GetDone/releases/latest/download/android.json";

/** What each address answers, as JSON; `never` for one that never does. Others are out of reach. */
const answers = new Map<string, unknown>();
const asked: string[] = [];
vi.stubGlobal("fetch", (url: string) => {
  asked.push(url);
  if (answers.get(url) === "never") return new Promise(() => {});
  return answers.has(url) ? Promise.resolve(Response.json(answers.get(url))) : Promise.reject(new TypeError("Failed to fetch"));
});

const read = async (url: string) => (await fetch(url)).json();

beforeEach(() => {
  answers.clear();
  asked.length = 0;
});

test("the latest release's file comes from GitHub, with no fallback", async () => {
  answers.set(GITHUB_FILE, { versionName: "0.1.701" });
  expect(await latestFile("android.json", read)).toEqual({ versionName: "0.1.701" });
  expect(asked).toEqual([GITHUB_FILE]);
});

test("GitHub taking over 10 s fails, and no other place is asked", async () => {
  vi.useFakeTimers();
  answers.set(GITHUB_LATEST, "never");
  const version = expect(latestVersion()).rejects.toThrow(/10/);
  await vi.advanceTimersByTimeAsync(9_999);
  expect(asked).toEqual([GITHUB_LATEST]);
  await vi.advanceTimersByTimeAsync(1);
  await version;
  expect(asked).toEqual([GITHUB_LATEST]);
  vi.useRealTimers();
});
