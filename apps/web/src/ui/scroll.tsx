// Pages remember where the user scrolled to, so going back from a secondary page lands on the same
// place they tapped it from, on every layout (phone, desktop and the desktop app's panel).

import { type ReactNode, useEffect, useLayoutEffect, useRef } from "react";

const positions = new Map<string, number>();
const topOf = (node: HTMLElement) => node.scrollTop;
const setTop = (node: HTMLElement, top: number) => {
  node.scrollTop = top;
};

/** Restores element `el`'s scroll for `key` on mount and keeps it as the user scrolls or leaves. */
export function useKeptScroll(el: React.RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const node = el.current;
    if (!node) return;
    const top = positions.get(key) ?? 0;
    if (top > 0) {
      setTop(node, top);
      // Lists and settings may fill in after the first paint, when the content was shorter than `top`.
      const again = () => {
        if (topOf(node) !== top) setTop(node, top);
      };
      const frame = requestAnimationFrame(again);
      const timer = window.setTimeout(again, 120);
      return () => {
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        if (node.isConnected) positions.set(key, topOf(node));
      };
    }
    return () => {
      if (node.isConnected) positions.set(key, topOf(node));
    };
  }, [el, key]);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    const save = () => positions.set(key, topOf(node));
    node.addEventListener("scroll", save, { passive: true });
    return () => {
      node.removeEventListener("scroll", save);
      if (node.isConnected) save();
    };
  }, [el, key]);
}

/** A scrollable page container that keeps its scroll under `scrollKey`. */
export function KeptScroll({ scrollKey, className, children }: { scrollKey: string; className: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useKeptScroll(ref, scrollKey);
  return (
    <div ref={ref} className={className}>
      {children}
    </div>
  );
}
