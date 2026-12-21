type Rect = { x: number; y: number; width: number; height: number };
type Viewport = { x: number; y: number; zoom: number };

/** Pan only enough to reveal a selected card; keep the user's zoom unchanged. */
export function revealCard(rect: Rect, viewport: Viewport, width: number, height: number): Viewport | null {
  const padding = 24;
  const shift = (start: number, size: number, available: number) => {
    if (size > available - padding * 2) return (available - size) / 2 - start;
    if (start < padding) return padding - start;
    if (start + size > available - padding) return available - padding - start - size;
    return 0;
  };
  const dx = shift(rect.x * viewport.zoom + viewport.x, rect.width * viewport.zoom, width);
  const dy = shift(rect.y * viewport.zoom + viewport.y, rect.height * viewport.zoom, height);
  return Math.abs(dx) > 1 || Math.abs(dy) > 1 ? { ...viewport, x: viewport.x + dx, y: viewport.y + dy } : null;
}
// @forge:code
// id: reveal_diagram_card
// name: Reveal Diagram Card
// description: Compute the minimum viewport pan to reveal a selected card while retaining zoom.
// component: component:dashboard_system_context
// verification:
//   required: []
// @forge:end
