import { expect, test, vi } from "vitest";
import { newer } from "./updates";

test("versions compare by their numbers", () => {
  expect(newer("0.1.150", "0.1.145")).toBe(true);
  expect(newer("0.1.145", "0.1.145")).toBe(false);
  expect(newer("0.1.99", "0.1.100")).toBe(false);
  expect(newer("0.2.0", "0.1.999")).toBe(true);
});

// App installers come from the latest release, whether signed in to a server or in local mode
// (docs/design/updates.md).
test.each(["1.1.1127", "1.1.1126", null])("iOS with a server of %s looks at the latest release", async (server) => {
  vi.resetModules();
  vi.doMock("./api/http", async (real) => ({ ...(await real<typeof import("./api/http")>()), app: "ios", phoneApp: true, serverUrl: () => "https://todo.example.com" }));
  vi.doMock("./native", () => ({ GetDone: { appInfo: async () => ({ version: "1.1.1100", native: 1100 }) } }));
  const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ apps: [{ versions: [{ version: "1.1.1127", buildVersion: "1127" }] }] }));
  const updates = await import("./updates");
  await updates.check({ local: false, server, now: true });
  expect(fetched.mock.calls.map(([u]) => u)).toEqual(["https://github.com/Joeyli08/GetDone/releases/latest/download/sidestore.json"]);
  fetched.mockRestore();
  vi.doUnmock("./api/http");
  vi.doUnmock("./native");
});

test("Android with a server looks at the latest release for its APK", async () => {
  vi.resetModules();
  vi.doMock("./api/http", async (real) => ({ ...(await real<typeof import("./api/http")>()), app: "android", phoneApp: true, serverUrl: () => "https://todo.example.com" }));
  vi.doMock("./native", () => ({ GetDone: { appInfo: async () => ({ version: "1.1.1100", native: 1100 }), updateWeb: async () => ({ staged: false }) } }));
  const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ versionName: "1.1.1127", url: "https://github.com/Joeyli08/GetDone/releases/download/v1.1.1127/GetDone-1.1.1127-android.apk" }));
  const updates = await import("./updates");
  await updates.check({ local: false, server: "1.1.1127", now: true });
  expect(fetched.mock.calls.map(([u]) => u)).toEqual(["https://github.com/Joeyli08/GetDone/releases/latest/download/android.json"]);
  fetched.mockRestore();
  vi.doUnmock("./api/http");
  vi.doUnmock("./native");
});
