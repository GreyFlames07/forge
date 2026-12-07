import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { WorkPage } from './work-page';
import { criterionOutcome, type TicketEvidence } from './ticket-verification';
afterEach(()=>vi.unstubAllGlobals());
// @forge:test_case
// id: project_management_controls
// symbol: creates a ticket with stable acceptance identifiers through the API
// name: Project Management Controls
// description: Create a ticket through its accessible form and distinguish missing, stale, skipped and revision-bound native evidence.
// verifies:
// - criterion: criterion:ticket_edit_integrity
//   description: Create a ticket with stable acceptance IDs through the form.
// - criterion: criterion:ticket_evidence_truth
//   description: Distinguish stale, source-unverified and skipped evidence from a full pass.
// @forge:end
it('creates a ticket with stable acceptance identifiers through the API',async()=>{
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({tickets:[],launches:[],connectors:[]})});
  vi.stubGlobal('fetch',fetcher);
  render(<WorkPage/>);
  await userEvent.click(screen.getByRole('button',{name:'Board'}));
  await screen.findByText(/No tickets yet/);
  const user=userEvent.setup();
  await user.click(screen.getByRole('button',{name:'New ticket'}));
  expect(document.querySelector('select:not([aria-hidden="true"])')).toBeNull();
  expect(screen.getByRole('heading',{name:'New ticket'})).toBeInTheDocument();
  expect(screen.queryByRole('button',{name:'Start agent'})).not.toBeInTheDocument();
  for (const [label, option] of [['Type','bug'], ['Priority','high']]) {
    await user.click(within(screen.getByRole('region',{name:'Ticket details'})).getByRole('combobox',{name:label}));
    await user.click(await screen.findByRole('option',{name:option}));
  }
  await user.type(screen.getByLabelText('Title'), 'Repair persistence');
  await user.click(screen.getByRole('button',{name:'Add criterion'}));
  await user.type(screen.getByLabelText('AC1'),'Notes survive reload');
  await user.click(screen.getByRole('button',{name:'Create ticket'}));
  await waitFor(()=>expect(fetcher.mock.calls.some(call=>call[1].body && JSON.parse(call[1].body).action==='save')).toBe(true));
  const payload=JSON.parse(fetcher.mock.calls.find(call=>call[1].body && JSON.parse(call[1].body).action==='save')![1].body);
  expect(payload.ticket.acceptance).toEqual([{id:'AC1',description:'Notes survive reload'}]);
  expect(payload.revision).toBe(0);
  expect(payload.ticket.type).toBe('bug');
  expect(payload.ticket.priority).toBe('high');
});
it('uses the latest coherent run and never passes skipped or unverified source',()=>{
  const evidence:TicketEvidence={id:'r1',ticket:'WORK-1',ticket_digest:'digest',layer:'unit',revision:'sha',source_clean:true,environment:null,deployed_revision:null,working_tree_digest:null,substitutes:[],artifacts:{},tests:[{id:'one',status:'passed',criteria:['AC1']},{id:'two',status:'skipped',criteria:['AC1']}]};
  expect(criterionOutcome([evidence],'AC1','unit','digest','sha')).toBe('incomplete');
  expect(criterionOutcome([evidence],'AC1','unit','digest',null)).toBe('stale');
  expect(criterionOutcome([{...evidence,source_clean:false}],'AC1','unit','digest','sha')).toBe('source unverified');
  expect(criterionOutcome([{...evidence,tests:[evidence.tests[0]]},{...evidence,tests:[{id:'old',status:'failed',criteria:['AC1']}]}],'AC1','unit','digest','sha')).toBe('passed');
});

