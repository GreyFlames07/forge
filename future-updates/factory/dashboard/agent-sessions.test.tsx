import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { AgentSessions } from './agent-sessions';
const run={id:'session-one',ticket:'WORK-1',agent:'codex',state:'running',detail:'Agent running',updated:1700000000};
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();});
// @forge:test_case
// id: agent_session_view
// symbol: shows messages and commands and preserves output when refresh fails
// name: Agent Session View
// description: Show native messages and command results, retain data on read failure and keep cloud output local.
// verifies:
// - criterion: criterion:agent_activity_visibility
//   description: Browse current and completed activity without conflating process completion with verification.
// @forge:end
it('shows messages and commands and preserves output when refresh fails',async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({available:true,truncated:true,events:[{id:'1',kind:'message',title:'Agent',text:'**Checking the editor**',state:''},{id:'2',kind:'command',title:'npm test',text:'147 passed',state:'exit 0'}]})});
  vi.stubGlobal('fetch',fetcher);
  render(<AgentSessions runs={[run]} busy={false} reconcile={()=>{}}/>);
  expect((await screen.findByText('Checking the editor')).tagName).toBe('STRONG');
  await userEvent.click(screen.getByText('npm test'));
  expect(screen.getByText(/npm test\s+147 passed/)).toBeVisible();
  expect(screen.getByText(/Older or oversized/)).toBeVisible();
  fetcher.mockRejectedValueOnce(new Error('Disconnected'));
  await userEvent.click(screen.getByRole('button',{name:'Refresh activity'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('Showing the last retrieved activity');
  expect(screen.getByText('Checking the editor')).toBeInTheDocument();
});
it('polls an active session and cancels polling when collapsed',async()=>{
  vi.useFakeTimers();
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({available:false,truncated:false,events:[]})});
  vi.stubGlobal('fetch',fetcher);
  const {act}=await import('@testing-library/react');
  render(<AgentSessions runs={[run]} busy={false} reconcile={()=>{}}/>);
  await act(async()=>{await vi.advanceTimersByTimeAsync(3000);});
  expect(fetcher).toHaveBeenCalledTimes(2);
  await act(async()=>{screen.getByRole('button',{name:'Agent activity'}).click();});
  await act(async()=>{await vi.advanceTimersByTimeAsync(6000);});
  expect(fetcher).toHaveBeenCalledTimes(2);
});

// @forge:test_case
// id: cloud_session_cancel_controls
// symbol: requests cancellation for the session identity and hides it after completion
// name: Cloud Session Cancel Controls
// description: Substitute native activity reads and request cancellation for the selected owned
//   session; terminal sessions offer no misleading cancellation action.
// verifies:
// - criterion: criterion:cloud_task_isolation
//   description: The operator can request cancellation without choosing a process ID or signalling a foreign task.
// @forge:end
it('requests cancellation for the session identity and hides it after completion',async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({available:false,truncated:false,events:[]})}));
  const cancel=vi.fn();
  const {rerender}=render(<AgentSessions runs={[run]} busy={false} reconcile={()=>{}} cancel={cancel}/>);
  await userEvent.click(screen.getByRole('button',{name:'Cancel agent'}));
  expect(cancel).toHaveBeenCalledWith(run.id);
  rerender(<AgentSessions runs={[{...run,state:'cancelled'}]} busy={false} reconcile={()=>{}} cancel={cancel}/>);
  expect(screen.queryByRole('button',{name:'Cancel agent'})).not.toBeInTheDocument();
});
