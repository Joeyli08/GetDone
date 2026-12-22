import { vi } from "vitest";

// Node gives tests no localStorage (only with a file to keep it in): one in memory for each file.
class MemoryStorage {
  private items = new Map<string, string>();
  get length() {
    return this.items.size;
  }
  key = (index: number) => [...this.items.keys()][index] ?? null;
  getItem = (key: string) => this.items.get(key) ?? null;
  setItem = (key: string, value: string) => void this.items.set(key, value);
  removeItem = (key: string) => void this.items.delete(key);
  clear = () => this.items.clear();
}

vi.stubGlobal("localStorage", new MemoryStorage());
// Nor a page, whose language the app's modules set as they load.
vi.stubGlobal("document", { documentElement: {} });
// Nor an address, which plugins/safety.ts reads as it loads.
vi.stubGlobal("location", new URL("http://localhost/"));

// In Chinese, which the code is written in, unless a test sets another before it loads the app's modules:
// a test that clears the storage falls back to the system's language.
Object.defineProperty(navigator, "languages", { value: ["zh-CN"] });

// Node 22 has no Web Locks; the synchronization tests need the same named-lock queue as a browser.
if (!navigator.locks) {
  type Waiting = { name: string; run(): void };
  const tails = new Map<string, Promise<void>>();
  const waiting: Waiting[] = [];
  const held: { name: string }[] = [];
  const pump = () => {
    for (let i = 0; i < waiting.length; i++) {
      const next = waiting[i];
      if (!tails.has(next.name)) {
        waiting.splice(i, 1);
        held.push({ name: next.name });
        tails.set(next.name, Promise.resolve().then(next.run).finally(() => {
          held.splice(held.findIndex((l) => l.name === next.name), 1);
          tails.delete(next.name);
          pump();
        }));
        break;
      }
    }
  };
  Object.defineProperty(navigator, "locks", {
    value: {
      request<T>(name: string, callback: () => T | Promise<T>): Promise<T> {
        return new Promise<T>((resolve, reject) => {
          waiting.push({ name, run: () => Promise.resolve().then(callback).then(resolve, reject) });
          pump();
        });
      },
      async query() {
        return { held: held.map((l) => ({ ...l, mode: "exclusive" })), pending: waiting.map((l) => ({ name: l.name, mode: "exclusive" })) };
      },
    },
  });
}
