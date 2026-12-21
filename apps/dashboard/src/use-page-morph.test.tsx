import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { usePageMorph } from './use-page-morph';

function Page({name}: {name:string}) {
  const ref = usePageMorph(name);
  return <main ref={ref}><section key={name}><div className="context-frame"><div>{name}</div><aside>Details</aside></div></section></main>;
}
afterEach(()=>vi.restoreAllMocks());
// @forge:test_case
// description: Move page panes without opacity changes, cancel interrupted transitions and respect
//   reduced-motion preferences.
// id: page_morph_motion
// name: Page morph motion
// verifies: []
// environment:
//   mode: isolated
//   profile: isolated
// execution:
//   target: dashboard_unit
// covers:
// - subject: code:morph_dashboard_pages
//   types:
//   - unit.happy
//   - unit.negative
//   description: The suite exercises this implementation with expected outcomes and the indicated
//     rejected, absent or failure conditions.
// locator: file
// @forge:end
it('moves independent panes only after navigation and cancels interrupted motion',()=>{
  vi.spyOn(window,'matchMedia').mockReturnValue({matches:false} as MediaQueryList);
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({left:0,top:0,width:300,height:500} as DOMRect);
  const cancel = vi.fn();
  const animate = vi.fn().mockReturnValue({cancel});
  Object.defineProperty(HTMLElement.prototype,'animate',{configurable:true,value:animate});
  const view = render(<Page name="Data"/>);
  expect(animate).not.toHaveBeenCalled();
  view.rerender(<Page name="Decisions"/>);
  expect(animate).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(animate.mock.calls)).not.toContain('opacity');
  view.rerender(<Page name="Deployments"/>);
  expect(cancel).toHaveBeenCalledTimes(2);
  view.unmount();
  expect(cancel).toHaveBeenCalledTimes(4);
});
it('does not animate when reduced motion is requested',()=>{
  vi.spyOn(window,'matchMedia').mockReturnValue({matches:true} as MediaQueryList);
  const animate = vi.fn();
  Object.defineProperty(HTMLElement.prototype,'animate',{configurable:true,value:animate});
  const view=render(<Page name="Data"/>);
  view.rerender(<Page name="Decisions"/>);
  expect(animate).not.toHaveBeenCalled();
});
