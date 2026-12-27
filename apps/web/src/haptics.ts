// A short, crisp tick when the user completes, adds or deletes a task, on Android and iOS
// (docs/ui.md#交互细节).

import { app } from "./api/http";
import { GetDone } from "./native";

/** Plays one crisp tick; does nothing where the device has no vibrator or Taptic Engine. */
export function tick() {
  if (app === "android" || app === "ios") {
    // eslint-disable-next-line no-restricted-syntax -- haptics are optional; a device that refuses them needs no error
    void GetDone.tick().catch(() => {});
    return;
  }
  // In a browser on a phone, the Web API is all there is.
  navigator.vibrate?.(12);
}
