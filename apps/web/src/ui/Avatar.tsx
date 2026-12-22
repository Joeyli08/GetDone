// The user's round avatar: the picture they picked on this device, or the default one.

import type { User } from "../api/types/User";
import { DEFAULT_AVATAR, useAvatar } from "../profile";

export function Avatar({ user, size = 36, className = "" }: { user: Pick<User, "id">; size?: number; className?: string }) {
  const picked = useAvatar(user.id);
  return <img className={`avatar-img${className ? ` ${className}` : ""}`} src={picked ?? DEFAULT_AVATAR} width={size} height={size} style={{ width: size, height: size }} alt="" draggable={false} />;
}
