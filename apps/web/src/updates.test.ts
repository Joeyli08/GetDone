import { expect, test, vi } from "vitest";
import { newer } from "./updates";

test("versions compare by their numbers", () => {
  expect(newer("0.1.150", "0.1.145")).toBe(true);
  expect(newer("0.1.145", "0.1.145")).toBe(false);
  expect(newer("0.1.99", "0.1.100")).toBe(false);
  expect(newer("0.2.0", "0.1.999")).toBe(true);
});

// iOS, signed in to a server: the version SideStore can install, from the server's release once it passes it on
// (docs/design/updates.md#经服务器取-release-的文件), before that from the latest release.
test.each([
  ["1.1.1127", "https://todo.example.com/app/github/sidestore.json"],
  ["1.1.1126", "https://github.com/Joeyli08/GetDone/releases/latest/download/sidestore.json"],
  [null, "https://github.com/Joeyli08/GetDone/releases/latest/download/sidestore.json"],
])("iOS with a server of %s looks at %s", async (server, url) => {
  vi.resetModules();
  vi.doMock("./api/http", async (real) => ({ ...(await real<typeof import("./api/http")>()), app: "ios", phoneApp: true, serverUrl: () => "https://todo.example.com" }));
  vi.doMock("./native", () => ({ GetDone: { appInfo: async () => ({ version: "1.1.1100", native: 1100 }) } }));
  const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ apps: [{ versions: [{ version: "1.1.1127", buildVersion: "1127" }] }] }));
  const updates = await import("./updates");
  await updates.check({ local: false, server, now: true });
  expect(fetched.mock.calls.map(([u]) => u)).toEqual([url]);
  fetched.mockRestore();
  vi.doUnmock("./api/http");
  vi.doUnmock("./native");
});

// Android, signed in to a server: the APK from the server's image; in local mode from the latest release.
test.each([
  [false, "1.1.1127", "https://todo.example.com/app/android.json"],
  [true, null, "https://github.com/Joeyli08/GetDone/releases/latest/download/android.json"],
])("Android (local: %s) looks at %s", async (local: boolean, server: string | null, url: string) => {
  vi.resetModules();
  vi.doMock("./api/http", async (real) => ({ ...(await real<typeof import("./api/http")>()), app: "android", phoneApp: true, serverUrl: () => "https://todo.example.com" }));
  vi.doMock("./native", () => ({ GetDone: { appInfo: async () => ({ version: "1.1.1100", native: 1100 }), updateWeb: async () => ({ staged: false }) } }));
  const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
    Response.json({ native: 1127, versionName: "1.1.1127", url: local ? "https://github.com/Joeyli08/GetDone/releases/download/v1.1.1127/GetDone-1.1.1127-android.apk" : "app/GetDone.apk" }),
  );
  const updates = await import("./updates");
  await updates.check({ local, server, now: true });
  expect(fetched.mock.calls.map(([u]) => u)).toEqual([url]);
  fetched.mockRestore();
  vi.doUnmock("./api/http");
  vi.doUnmock("./native");
});

test("Android saves the APK of a release from GitHub first, or from AtomGit when it has to", async () => {
  vi.resetModules();
  localStorage.clear();
  vi.doMock("./api/http", async (real) => ({ ...(await real<typeof import("./api/http")>()), app: "android", phoneApp: true, serverUrl: () => "https://todo.example.com" }));
  const save = vi.fn(async () => ({ saved: "GetDone-1.1.1127-android.apk", elsewhere: true }));
  vi.doMock("./native", () => ({ GetDone: { saveApk: save, addListener: async () => ({ remove: async () => {} }) } }));
  const updates = await import("./updates");
  await updates.saveApk({ version: "1.1.1127", url: "https://github.com/Joeyli08/GetDone/releases/download/v1.1.1127/GetDone-1.1.1127-android.apk" }, () => {});
  expect(save).toHaveBeenCalledWith({
    name: "GetDone-1.1.1127-android.apk",
    url: "https://github.com/Joeyli08/GetDone/releases/download/v1.1.1127/GetDone-1.1.1127-android.apk",
    elsewhere: "https://atomgit.com/Joeyli08/GetDone/releases/download/v1.1.1127/GetDone-1.1.1127-android.apk",
  });
  expect(localStorage.getItem("getdone.releasesFrom")).toBe("atomgit");
  localStorage.clear();
  vi.doUnmock("./api/http");
  vi.doUnmock("./native");
});