it('AC1 AC2 AC3 AC4 preserves edits until discard and guards navigation only while dirty', async()=>{
  const { useURLValue } = await import('./url-state');
  const saved={version:1,id:'WORK-test',title:'Saved ticket',type:'bug',status:'ready',priority:'normal',description:'Saved description',model_refs:[],acceptance:[],verification:{},delivery:{base_branch:'main'}};
  vi.stubGlobal('fetch',vi.fn(async(_url,options)=>{
    const request=JSON.parse(options.body);
    return {ok:true,json:async()=>request.action==='save' ? {ticket:request.ticket,revision:2} : {tickets:[{ticket:saved,revision:1}],launches:[],connectors:[]}};
  }));
  function Navigation(){const [,setPage]=useURLValue('page');return <button onClick={()=>setPage('Overview')}>Navigate</button>;}
  render(<><WorkPage/><Navigation/></>);
  await userEvent.click(screen.getByRole('button',{name:'Board'}));
  const user=userEvent.setup();
  await user.click(await screen.findByText('Saved ticket'));
  await user.click(screen.getByRole('button',{name:/^Close$/}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  await user.click(screen.getByText('Saved ticket'));
  await user.type(screen.getByLabelText('Title'),' edited');
  await user.type(screen.getByLabelText('Description'),' edited');
  const edits: [string | RegExp,string][]=[[/Model references/,'code:manage_project_tickets'],['Unit test command','npm test'],['E2E test command','npm run test:browser'],['E2E environment','local'],['Base branch','base'],['Working branch','work'],['GitHub pull request','https://github.com/example/repo/pull/1']];
  for(const [label,value] of edits){await user.clear(screen.getByLabelText(label));await user.type(screen.getByLabelText(label),value);}
  await user.click(screen.getByRole('button',{name:'Add criterion'}));
  await user.type(screen.getByLabelText('AC1'),'Unsaved criterion');
  for(const [label,option] of [['Type','investigation'],['Status','blocked'],['Priority','urgent']]){await user.click(within(screen.getByRole('region',{name:'Ticket details'})).getByRole('combobox',{name:label}));await user.click(screen.getByRole('option',{name:option}));}

  await user.click(screen.getByRole('button',{name:/^Close$/}));
  await user.click(screen.getByRole('button',{name:'Keep editing'}));
  expect(screen.getByLabelText('Title')).toHaveValue('Saved ticket edited');
  expect(screen.getByLabelText('Description')).toHaveValue('Saved description edited');
  for(const [label,value] of edits)expect(screen.getByLabelText(label)).toHaveValue(value);
  expect(screen.getByLabelText('AC1')).toHaveValue('Unsaved criterion');
  for(const [label,value] of [['Type','investigation'],['Status','blocked'],['Priority','urgent']])expect(within(screen.getByRole('region',{name:'Ticket details'})).getByRole('combobox',{name:label})).toHaveTextContent(value);
  const unload=new Event('beforeunload',{cancelable:true});
  window.dispatchEvent(unload);expect(unload.defaultPrevented).toBe(true);
  await user.click(screen.getByRole('button',{name:'Navigate'}));
  await user.click(screen.getByRole('button',{name:'Keep editing'}));
  expect(new URLSearchParams(location.search).get('page')).not.toBe('Overview');
  await user.click(screen.getByText('Saved ticket'));
  await user.click(screen.getByRole('button',{name:/^Discard$/}));
  expect(screen.getByLabelText('Title')).toHaveValue('Saved ticket');
  await user.type(screen.getByLabelText('Title'),' saved');
  await user.click(screen.getByRole('button',{name:'Save ticket'}));
  await waitFor(()=>expect(screen.getByRole('button',{name:'Save ticket'})).toBeEnabled());
  await user.click(screen.getByRole('button',{name:/^Close$/}));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  const cleanUnload=new Event('beforeunload',{cancelable:true});window.dispatchEvent(cleanUnload);
  expect(cleanUnload.defaultPrevented).toBe(false);
});

it('AC1 clears ticket search and restores tickets in both views while preserving the status filter', async()=>{
  const tickets=[
    {id:'WORK-alpha',title:'Alpha ticket',status:'ready'},
    {id:'WORK-beta',title:'Beta ticket',status:'ready'},
    {id:'WORK-draft',title:'Draft ticket',status:'draft'},
  ].map(ticket=>({ticket:{version:1,type:'feature',priority:'normal',description:'',model_refs:[],acceptance:[],verification:{},delivery:{base_branch:'main'},...ticket},revision:1}));
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({tickets,launches:[],connectors:[]})}));
  render(<WorkPage/>);
  await userEvent.click(screen.getByRole('button',{name:'Board'}));
  const user=userEvent.setup();
  await screen.findByText('Alpha ticket');
  const search=screen.getByRole('searchbox',{name:'Search tickets'});
  expect(screen.queryByRole('button',{name:'Clear search'})).not.toBeInTheDocument();
  await user.click(screen.getByRole('combobox',{name:'Status'}));
  await user.click(screen.getByRole('option',{name:'ready'}));
  for(const view of ['Board','List']){
    await user.click(screen.getByRole('button',{name:view}));
    await user.type(search,'Alpha');
    expect(screen.getByText('Alpha ticket')).toBeVisible();
    expect(screen.queryByText('Beta ticket')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button',{name:'Clear search'}));
    expect(search).toHaveValue('');
    expect(screen.getByText('Alpha ticket')).toBeVisible();
    expect(screen.getByText('Beta ticket')).toBeVisible();
    expect(screen.queryByText('Draft ticket')).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:'Clear search'})).not.toBeInTheDocument();
    await user.type(search,'no-matching-ticket');
    expect(screen.getByText('No tickets match these filters.')).toBeVisible();
    await user.click(screen.getByRole('button',{name:'Clear search'}));
    expect(screen.getByText('Beta ticket')).toBeVisible();
  }
});

