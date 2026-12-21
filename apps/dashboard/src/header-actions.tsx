import { useCallback, useLayoutEffect, useRef, type ReactNode } from "react";

import { headerControlKeys } from "./use-header-transition";

/** Keep the header right-aligned while page-specific controls change width. */
export function HeaderActions({ onHost, children, requestedPage }: { requestedPage: string; onHost: (host: HTMLDivElement | null) => void; children?: ReactNode }) {
  const content = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    // Portal children change across routes. Match persistent controls by their
    // accessible name and move them from their previous position without fading.
    const positions = new Map<string, number>();
    let structure = "";
    const seen = new WeakSet<HTMLElement>();
    const animations = new Map<HTMLElement, Animation>();
    const measure = () => {
      const controls = element.querySelectorAll<HTMLElement>('[data-header-control], button');
      const keyFor = (control: HTMLElement) => {
        if (control.dataset.headerControl) return control.dataset.headerControl;
        const label = control.getAttribute('aria-label') ?? control.textContent?.trim();
        return label && ['Model information', 'Refresh model', 'Reload snapshot'].includes(label) ? label : undefined;
      };
      const signature = Array.from(controls).map(keyFor).filter(Boolean).join('|');
      // Value/selection changes within the same controls must not restart motion.
      if (signature === structure) return;
      if (signature) structure = signature;
      const next = new Map<string, number>();
      controls.forEach(control => {
        const identity = control.dataset.headerControl;
        const key = keyFor(control);
        if (!key) return;
        if (identity && !seen.has(control)) {
          if (!positions.has(key)) control.dataset.headerMotion = 'enter';
          seen.add(control);
        }
        const running = animations.get(control);
        // Rebase an interrupted transition on its previous layout position,
        // not the DOM's already-updated position after the route commit.
        const previousLayout = positions.get(key);
        const translation = running?.playState === "running"
          ? new DOMMatrixReadOnly(getComputedStyle(control).transform).m41 : 0;
        const previous = previousLayout === undefined ? undefined : previousLayout + translation;
        running?.cancel();
        // Read layout coordinates without restarting the control's CSS animation.
        let x = -window.scrollX;
        for (let node: HTMLElement | null = control; node; node = node.offsetParent as HTMLElement | null) x += node.offsetLeft;
        for (let node = control.parentElement; node; node = node.parentElement) x -= node.scrollLeft;
        next.set(key, x);
        if (previous !== undefined && Math.abs(previous - x) > 1 &&
            !matchMedia("(prefers-reduced-motion: reduce)").matches && control.animate) {
          animations.set(control, control.animate(
            [{ transform: `translateX(${previous - x}px)` }, { transform: "translateX(0)" }],
            { duration: 420, easing: "cubic-bezier(.42, 0, .58, 1)" },
          ));
        }
      });
      // Ignore the brief empty host between an outgoing and incoming portal.
      if (next.size) {
        positions.clear();
        next.forEach((x, key) => positions.set(key, x));
      }
    };
    const observer = new ResizeObserver(() => {
      // Container/window resizing updates the baseline without replaying route
      // animations. Route commits are coordinated by the mutation observer.
      if (element.getAnimations({ subtree: true }).some(animation => animation.playState === "running")) return;
      element.querySelectorAll<HTMLElement>('[data-header-control], button').forEach(control => {
        const key = control.dataset.headerControl ?? control.getAttribute('aria-label') ?? control.textContent?.trim();
        if (key && positions.has(key)) positions.set(key, control.getBoundingClientRect().x);
      });
    });
    const mutations = new MutationObserver(measure);
    observer.observe(element);
    mutations.observe(element, { childList: true, subtree: true });
    measure();
    return () => {
      observer.disconnect();
      mutations.disconnect();
      animations.forEach(animation => animation.cancel());
    };
  }, []);
  useLayoutEffect(() => {
    const retained = new Set(headerControlKeys[requestedPage] ?? []);
    content.current?.querySelectorAll<HTMLElement>('[data-header-control]').forEach(control => {
      if (!retained.has(control.dataset.headerControl!)) control.dataset.headerMotion = 'exit';
      else if (control.dataset.headerMotion === 'exit') delete control.dataset.headerMotion;
    });
  }, [requestedPage]);
  const attach = useCallback((element: HTMLDivElement | null) => { content.current = element; onHost(element); }, [onHost]);
  return <div className="header-actions">
    <div ref={attach} className="header-actions-content">{children}</div>
  </div>;
}
// @forge:code
// id: animate_header_actions
// name: Animate Header Actions
// description: Measure and animate page-specific header controls while retaining their right alignment.
// component: component:dashboard_workbench
// verification:
//   required: []
// @forge:end
