import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import { highlightedScrollTop } from "./flow-step-scroll";

type Box = { x: number; y: number; width: number; height: number };
type Highlight = { box?: Box; visible: boolean };

/** Keep selection boxes mounted so they glide between sidebar step positions. */
export function FlowStepHighlights({ source, destination, children }: {
  source?: number;
  destination?: number;
  children: ReactNode;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const [highlights, setHighlights] = useState<Highlight[]>([
    { visible: false }, { visible: false },
  ]);
  useLayoutEffect(() => {
    const element = wrapper.current;
    if (!element) return;
    const measure = () => {
      const origin = element.getBoundingClientRect();
      const steps = element.querySelector("ol")?.children;
      setHighlights((previous) => [source, destination].map((number, index) => {
        const target = number ? steps?.[number - 1] : undefined;
        if (!target) return { ...previous[index], visible: false };
        const rect = target.getBoundingClientRect();
        return {
          visible: true,
          box: { x: rect.left - origin.left, y: rect.top - origin.top, width: rect.width, height: rect.height },
        };
      }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    for (const step of element.querySelector("ol")?.children ?? []) observer.observe(step);
    return () => observer.disconnect();
  }, [source, destination, children]);
  useEffect(() => {
    const element = wrapper.current;
    const inspector = element?.closest("aside");
    const steps = element?.querySelector("ol")?.children;
    const first = source ? steps?.[source - 1] : undefined;
    if (!inspector || !first || inspector.clientHeight === 0) return;
    const origin = inspector.getBoundingClientRect().top + inspector.clientTop;
    const bounds = (step: Element) => {
      const rect = step.getBoundingClientRect();
      return { top: rect.top - origin + inspector.scrollTop, bottom: rect.bottom - origin + inspector.scrollTop };
    };
    const second = destination ? steps?.[destination - 1] : undefined;
    const top = highlightedScrollTop(inspector.scrollTop, inspector.clientHeight, bounds(first), second ? bounds(second) : undefined);
    if (Math.abs(top - inspector.scrollTop) > 1) inspector.scrollTo({
      top,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  }, [source, destination]);
  return (
    <div ref={wrapper} className="flow-step-highlights relative isolate">
      {highlights.map(({ box, visible }, index) => box && (
        <div key={index} aria-hidden="true"
          className={`flow-step-outline pointer-events-none absolute left-0 top-0 -z-10 rounded-sm ${index === 0 ? "border border-primary/50 bg-primary/10" : "border border-primary/20 bg-primary/5"}`}
          style={{
            transform: `translate(${box.x}px, ${box.y}px)`,
            width: box.width, height: box.height, opacity: visible ? 1 : 0,
          }}
        />
      ))}
      {children}
    </div>
  );
}
// @forge:code
// id: highlight_flow_handoff
// name: Highlight Flow Handoff
// description: Measure inspector step bounds and animate source and destination outlines while respecting
//   reduced motion.
// component: component:dashboard_system_context
// verification:
//   required: []
// @forge:end
