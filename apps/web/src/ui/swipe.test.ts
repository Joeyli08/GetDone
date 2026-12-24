import { expect, test, vi } from "vitest";
import { pinching, swipeDone, watchPinches } from "./swipe";

// A row's swipe is a slow drag far enough, or a short brisk flick.
test("a row's swipe takes a long drag or a quick flick", () => {
  expect(swipeDone(100, 1000)).toBe(true);
  expect(swipeDone(-91, 2000)).toBe(true);
  expect(swipeDone(60, 100)).toBe(true);
  expect(swipeDone(-45, 100)).toBe(true);
  expect(swipeDone(89, 500)).toBe(false);
  expect(swipeDone(40, 50)).toBe(false);
  expect(swipeDone(30, 30)).toBe(false);
  expect(swipeDone(60, 0)).toBe(false);
});

// Lifting one finger of a pinch makes the remaining finger a single one, so swipes work again.
test("a pinch ends on touchend and touchcancel, not only on the next touchstart", () => {
  const listeners = new Map<string, (e: { touches: { length: number } }) => void>();
  vi.stubGlobal("addEventListener", (name: string, fn: (e: { touches: { length: number } }) => void) => void listeners.set(name, fn));
  watchPinches();
  expect([...listeners.keys()]).toEqual(["touchstart", "touchend", "touchcancel"]);

  listeners.get("touchstart")!({ touches: { length: 2 } });
  expect(pinching({ pointerType: "touch" })).toBe(true);
  expect(pinching({ pointerType: "pen" })).toBe(false);
  listeners.get("touchend")!({ touches: { length: 1 } });
  expect(pinching({ pointerType: "touch" })).toBe(false);

  listeners.get("touchstart")!({ touches: { length: 3 } });
  expect(pinching({ pointerType: "touch" })).toBe(true);
  listeners.get("touchcancel")!({ touches: { length: 0 } });
  expect(pinching({ pointerType: "touch" })).toBe(false);
  vi.unstubAllGlobals();
});
