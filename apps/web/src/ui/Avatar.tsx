// The user's round avatar: the picture picked in their account settings, or an older one kept on
// this device, or the default one.

import type { User } from "../api/types/User";
import { avatarOf, DEFAULT_AVATAR } from "../profile";
import { usePrefs } from "../session";

export function Avatar({ user, size = 36, className = "" }: { user: Pick<User, "id">; size?: number; className?: string }) {
  const prefs = usePrefs();
  const picked = prefs.avatar ?? avatarOf(user.id);
  return <img className={`avatar-img${className ? ` ${className}` : ""}`} src={picked ?? DEFAULT_AVATAR} width={size} height={size} style={{ width: size, height: size }} alt="" draggable={false} />;
}
