import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { WorkPage } from './work-page';
import type { MaintenanceState } from './maintenance-state';
import type { Ticket } from './work-api';

const ticket: Ticket = {version:1,id:'WORK-1',title:'Add account export',type:'feature',status:'ready',priority:'normal',description:'Export an account with a durable readback.',model_refs:['container:api'],acceptance:[{id:'AC1',description:'Export can be downloaded'}],verification:{},delivery:{base_branch:'main'}};
const maintenance: MaintenanceState = {digest:'d',settings:{enabled:true,verification:{}},runner:{state:'unknown'},incidents:[
  {id:'INC-1',state:'blocked',dispatch:'unknown',environment:'production',component:'container:api',revision:'baseline',detail:'Staging credentials unavailable'},
],events:[{id:'e',incident:'INC-1',code:'workflow_interrupted',at:'2026-12-05T12:00:00Z',environment:'production',revision:'baseline',detail:'Inspect native state before retrying'}]};
afterEach(()=>vi.unstubAllGlobals());
function setup(failMaintenance=false) {
  const fetcher=vi.fn(async (url: unknown, options?: RequestInit) => {
    if(String(url)==='/api/forge/maintenance') return {ok:!failMaintenance,json:async()=>maintenance};
    if(String(url).includes('forge-model.json')) return {ok:true,json:async()=>({schema_version:'1.1.0',model:{},links:[],findings:[],locations:{},sources:{},source_errors:{},freshness:{},source:{revision:'baseline',tree_state:'clean'}})};
    const action=options?.body?JSON.parse(String(options.body)).action:'list';
    return {ok:true,json:async()=>action==='save'?{ticket,revision:2}:{tickets:[{ticket,revision:1}],launches:[],connectors:[]}};
  });
  vi.stubGlobal('fetch',fetcher); return fetcher;
}
// @forge:test_case
// id: unified_work_workspace_controls
// symbol: combines tickets and incidents, exposes uncertainty, and retains protected ticket editing
// name: Unified Work Workspace Controls
// description: Render requested work and a blocked incident through independent APIs, filter and
//   inspect native incident diagnostics and unverified recovery, then open preserved ticket editing controls.
// verifies:
// - criterion: criterion:unified_work_attention
//   description: Attention filters select blocked incidents while keeping ticket work independently accessible.
// - criterion: criterion:unified_work_navigation
//   description: Ticket editing and incident evidence remain accessible in the shared workspace.
// @forge:end
it('combines tickets and incidents, exposes uncertainty, and retains protected ticket editing', async()=>{
  setup();render(<WorkPage/>);const user=userEvent.setup();
  const queue=await screen.findByRole('region',{name:'Work queue'});
  await screen.findByText('Staging credentials unavailable',{exact:true});
  expect(within(queue).getByText('Add account export')).toBeVisible();
  await user.click(screen.getByRole('button',{name:/Needs attention/}));
  expect(within(queue).queryByText('Add account export')).not.toBeInTheDocument();
  const detail=screen.getByRole('region',{name:'Work details'});
  expect(detail).toHaveTextContent('unknown · Runner: unknown');
  expect(detail).toHaveTextContent('Production recovery');
  expect(detail).toHaveTextContent('Unverified');
  expect(within(detail).getByRole('list',{name:'Incident timeline'})).toHaveTextContent('workflow interrupted');
  await user.click(screen.getByRole('tab',{name:'Evidence'}));
  expect(detail).toHaveTextContent('No review evidence yet');
  await user.click(screen.getByRole('button',{name:/Backlog/}));
  expect(within(queue).getByText('Add account export')).toBeVisible();
  await user.click(screen.getByRole('button',{name:'Open ticket & agent controls'}));
  expect(screen.getByLabelText('Title')).toHaveValue('Add account export');
  await user.type(screen.getByLabelText('Title'),' edited');
  await user.click(within(queue).getByRole('button',{name:/WORK-1/}));
  expect(await screen.findByRole('dialog',{name:'Discard unsaved edits?'})).toBeVisible();
  await user.click(screen.getByRole('button',{name:'Keep editing'}));
  expect(screen.getByLabelText('Title')).toHaveValue('Add account export edited');
  await user.click(screen.getByRole('button',{name:'Close'}));
  expect(await screen.findByRole('dialog',{name:'Discard unsaved edits?'})).toBeVisible();
  await user.click(screen.getByRole('button',{name:'Discard'}));
  await user.click(screen.getByRole('button',{name:'Open ticket & agent controls'}));
  await user.type(screen.getByLabelText('Title'),' another edit');
  await user.click(screen.getByRole('button',{name:/Needs attention/}));
  await user.click(await screen.findByRole('button',{name:'Discard'}));
  expect(screen.getByRole('button',{name:/Needs attention/})).toHaveAttribute('aria-pressed','true');
  expect(within(queue).getByText('INC-1')).toBeVisible();
});
it('keeps ticket work available when maintenance cannot be read', async()=>{
  setup(true);render(<WorkPage/>);
  const queue=await screen.findByRole('region',{name:'Work queue'});
  expect(within(queue).getByText('Add account export')).toBeVisible();
  expect(await screen.findByRole('alert')).toHaveTextContent('Maintenance status unavailable');
  expect(screen.getByRole('button',{name:'Retry maintenance'})).toBeEnabled();
});
it('shows a missing deep-linked item explicitly instead of substituting another ticket', async()=>{
  setup();window.history.replaceState({},'', '/?page=Work&workItem=ticket:MISSING');render(<WorkPage/>);
  expect(await screen.findByText(/This work item is unavailable/)).toBeVisible();
  expect(screen.queryByRole('button',{name:'Open ticket & agent controls'})).not.toBeInTheDocument();
});

