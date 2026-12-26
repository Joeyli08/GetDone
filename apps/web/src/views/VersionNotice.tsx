// The first time the app opens after it was installed or upgraded: what version this is, and the two ways on
// (docs/design/updates.md#版本提示). Kept on this device, once for each version.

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
      title={tr("欢迎使用 GetDone")}
      centered
      onClose={close}
      footer={
        <div className="version-notice-actions">
          <button className="filled-btn" type="button" onClick={close}>
            {tr("开始")}
          </button>
          <button className="filled-btn" type="button" onClick={openGuide}>
            {tr("教程")}
          </button>
        </div>
      }
    >
      <div className="version-notice">
        <img className="version-notice-icon" src={`${import.meta.env.BASE_URL}icon-notice.svg`} alt="" />
        <div className="version-notice-meta">
          <span className="version-notice-label">{tr("当前版本")}</span>
          <span className="version-notice-number">{version}</span>
        </div>
      </div>
    </Modal>
  );
}
