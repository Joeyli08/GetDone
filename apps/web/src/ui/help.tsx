// Links out of the app: into the website's guide (apps/site), which explains at length what the app
// says briefly, and to the code. Opened outside the app: the desktop app and Android hand such links to the browser.

import type { ReactNode } from "react";
import { language } from "../i18n";

/** The website in Chinese, or else in English, whose pages and sections are named the same
 * (docs/design/languages.md#官网readme-和更新日志). */
const SITE = `https://joeyli08.github.io/GetDone/${language === "zh" ? "" : "en/"}`;

export const GUIDE = `${SITE}guide/`;

/** The code, where users who like the app can star it. */
export const REPOSITORY = "https://github.com/Joeyli08/GetDone";

/** A link to the page `to` of the guide, such as `ai` or `#modes` (the guide's first page). */
export function Help({ to, children }: { to: string; children: ReactNode }) {
  return (
    <a className="help" href={GUIDE + to} target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}