it('acknowledges a persisted ticket while the model refresh is still pending', async()=>{
  let saved: Ticket | undefined;
  vi.stubGlobal('fetch',vi.fn(async(url: unknown, options?: RequestInit)=>{
    if(String(url).includes('forge-model.json')) return new Promise(()=>{});
    if(String(url)==='/api/forge/maintenance') return {ok:true,json:async()=>maintenance};
    const value=JSON.parse(String(options?.body ?? '{}'));
    if(value.action==='save') {saved=value.ticket;return {ok:true,json:async()=>({ticket:saved,revision:2})};}
    return {ok:true,json:async()=>({tickets:saved?[{ticket:saved,revision:2}]:[],launches:[],connectors:[]})};
  }));
  render(<WorkPage/>);const user=userEvent.setup();
  await user.click(screen.getByRole('button',{name:'New ticket'}));
  await user.type(screen.getByLabelText('Title'),'Persist without waiting for a crawl');
  await user.click(screen.getByRole('button',{name:'Create ticket'}));
  expect(await screen.findByRole('button',{name:'Save ticket'})).toBeEnabled();
  expect(screen.getByText('Checking current model revision…')).toBeVisible();
});

// @forge:test_case
// id: work_search_escape_regression
// name: Work Search Escape Regression
// symbol: verifyWorkSearchEscape
// description: Clear search in each planning view while retaining input focus and active filters.
// verifies:
// - criterion: criterion:unified_work_search
//   description: Both keyboard and button clearing restore the current view and filter results.
// @forge:end
async function verifyWorkSearchEscape({view, searchName, queueName}: {view:string; searchName:string; queueName:string}) {
  setup();
  render(<WorkPage/>);
  const user = userEvent.setup();
  const viewButton = screen.getByRole('button', {name: view});
  await user.click(viewButton);
  if (view === 'Workspace') {
    await user.click(screen.getByRole('button', {name: /Backlog/}));
  } else {
    await user.click(screen.getByRole('combobox', {name: 'Status'}));
    await user.click(screen.getByRole('option', {name: 'ready'}));
  }

  const queue = await screen.findByRole('region', {name: queueName});
  const search = screen.getByRole('searchbox', {name: searchName});
  const item = within(queue);
  expect(await item.findByText(ticket.title, {exact: true})).toBeVisible();

  await user.type(search, 'no matching work');
  expect(item.queryByText(ticket.title, {exact: true})).not.toBeInTheDocument();
  await user.keyboard('{Escape}');
  expect(search).toHaveValue('');
  expect(search).toHaveFocus();
  expect(item.getByText(ticket.title, {exact: true})).toBeVisible();
  expect(viewButton).toHaveAttribute('aria-pressed', 'true');
  if (view === 'Workspace') {
    expect(screen.getByRole('button', {name: /Backlog/})).toHaveAttribute('aria-pressed', 'true');
    expect(item.queryByText('INC-1')).not.toBeInTheDocument();
  } else {
    expect(screen.getByRole('combobox', {name: 'Status'})).toHaveTextContent('ready');
  }

  await user.type(search, 'no matching work');
  await user.click(screen.getByRole('button', {name: 'Clear search'}));
  expect(search).toHaveValue('');
  expect(item.getByText(ticket.title, {exact: true})).toBeVisible();
}

it.each([
  {view: 'Workspace', searchName: 'Search work', queueName: 'Work queue'},
  {view: 'Board', searchName: 'Search tickets', queueName: 'Ticket board'},
  {view: 'List', searchName: 'Search tickets', queueName: 'Ticket list'},
])('AC1 clears search with Escape and retains focus in $view', verifyWorkSearchEscape);