it('AC1 ignores surrounding search whitespace in board and list without changing input or status', async()=>{
  const tickets=[
    {id:'WORK-alpha',title:'Alpha ticket',status:'ready'},
    {id:'WORK-beta',title:'Beta ticket',status:'ready'},
    {id:'WORK-draft',title:'Alpha draft',status:'draft'},
  ].map(ticket=>({ticket:{version:1,type:'feature',priority:'normal',description:'',model_refs:[],acceptance:[],verification:{},delivery:{base_branch:'main'},...ticket},revision:1}));
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({tickets,launches:[],connectors:[]})}));
  render(<WorkPage/>);
  await userEvent.click(screen.getByRole('button',{name:'Board'}));
  const user=userEvent.setup();
  await screen.findByText('Alpha ticket');
  const search=screen.getByRole('searchbox',{name:'Search tickets'});
  await user.click(screen.getByRole('combobox',{name:'Status'}));
  await user.click(screen.getByRole('option',{name:'ready'}));
  const list=within(screen.getByRole('region',{name:'Ticket list'}));
  for(const view of ['Board','List']){
    await user.click(screen.getByRole('button',{name:view}));
    for(const query of ['Alpha','WORK-alpha','']){
      await user.clear(search);
      if(query) await user.type(search,query);
      const expected=list.getAllByRole('listitem').map(item=>item.textContent);
      for(const padded of [`  ${query}`,`${query}  `,`  ${query}  `]){
        await user.clear(search);
        await user.type(search,padded);
        expect(search).toHaveValue(padded);
        expect(list.getAllByRole('listitem').map(item=>item.textContent)).toEqual(expected);
        expect(screen.getByRole('combobox',{name:'Status'})).toHaveTextContent('ready');
        expect(screen.getByRole('button',{name:view})).toHaveAttribute('aria-pressed','true');
        expect(screen.queryByText('Alpha draft')).not.toBeInTheDocument();
      }
    }
  }
});

it('loads the current model revision before assessing linked ticket evidence on direct entry', async()=>{
  const saved={version:1,id:'WORK-direct',title:'Direct entry',type:'bug',status:'ready',priority:'normal',description:'',model_refs:[],acceptance:[{id:'AC1',description:'Works'}],verification:{e2e:{command:'browser',environment:'local'}},delivery:{base_branch:'main'}};
  const proof={id:'e2e',ticket:'WORK-direct',ticket_digest:'intent',layer:'e2e',revision:'sha',source_clean:true,environment:'local',deployed_revision:'sha',working_tree_digest:null,substitutes:[],tests:[{id:'case',status:'passed',criteria:['AC1']}],artifacts:{}};
  vi.stubGlobal('fetch',vi.fn(async(url,options)=>{
    if(String(url).includes('forge-model.json')) return {ok:true,json:async()=>({schema_version:'1.1.0',model:{},links:[],findings:[],locations:{},sources:{},source_errors:{},freshness:{},source:{revision:'sha',tree_state:'clean'}})};
    return {ok:true,json:async()=>({tickets:[{ticket:saved,revision:1,digest:'intent'}],launches:[],connectors:[],evidence:[proof]})};
  }));
  render(<WorkPage/>);
  await userEvent.click(screen.getByRole('button',{name:'Board'}));
  const user=userEvent.setup();
  await user.click(await screen.findByText('Direct entry'));
  await waitFor(()=>expect(screen.getByRole('region',{name:'Ticket details'})).toHaveTextContent('Verification incomplete · 1/2 acceptance checks'));
  expect(within(screen.getByRole('table')).getByText('passed')).toBeInTheDocument();
});

it('opens a new ticket in the selected board column', async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({tickets:[],launches:[],connectors:[]})}));
  render(<WorkPage/>);
  await userEvent.click(screen.getByRole('button',{name:'Board'}));
  await screen.findByRole('region',{name:'Ticket board'});
  const user=userEvent.setup();
  await user.click(screen.getByRole('button',{name:'Add ticket to In progress'}));
  expect(within(screen.getByRole('region',{name:'Ticket details'})).getByRole('combobox',{name:'Status'})).toHaveTextContent('in progress');
  expect(screen.getByRole('region',{name:'Ticket board'})).toBeInTheDocument();
});

