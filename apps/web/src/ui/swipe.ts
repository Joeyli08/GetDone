import { useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { useKept } from "../kept";
import type { SwipeAction } from "../plugins/api";

/** What swiping a task row each way shows, as set on this device: left reveals delete and right reveals more
 * until set (docs/ui.md#交互细节). Nothing is done until the word that shows is tapped. */
export const SWIPE_ACTIONS: readonly SwipeAction[] = ["done", "reschedule", "move", "star", "copy", "more", "delete"];
/** What each side shows until the user sets another action, or none. */
const SWIPE_DEFAULT: Record<"left" | "right", SwipeAction> = { left: "delete", right: "more" };
export function useSwipeAction(side: "left" | "right"): [SwipeAction | null, (a: SwipeAction | null) => void] {
  const [kept, keep] = useKept(side === "left" ? "getdone.swipeLeft" : "getdone.swipeRight");
  const wanted = kept ?? SWIPE_DEFAULT[side];
  return [SWIPE_ACTIONS.find((a) => a === wanted) ?? null, (a) => keep(a ?? "none")];
}

let many = false;

/** Keeps whether more than one finger is on the screen: a pinch, whose fingers each move as a swipe would,
 * turns and swipes nothing. A browser zooming the page takes them away first; Android's WebView doesn't.
 * Heard on every touch's start and end, so lifting one finger of a pinch makes the other a single finger
 * again instead of leaving swipes stuck for the rest of that press. */
export function watchPinches() {
  const track = (e: Event) => void (many = (e as TouchEvent).touches.length > 1);
  for (const name of ["touchstart", "touchend", "touchcancel"])
    addEventListener(name, track, { capture: true, passive: true });
}

/** Whether `e` is of a finger of a pinch going on, or just ended (`watchPinches`); a pen's never is. */
export const pinching = (e: { pointerType: string }) => e.pointerType === "touch" && many;

/** Whether a row swiped `dx` px over `ms` ms does what its side is set to: far enough (90 px), or a quick
 * flick past 40 px, so a short brisk swipe works too without having to drag the row all the way across. */
export const swipeDone = (dx: number, ms: number) => Math.abs(dx) > 90 || (Math.abs(dx) > 40 && ms > 0 && Math.abs(dx) / ms > 0.35);

/** iOS WebKit hands a rightward drag to WKWebView's scroll gesture even under `touch-action: pan-y`:
 * a positive translateX extends the page to the right, so its pan recognizer takes the touch and
 * cancels the pointer. Stopping the touch's default action once it is sideways keeps the pointer
 * with us in either direction, as on Android, while vertical scrolling is left alone. React's own
 * touch listeners are passive, so this must be attached to the element itself. */
function useSidewaysTouch<S extends { sideways: boolean }>(el: React.RefObject<HTMLDivElement | null>, swipe: React.RefObject<S | null>) {
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    let start: { id: number; x: number; y: number } | null = null;
    const down = (e: TouchEvent) => {
      start = e.touches.length === 1 ? { id: e.touches[0].identifier, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const move = (e: TouchEvent) => {
      if (!start || e.touches.length !== 1 || e.touches[0].identifier !== start.id) return;
      const [dx, dy] = [e.touches[0].clientX - start.x, e.touches[0].clientY - start.y];
      if (swipe.current?.sideways || (Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy))) e.preventDefault();
    };
    const up = () => (start = null);
    node.addEventListener("touchstart", down, { passive: true });
    node.addEventListener("touchmove", move, { passive: false });
    node.addEventListener("touchend", up, { passive: true });
    node.addEventListener("touchcancel", up, { passive: true });
    return () => {
      node.removeEventListener("touchstart", down);
      node.removeEventListener("touchmove", move);
      node.removeEventListener("touchend", up);
      node.removeEventListener("touchcancel", up);
    };
  }, [el, swipe]);
}

