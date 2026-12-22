// React 19 releases this ref with the surface. No render or clock for decorative motion.
export function trackLoadingVisibility(element: HTMLElement | null) {
  if (!element) return;
  const update = () =>
    element.toggleAttribute("data-motion-paused", document.hidden);
  update();
  document.addEventListener("visibilitychange", update);
  return () => document.removeEventListener("visibilitychange", update);
}
