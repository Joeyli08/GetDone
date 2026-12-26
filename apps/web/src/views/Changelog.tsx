// The releases' notes, opened from the settings (docs/design/updates.md#更新日志).

import { Gift, TrendingUp, Wrench } from "lucide-react";
import { useState } from "react";
import { type Release, RELEASES, byKind } from "../changelog";
import { Select } from "../ui/controls";
import { Modal } from "../ui/feedback";
import { Icon } from "../ui/icons";
import { tr } from "../i18n";

/** One release's notes, the latest's first, any other picked from all of them. */
export function Changelog({ onClose }: { onClose(): void }) {
  const [version, setVersion] = useState(RELEASES[0].version);
  return (
    <Modal title={tr("更新日志")} onClose={onClose} wide>
      <div className="group settings">
        <Select
          look="row"
          label={tr("版本")}
          items={RELEASES.map((r): [string, string] => [r.version, `${r.version} · ${r.date}`])}
          value={version}
          onChange={setVersion}
        />
      </div>
      <Changes releases={[RELEASES.find((r) => r.version === version)!]} tagged={false} />
    </Modal>
  );
}

/** New features, improvements and fixes. */
const ICONS = [Gift, TrendingUp, Wrench];

/** The changes of `releases` by kind and area, each with its version when `tagged`. */
function Changes({ releases, tagged }: { releases: Release[]; tagged: boolean }) {
  return byKind(releases).map(({ kind, nth, count, areas }) => {
    const of = ICONS[nth];
    return (
      <section key={kind} className="changes">
        <h5>
          {of && <Icon of={of} size={18} />}
          {kind}
          <span>{count}</span>
        </h5>
        {areas.map(({ name, changes }) => (
          <div key={name} className="area">
            {/* Releases before areas: after those of them, under a heading of their own. */}
            {(name || areas.length > 1) && <h6>{name || tr("其他")}</h6>}
            <ul>
              {changes.map((c) => (
                <li key={`${c.version} ${c.text}`}>
                  {c.text}
                  {tagged && <span className="version">{c.version}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>
    );
  });
}
