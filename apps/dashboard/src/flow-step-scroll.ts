type StepBounds = { top: number; bottom: number };

/** Reveal both handoff steps without scrolling the surrounding page. */
export function highlightedScrollTop(
  current: number,
  viewportHeight: number,
  source: StepBounds,
  destination?: StepBounds,
): number {
  const padding = 16;
  const top = Math.min(source.top, destination?.top ?? source.top) - padding;
  const bottom = Math.max(source.bottom, destination?.bottom ?? source.bottom) + padding;
  if (bottom - top > viewportHeight) {
    // A distant branch can span more than one screen; retain the reading origin.
    return Math.max(0, source.top - padding);
  }
  if (top < current) return Math.max(0, top);
  if (bottom > current + viewportHeight) return Math.max(0, bottom - viewportHeight);
  return current;
}
// @forge:code
// id: scroll_flow_inspector
// name: Scroll Flow Inspector
// description: Compute inspector scroll position to reveal source and destination steps without
//   moving the surrounding page.
// component: component:dashboard_system_context
// verification:
//   required: []
// @forge:end
