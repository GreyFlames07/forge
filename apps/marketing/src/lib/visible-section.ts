type SectionBounds = { id: string; top: number; bottom: number };

/** Track visible content, excluding sticky navigation and inter-section spacing. */
export function visibleSection(
  sections: SectionBounds[],
  top: number,
  bottom: number,
  current: string,
): string {
  let selected = current;
  let largest = 0;
  for (const section of sections) {
    const visible = Math.max(
      0,
      Math.min(section.bottom, bottom) - Math.max(section.top, top),
    );
    if (
      visible > largest ||
      (visible > 0 && visible === largest && section.id === current)
    ) {
      selected = section.id;
      largest = visible;
    }
  }
  return selected;
}
// @forge:code
// id: track_visible_model_section
// name: Track Visible Model Section
// description: Choose the current visible section using viewport bounds excluding sticky navigation
//   and gaps.
// component: component:commercial_model_guide
// verification:
//   required: []
// @forge:end
