// The profile at the top of the settings: the avatar and the nickname, both editable here. The
// nickname is the account's display name; the avatar is kept in the account's settings so it syncs.

import { Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApiError, api } from "../api/http";
import type { User } from "../api/types/User";
import { checkDisplayName } from "../domain/text";
import { avatarFrom, avatarOf, setAvatar, shownName } from "../profile";
import { usePrefs, useSession, useSetPrefs } from "../session";
import { Action } from "../ui/controls";
import { Avatar } from "../ui/Avatar";
import { forUser, useFeedback } from "../ui/feedback";
import { SyncLine } from "./DriveSync";
import { tr } from "../i18n";

export function ProfileCard() {
  const session = useSession();
  const user = session.user;
  const prefs = usePrefs();
  const setPrefs = useSetPrefs();
  const picked = prefs.avatar ?? avatarOf(user.id);
  const { prompt, snack } = useFeedback();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  // Move an avatar picked before avatars went with the account into the account's settings.
  useEffect(() => {
    if (prefs.avatar !== undefined) return;
    const local = avatarOf(user.id);
    if (local) setPrefs({ avatar: local });
  }, [prefs.avatar, user.id, setPrefs]);

  const pick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const chosen = e.target.files?.[0];
    e.target.value = "";
    if (!chosen) return;
    try {
      const data = await avatarFrom(chosen);
      setAvatar(user.id, data);
      setPrefs({ avatar: data });
    } catch (err) {
      snack(forUser(tr("更换头像"), err));
    }
  };

  const reset = () => {
    setAvatar(user.id, null);
    setPrefs({ avatar: null });
  };

  const rename = async () => {
    const name = await prompt({ title: tr("修改昵称"), label: tr("昵称"), value: user.display_name, ok: tr("保存"), check: checkDisplayName });
    if (name === null) return;
    if (name === user.display_name) return;
    setBusy(true);
    try {
      const updated = await api<User>("PATCH", "/me", { display_name: name });
      session.setUser(updated);
    } catch (e) {
      snack(e instanceof ApiError ? e.message : forUser(tr("修改昵称"), e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="profile-card">
      <div className="profile-top">
        <button type="button" className="profile-avatar" onClick={() => file.current?.click()} aria-label={tr("更换头像")}>
          <Avatar user={user} size={64} />
          <span className="profile-avatar-edit">
            <Camera size={14} />
          </span>
        </button>
        <div className="profile-info">
          <span className="profile-name">{shownName(user.display_name)}</span>
          <button type="button" className="text-btn profile-rename" disabled={busy} onClick={() => void rename()}>
            {tr("修改昵称")}
          </button>
        </div>
        <SyncLine />
        <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void pick(e)} />
      </div>
      <div className="group">
        <Action label={tr("更换头像")} value={tr("从图片中选择")} onClick={() => file.current?.click()} />
        {picked && <Action label={tr("恢复默认头像")} onClick={reset} />}
      </div>
    </div>
  );
}