/** Turning what the element given `el` shows, days of a month or a week, or months of a year, by
 * `turn`. `step(by, from)` turns it, the next ones coming in from the side they are on, from `from`
 * px that way (docs/ui/calendar.md): from beside the ones turned away from, or, as a swipe leaves
 * them, from where that would put them.
 *
 * Swiped sideways across it, with `handlers` on it too, they follow the finger. Let go a quarter of the
 * way across, or flicked, they turn as with the arrows, the next ones coming in where they would be
 * beside these; else these go back. What it began on takes no click from it; a browser may send none,
 * so a key's click (`detail` 0) still counts. Not in what they open, a panel or a menu, whose events
 * come by React's tree, nor on a task row swiped the way it does something, which keeps those moves
 * (rows.tsx). Up and down, the page scrolls. One finger, or pen, at a time: once sideways, that one; a
 * second finger down, none, as when the browser takes the touch. Taken up while they still slide, they go
 * on from where they are (`from`), the turn going by the finger alone. */
export function useSwipeTurn(turn: (by: number) => void) {
  const el = useRef<HTMLDivElement>(null);
  const slideIn = (from: number) => {
    const e = el.current!;
    e.getAnimations().forEach((a) => a.cancel());
    if (from === 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    e.animate([{ transform: `translateX(${from}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.2, .8, .2, 1)" });
  };
  const step = (by: number, from: number) => {
    flushSync(() => turn(by));
    slideIn(from);
  };
  type Swipe = { id: number; x: number; y: number; at: number; from: number; dx: number; sideways: boolean };
  const swipe = useRef<Swipe | null>(null);
  const swept = useRef(false);
  useSidewaysTouch(el, swipe);
  const mine = (e: React.PointerEvent) => (swipe.current?.id === e.pointerId ? swipe.current : null);
  const handlers = {
    onPointerDown(e: React.PointerEvent) {
      // Not yet sideways, a pen may have been let go outside unseen: the new one is the one.
      if (swipe.current?.sideways) return;
      swept.current = false;
      if (e.pointerType !== "mouse" && e.isPrimary && el.current!.contains(e.target as Node))
        swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, from: 0, dx: 0, sideways: false };
    },
    onPointerMove(e: React.PointerEvent) {
      const s = mine(e);
      if (!s) return;
      if (pinching(e)) return handlers.onPointerCancel(e);
      const [dx, dy] = [e.clientX - s.x, e.clientY - s.y];
      if (!s.sideways) {
        // A pen let go outside, and back over them unpressed.
        if (e.buttons === 0) {
          swipe.current = null;
          return;
        }
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) swipe.current = null;
        if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return;
        s.sideways = true;
        // A pen let go outside still lets go here.
        el.current!.setPointerCapture(e.pointerId);
        s.from = new DOMMatrix(getComputedStyle(el.current!).transform).m41;
        el.current!.getAnimations().forEach((a) => a.cancel());
      }
      s.dx = dx;
      el.current!.style.transform = `translateX(${s.from + dx}px)`;
    },
    onPointerUp(e: React.PointerEvent) {
      const s = mine(e);
      if (!s) return;
      if (pinching(e)) return handlers.onPointerCancel(e);
      swipe.current = null;
      if (el.current!.hasPointerCapture?.(e.pointerId)) el.current!.releasePointerCapture(e.pointerId);
      if (!s.sideways) return;
      swept.current = true;
      el.current!.style.transform = "";
      const width = el.current!.offsetWidth;
      const fast = Math.abs(s.dx) > 30 && Math.abs(s.dx) / (e.timeStamp - s.at) > 0.5;
      if (Math.abs(s.dx) > width / 4 || fast) {
        const by = s.dx < 0 ? 1 : -1;
        step(by, by * width + s.from + s.dx);
      } else slideIn(s.from + s.dx);
    },
    onPointerCancel(e: React.PointerEvent) {
      const s = mine(e);
      if (!s) return;
      swipe.current = null;
      if (el.current!.hasPointerCapture?.(e.pointerId)) el.current!.releasePointerCapture(e.pointerId);
      el.current!.style.transform = "";
      if (s.sideways) slideIn(s.from + s.dx);
    },
    onClickCapture(e: React.MouseEvent) {
      if (swept.current && e.detail > 0) e.stopPropagation();
      swept.current = false;
    },
  };
  return { el, step, handlers };
}

/** Turning a calendar whose previous, current and next pages are all rendered side by side in `track`:
 * `el` is the window (`.cal-swipe`), `track` the three-page strip centred on the middle page at
 * `translateX(-100%)`. What slides in is already there, so the pages join as one continuous calendar
 * instead of appearing midway. `step(by)` slides to the next page, then turns the middle one to it
 * without a jump; the gesture, threshold and vertical scrolling are as `useSwipeTurn`. */
export function useSwipeTrack(turn: (by: number) => void) {
  const el = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const width = () => el.current!.offsetWidth;
  const current = () => new DOMMatrix(getComputedStyle(track.current!).transform).m41;
  const place = (x: number) => void (track.current!.style.transform = `translateX(${x}px)`);
  const clamp = (x: number) => Math.max(-2 * width(), Math.min(0, x));
  const center = () => void (track.current!.style.transform = "translateX(-100%)");
  const slide = (to: number, done?: () => void) => {
    const t = track.current!;
    const from = current();
    t.getAnimations().forEach((a) => a.cancel());
    const finish = () => {
      t.getAnimations().forEach((a) => a.cancel());
      if (done) done();
      else center();
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || Math.abs(to - from) < 0.5) return finish();
    const anim = t.animate([{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }], { duration: 220, easing: "cubic-bezier(.2, .8, .2, 1)" });
    // A cancelled animation fires `oncancel`, not `onfinish`, so an interrupted turn never commits.
    anim.onfinish = finish;
  };
  const settle = (by: number) =>
    slide((-1 - by) * width(), () => {
      flushSync(() => turn(by));
      center();
    });
  const rebound = (from: number) => {
    place(from);
    slide(-width());
  };
  const step = (by: number) => {
    track.current!.getAnimations().forEach((a) => a.cancel());
    place(-width());
    settle(by);
  };
  type Swipe = { id: number; x: number; y: number; at: number; from: number; dx: number; sideways: boolean };
  const swipe = useRef<Swipe | null>(null);
  const swept = useRef(false);
  useSidewaysTouch(el, swipe);
  const mine = (e: React.PointerEvent) => (swipe.current?.id === e.pointerId ? swipe.current : null);
  const handlers = {
    onPointerDown(e: React.PointerEvent) {
      if (swipe.current?.sideways) return;
      swept.current = false;
      if (e.pointerType !== "mouse" && e.isPrimary && el.current!.contains(e.target as Node))
        swipe.current = { id: e.pointerId, x: e.clientX, y: e.clientY, at: e.timeStamp, from: 0, dx: 0, sideways: false };
    },
    onPointerMove(e: React.PointerEvent) {
      const s = mine(e);
      if (!s) return;
      if (pinching(e)) return handlers.onPointerCancel(e);
      const [dx, dy] = [e.clientX - s.x, e.clientY - s.y];
      if (!s.sideways) {
        if (e.buttons === 0) {
          swipe.current = null;
          return;
        }
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) swipe.current = null;
        if (Math.abs(dx) < 10 || Math.abs(dx) <= Math.abs(dy)) return;
        s.sideways = true;
        el.current!.setPointerCapture(e.pointerId);
        s.from = current();
        track.current!.getAnimations().forEach((a) => a.cancel());
        place(s.from);
      }
      s.dx = dx;
      place(clamp(s.from + dx));
    },
    onPointerUp(e: React.PointerEvent) {
      const s = mine(e);
      if (!s) return;
      if (pinching(e)) return handlers.onPointerCancel(e);
      swipe.current = null;
      if (el.current!.hasPointerCapture?.(e.pointerId)) el.current!.releasePointerCapture(e.pointerId);
      if (!s.sideways) return;
      swept.current = true;
      const w = width();
      const at = clamp(s.from + s.dx);
      const moved = at + w;
      const fast = Math.abs(s.dx) > 30 && Math.abs(s.dx) / (e.timeStamp - s.at) > 0.5;
      if (Math.abs(moved) > w / 4 || fast) settle(moved < 0 || (moved === 0 && s.dx < 0) ? 1 : -1);
      else rebound(at);
    },
    onPointerCancel(e: React.PointerEvent) {
      const s = mine(e);
      if (!s) return;
      swipe.current = null;
      if (el.current!.hasPointerCapture?.(e.pointerId)) el.current!.releasePointerCapture(e.pointerId);
      if (s.sideways) rebound(clamp(s.from + s.dx));
    },
    onClickCapture(e: React.MouseEvent) {
      if (swept.current && e.detail > 0) e.stopPropagation();
      swept.current = false;
    },
  };
  return { el, track, step, handlers };
}
