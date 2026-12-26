// The first time the app opens after it was installed or upgraded: what version this is, and a button to
// the tutorial on the website (docs/design/updates.md#版本提示). Kept on this device, once for each version.

import { useContext, useState } from "react";
import { tr } from "../i18n";
import { Modal, RootContext } from "../ui/feedback";
import { GUIDE } from "../ui/help";

const SEEN = "getdone.versionSeen";

/** Whether this version has yet to be shown on this device: none has before an installation, another an upgrade. */
export const noticeDue = (seen: string | null, version: string) => seen !== version;

function kept(): string | null {
  try {
    return localStorage.getItem(SEEN);
  } catch {
    return null;
  }
}

export function VersionNotice() {
  const version = import.meta.env.WEB_VERSION;
  const [shown, setShown] = useState(() => noticeDue(kept(), version));
  // The dialog opens inside the app's root element, which is known only after the first render: waiting for it,
  // as the app's other dialogs, opened later, find it.
  const root = useContext(RootContext);
  if (!root || !shown) return null;
  const remember = () => {
    localStorage.setItem(SEEN, version);
  };
  const close = () => {
    remember();
    setShown(false);
  };
  const openGuide = () => {
    remember();
    setShown(false);
    window.open(GUIDE, "_blank", "noopener");
  };
  return (
    <Modal
      title="GetDone"
      onClose={close}
      footer={
        <button className="filled-btn" type="button" onClick={openGuide}>
          {tr("查看教程")}
        </button>
      }
    >
      <div className="version-notice">
        <div className="version-notice-number">{version}</div>
        <div className="version-notice-label">{tr("当前版本")}</div>
        <p className="version-notice-text">{tr("教程里有从写下第一条事项到列表、提醒和设置的完整说明。")}</p>
      </div>
    </Modal>
  );
}
