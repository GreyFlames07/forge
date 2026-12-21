import { useEffect, useMemo, useState } from "react";
import type { Edge } from "@xyflow/react";

/** Fade connections out before moving cards, then reveal the new flow after layout settles. */
export function useFlowTransition(edges: Edge[], layoutKey: string): Edge[] {
  const [displayed, setDisplayed] = useState(edges);
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplayed(edges);
      setVisible(true);
      return;
    }
    setVisible(false);
    const swap = window.setTimeout(() => setDisplayed(edges), 120);
    const reveal = window.setTimeout(() => setVisible(true), 560);
    return () => { window.clearTimeout(swap); window.clearTimeout(reveal); };
  }, [edges, layoutKey]);
  return useMemo(() => displayed.map((edge) => ({
    ...edge,
    style: { ...edge.style, opacity: visible ? 1 : 0, transition: "opacity 120ms ease" },
    data: { ...edge.data, opacity: visible ? 1 : 0 },
  })), [displayed, visible]);
}
// @forge:code
// id: transition_flow_connections
// name: Transition Flow Connections
// description: Retain outgoing connections during fade, then expose new edges after layout settles.
// component: component:dashboard_system_context
// verification:
//   required: []
// @forge:end
