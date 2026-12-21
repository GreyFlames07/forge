import { useLayoutEffect, useRef } from 'react';

type Box = {left: number; top: number; width: number; height: number};
// @forge:code
// id: morph_dashboard_pages
// name: Morph dashboard pages
// component: component:dashboard_workbench
// description: Move incoming page panels from their previous layout positions without fading persistent
//   chrome; cancel interrupted motion and respect reduced motion.
// verification:
//   required: []
// @forge:end
export function usePageMorph(page: string) {
  const root = useRef<HTMLElement>(null);
  const previous = useRef(new Map<string, Box>());
  const animations = useRef<Animation[]>([]);
  const mounted = useRef(false);
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    animations.current.forEach(animation => animation.cancel());
    animations.current = [];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const slots = (): [string, HTMLElement][] => {
      const inspector = element.querySelector<HTMLElement>('aside');
      const frame = element.querySelector<HTMLElement>('.context-frame, .verification-explorer');
      // Animate independent panes, never both a parent and its child.
      const content = frame?.querySelector<HTMLElement>(':scope > div') ?? element.querySelector<HTMLElement>(':scope > section');
      const entries: [string, HTMLElement][] = [];
      if (content && !content.contains(inspector)) entries.push(['content', content]);
      if (inspector) entries.push(['inspector', inspector]);
      if (!entries.length && element.firstElementChild instanceof HTMLElement) entries.push(['content', element.firstElementChild]);
      return entries;
    };
    const targets = slots();
    const measure = () => {
      const next = new Map<string, Box>();
      for (const [key, panel] of targets) {
        const box = panel.getBoundingClientRect();
        next.set(key, {left:box.left, top:box.top, width:box.width, height:box.height});
      }
      return next;
    };
    const next = measure();
    if (mounted.current && !reduced) {
      for (const [key, panel] of targets) {
        const before = previous.current.get(key);
        const after = next.get(key)!;
        if (!after.width || !after.height || !panel.animate) continue;
        const x = before ? before.left - after.left : 16;
        const y = before ? before.top - after.top : 0;
        const sx = before?.width ? before.width / after.width : 1;
        const sy = before?.height ? before.height / after.height : 1;
        animations.current.push(panel.animate([
          {transformOrigin:'top left', transform:`translate(${x === 0 && y === 0 && sx === 1 && sy === 1 ? 12 : x}px, ${y}px) scale(${sx}, ${sy})`},
          {transformOrigin:'top left', transform:'translate(0, 0) scale(1, 1)'},
        ], {duration:360, easing:'cubic-bezier(.22, 1, .36, 1)'}));
      }
    }
    mounted.current = true;
    previous.current = next;
    return () => {
      // Keep the on-screen position if navigation interrupts an animation.
      if (targets.every(([, panel]) => panel.isConnected)) previous.current = measure();
    };
  }, [page]);
  useLayoutEffect(() => () => animations.current.forEach(animation => animation.cancel()), []);
  return root;
}
