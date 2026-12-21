import { useEffect, useState } from "react";

export const headerControlKeys: Record<string, string[]> = {
  Containers: ['flow-picker', 'flow-details'],
  Components: ['container-picker', 'flow-picker', 'flow-details'],
  Data: ['data-scope', 'data-view'],
  Decisions: ['decision-status', 'decision-view'],
  Requirements: [],
  Testing: ['validation-view'],
};

/** Let outgoing tools leave their slot before committing the next page. */
export function useHeaderTransition(requested: string) {
  const [page, setPage] = useState(requested);
  const incoming = new Set(headerControlKeys[requested] ?? []);
  const exiting = requested !== page && (headerControlKeys[page] ?? []).some(key => !incoming.has(key));
  useEffect(() => {
    if (requested === page) return;
    if (!exiting || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPage(requested);
      return;
    }
    const timer = window.setTimeout(() => setPage(requested), 240);
    return () => clearTimeout(timer);
  }, [requested, page, exiting]);
  return { page, exiting };
}
// @forge:code
// id: transition_header_controls
// name: Transition Header Controls
// description: Coordinate outgoing and incoming page tools with reduced-motion support.
// component: component:dashboard_workbench
// verification:
//   required: []
// @forge:end
