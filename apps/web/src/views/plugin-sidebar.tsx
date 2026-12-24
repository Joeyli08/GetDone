// What plugins put in the sidebar (docs/ui/plugins.md#左栏里的内容): a value and shortcuts on each page's item,
// and panels among the pages.

import { type ReactNode, useMemo } from "react";
import { useLocation, useSearchParams } from "wouter";
import { usePanelPlugins } from "../plugins/here";
import { sidebarContents } from "../plugins/sidebar";
import { useView } from "../session";
import { setGroupClosed, useClosedGroups } from "./closed-groups";
import { LookGlyph } from "./folder-look";
import { pluginPageUrl } from "./nav";
import { type PanelOf, panelsAt, useKeptPanels } from "./PluginPanels";
import { type Page, PageIcon, pageKey, pageTitle, pageUrl } from "./pages";

/** A row in the sidebar made from a plugin's page or one of its shortcuts. */
export interface SidebarRow {
  key: string;
  to: string;
  icon: ReactNode;
  title: string;
  value?: string;
  on: boolean;
  fold?: { open: boolean; turn(): void };
  depth?: number;
}

/** What plugins show in the sidebar for `pages`: each page's row, with what its plugin set on it and the shortcuts
 * under it, and the panels the plugin put in the sidebar after its pages. */
export function useSidebarEntries(pages: Page[]): ({ kind: "row"; row: SidebarRow } | { kind: "panel"; panel: PanelOf })[] {
  const [location] = useLocation();
  const [params] = useSearchParams();
  const { board } = useView();
  const closed = useClosedGroups(board.me);
  const [{ order, hidden }] = useKeptPanels();
  const panelPlugins = usePanelPlugins("sidebar");
  const contents = useMemo(() => sidebarContents(board.snapshot.plugin_data), [board.snapshot.plugin_data]);
  const panels = panelsAt(panelPlugins, "sidebar", order).filter(({ key }) => !hidden.includes(key));
  const selected = params.get("item");
  return useMemo(() => {
    const out: ({ kind: "row"; row: SidebarRow } | { kind: "panel"; panel: PanelOf })[] = [];
    const seen = new Set<string>();
    for (const p of pages) {
      if (typeof p === "string") continue;
      const key = pageKey(p);
      if (seen.has(key)) continue;
      seen.add(key);
      const { value, items = [] } = contents.get(key) ?? {};
      const open = !closed.has(`sidebar:${key}`);
      const here = location === pageUrl(p);
      const asked = here ? items.find((i) => i.id === selected) : undefined;
      out.push({
        kind: "row",
        row: {
          key,
          to: pageUrl(p),
          icon: <PageIcon p={p} size={18} />,
          title: pageTitle(p),
          value,
          on: here && !(asked && open),
          fold: items.length ? { open, turn: () => setGroupClosed(board.me, `sidebar:${key}`, open) } : undefined,
        },
      });
      if (items.length > 0 && open)
        for (const i of items) {
          const to = pluginPageUrl(p.plugin.id, p.page.id, i.id);
          out.push({
            kind: "row",
            row: { key: `${key} ${i.id}`, to, icon: <LookGlyph icon={i.icon} color={i.color} />, title: i.title, value: i.value, on: here && i === asked, depth: 1 },
          });
        }
    }
    for (const panel of panels) out.push({ kind: "panel", panel });
    return out;
  }, [pages, contents, closed, panels, location, selected, board.me]);
}
