import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { TestControls } from './test-controls';

afterEach(()=>vi.unstubAllGlobals());
// @forge:test_case
// id: dashboard_test_controls
// name: Dashboard test controls
// description: Submit only the configured environment and prevent duplicate clicks while tests run; hide execution without local capability.
// verifies: []
// @forge:end
it('dispatches the configured environment and disables repeat submission',async()=>{
  const fetcher=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({environments:['local'],running:false,result:null})}).mockResolvedValue({ok:true,json:async()=>({environments:['local'],running:true,result:null})});
  vi.stubGlobal('fetch',fetcher);
  render(<TestControls onComplete={()=>{}}/>);
  fireEvent.click(await screen.findByRole('button',{name:'Run tests · local'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Running tests…'})).toBeDisabled());
  expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({environment:'local'});
});
it('does not expose execution on a hosted snapshot',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false}));
  const view=render(<TestControls onComplete={()=>{}}/>);
  await waitFor(()=>expect(view.container).toBeEmptyDOMElement());
});
it('shows the active suite and elapsed time for a long-running test run',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({
    environments:['local'],running:true,result:null,
    active:{run_id:'run-1',stage:'cli',elapsed_seconds:247},
  })}));
  render(<TestControls onComplete={()=>{}}/>);
  expect(await screen.findByRole('status')).toHaveTextContent('cli · 4m 7s elapsed');
  expect(screen.getByRole('button',{name:'Running tests…'})).toBeDisabled();
});
it('reports a lost status connection without enabling duplicate execution',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({
    environments:['local'],running:true,result:null,
    active:{run_id:'run-1',stage:'cli',elapsed_seconds:247},
  })}).mockRejectedValue(new Error('Disconnected')));
  render(<TestControls onComplete={()=>{}}/>);
  expect(await screen.findByRole('status')).toHaveTextContent('cli');
  await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('Connection lost'),{timeout:4500});
  expect(screen.getByRole('button',{name:'Running tests…'})).toBeDisabled();
});
