/** Chromium's directory picker for choosing where an export goes (docs/local.md). */
interface Window {
  /** The system's text size handed over by the app before the page loads (docs/ui.md#字体和字号). */
  __getdoneSystemTextScale?: number;
  /** Hands the system's text size over as it changes while the app is open: iOS, HarmonyOS. */
  getdoneSetSystemTextScale?(scale: number): void;
  showDirectoryPicker?(options?: { id?: string; mode?: "read" | "readwrite" }): Promise<FileSystemDirectoryHandle>;
}

interface ImportMetaEnv {
  /** The version of the release the web app is built for: see vite.config.ts. */
  readonly WEB_VERSION: string;
  /** Built otherwise than by deploy/build.sh: its version is package.json's, which says nothing. */
  readonly WEB_DEV: boolean;
}

/** A module as the code of a script of its own (vite.config.ts). */
declare module "*?script" {
  const code: string;
  export default code;
}
