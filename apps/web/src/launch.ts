/** The phone apps' launch screen, which index.html shows (docs/ui.md#启动画面), goes once its animation has
 * played and the first page is drawn: the page ready sooner waits for the G and its check, and one ready
 * later finds the icon complete. */

/** How long the fade out may take, at most, before the screen is dropped anyway. */
const OUT_MS = 420;
/** How long the intro may hold the screen, at most, should its animations not be found or not end. */
const INTRO_MS = 800;

export function landed() {
  const launch = document.getElementById("launch");
  if (!launch) return;
  let leaving = false;
  const leave = () => {
    if (leaving || !launch.isConnected) return;
    leaving = true;
    launch.classList.add("out");
    const drop = () => {
      launch.remove();
      document.documentElement.classList.remove("launching");
    };
    launch.addEventListener("animationend", (e) => e.target === launch && drop());
    window.setTimeout(drop, OUT_MS);
  };
  // The intro's own animations: the G coming in and the check being drawn. With reduced motion there are
  // none, or animation is unsupported: the page goes on to the fade at once.
  const intros = (launch.getAnimations?.({ subtree: true }) ?? []).filter((a) => {
    const timing = a.effect?.getComputedTiming();
    return timing && timing.endTime !== Infinity && Number(timing.endTime) > 0;
  });
  if (!intros.length) return leave();
  void Promise.allSettled(intros.map((a) => a.finished)).then(leave);
  window.setTimeout(leave, INTRO_MS);
}