it('places project actions in the shared page header', async()=>{
  vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({tickets:[],launches:[],connectors:[]})}));
  const header=document.createElement('header');
  document.body.appendChild(header);
  const {unmount}=render(<WorkPage headerActions={header}/>);
  await screen.findByRole('region',{name:'Unified work'});
  expect(within(header).getByRole('button',{name:'Refresh'})).toBeInTheDocument();
  await userEvent.setup().click(within(header).getByRole('button',{name:'New ticket'}));
  expect(screen.getByRole('region',{name:'Ticket details'})).toBeInTheDocument();
  unmount();
  header.remove();
});

it('starts GitHub reconnect through the protected Work API and shows pending instructions',async()=>{
  let github={state:'auth_required',reason:'GitHub sign-in required',user_code:''};
  const checkout={mode:'cloud',branch:'main',commit:'1234567890abcdef',tracking_branch:'main',remote_commit:null,state:'auth_required',reason:'GitHub sign-in required',dirty:false,last_checked:null};
  const fetcher=vi.fn(async(_url,options)=>{
    const action=options?.body ? JSON.parse(options.body).action : null;
    if(action==='github_login'){github={state:'pending',reason:'Authorize this worker in GitHub',user_code:'ABCD-1234'};return {ok:true,json:async()=>({github})};}
    return {ok:true,json:async()=>({tickets:[],launches:[],connectors:[],checkout:{...checkout,github}})};
  });
  vi.stubGlobal('fetch',fetcher);render(<WorkPage/>);
  await userEvent.click(await screen.findByRole('button',{name:'Reconnect GitHub'}));
  expect(await screen.findByLabelText('GitHub device code')).toHaveTextContent('ABCD-1234');
  const call=fetcher.mock.calls.find(([,options])=>options?.body&&JSON.parse(options.body).action==='github_login');
  expect(call?.[1].headers['X-Forge-Observe']).toBe('1');
});

// @forge:test_case
// id: worker_codex_connection_controls
// symbol: connects Codex through Work and keeps the verification destination fixed
// name: Worker Codex Connection Controls
// description: Substitute the Work API to exercise reconnect, public device-code presentation,
//   a fixed verification link and disabled controls while native consent is pending.
// verifies:
// - criterion: criterion:cloud_codex_device_login
//   description: Request worker-native login without accepting arbitrary verification destinations.
// @forge:end
it('connects Codex through Work and keeps the verification destination fixed',async()=>{
  let auth={state:'auth_required',reason:'Sign in to Codex',user_code:undefined as string|undefined,verification_uri:undefined as string|undefined};
  const fetcher=vi.fn(async(url:unknown,options?:RequestInit)=>{
    if(String(url).includes('forge-model.json'))return {ok:true,json:async()=>({schema_version:'1.1.0',model:{},links:[],findings:[],locations:{},freshness:{},source:{revision:'baseline',tree_state:'clean'}})};
    if(String(url)==='/api/forge/maintenance')return {ok:true,json:async()=>({settings:{enabled:false,verification:{}},runner:{state:'unknown'},incidents:[],events:[]})};
    const action=options?.body?JSON.parse(String(options.body)).action:'list';
    if(action==='codex_login')auth={state:'pending',reason:'Authorize this worker',user_code:'ABCD-12345',verification_uri:'https://untrusted.invalid'};
    return {ok:true,json:async()=>({tickets:[],launches:[],connectors:[],checkout:{mode:'cloud',branch:'main',commit:'baseline',state:'synced',dirty:false,reason:'Current'},agents:{codex:auth}})};
  });
  vi.stubGlobal('fetch',fetcher);
  render(<WorkPage/>);
  const region=await screen.findByRole('region',{name:'Coding agent connection'});
  await userEvent.click(within(region).getByRole('button',{name:'Reconnect Codex'}));
  expect(await within(region).findByLabelText('Codex device code')).toHaveTextContent('ABCD-12345');
  expect(within(region).getByRole('link',{name:'Open Codex sign-in'})).toHaveAttribute('href','https://auth.openai.com/codex/device');
  expect(within(region).getByRole('button',{name:'Codex sign-in pending'})).toBeDisabled();
  const requests=fetcher.mock.calls.filter(call=>call[1]?.body).map(call=>JSON.parse(String(call[1]?.body)));
  expect(requests).toContainEqual({action:'codex_login'});
});
