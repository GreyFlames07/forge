import { useEffect, useState } from "react";

/** Swap views after a short fade, keeping the canvas measurable during fitting. */
export function useDataViewTransition(requested: string) {
  const [displayed, setDisplayed] = useState(requested);
  const [phase, setPhase] = useState<"idle" | "out" | "in">("idle");
  useEffect(() => {
    if (requested === displayed) {
      setPhase("idle");
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setDisplayed(requested);
      setPhase("idle");
      return;
    }
    setPhase("out");
    const swap = window.setTimeout(() => {
      setDisplayed(requested);
      setPhase("in");
    }, 120);
    return () => window.clearTimeout(swap);
  }, [requested, displayed]);
  return { view: displayed, phase };
}
// @forge:code
// id: transition_data_views
// name: Transition Data Views
// description: Fade data views while keeping the canvas measurable for viewport fitting.
// component: component:dashboard_data_view
// verification:
//   required: []
// @forge:end
