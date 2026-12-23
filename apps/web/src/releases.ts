// The latest release, for what takes its updates from it rather than from a server (docs/design/updates.md):
// from GitHub only; when it times out the app asks the user to copy the releases page address.

/** A release's files on GitHub, as the manifests name them. */
export const GITHUB = "https://github.com/Joeyli08/GetDone/releases";
/** The releases page, to copy and open in a browser when GitHub can't be reached from the app. */
export const RELEASES_PAGE = `${GITHUB}/latest`;
/** The latest release's tag, from the API that allows any origin. */
const LATEST = "https://api.github.com/repos/Joeyli08/GetDone/releases/latest";
/** How long GitHub may take to answer before giving up. */
const PATIENCE_MS = 10_000;

/** `ask` within `PATIENCE_MS`; after that it fails as a timeout, which the app tells the user of. */
async function answered<T>(ask: () => Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  // A promise rather than a signal: the apps' `fetch` (CapacitorHttp) does not take one.
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error(`GitHub took over ${PATIENCE_MS} ms`)), PATIENCE_MS)));
  try {
    return await Promise.race([ask(), late]);
  } finally {
    clearTimeout(timer);
  }
}

async function tag(): Promise<string> {
  const r = await fetch(LATEST);
  if (!r.ok) throw new Error(`${r.url}：${r.status}`);
  return ((await r.json()) as { tag_name: string }).tag_name;
}

/** The latest release's version: `0.1.212`. */
export const latestVersion = () => answered(async () => (await tag()).replace(/^v/, ""));

/** The file `name` of the latest release, as `read` reads it from its address. */
export const latestFile = <T>(name: string, read: (url: string) => Promise<T>) => answered(() => read(`${GITHUB}/latest/download/${name}`));
