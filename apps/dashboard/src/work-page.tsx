import { useURLValue } from './url-state';
import { WorkQueue } from './work-queue';
import { CheckoutStatus } from './checkout-status';
import { MaintenanceSettings } from './maintenance-panel';
import { useMaintenance } from './maintenance-state';
import { TicketProgress, ticketStages } from './ticket-progress';
import { AgentSessions } from './agent-sessions';
import { TicketVerification } from "./ticket-verification";
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog } from 'radix-ui';
import { Plus, RefreshCw, Search, Settings2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { workRequest, type Ticket, type WorkState, type GitHubState } from './work-api';
import { loadSnapshot } from './snapshot-provider';
import { rememberModel } from './model-cache';
import type { Snapshot } from './data';

const statuses = ['draft','ready','in_progress','in_review','done','blocked','cancelled'];
const types = ['bug','feature','optimisation','refactor','maintenance','investigation'];
const field = 'w-full rounded-sm border bg-background px-3 py-2 text-sm';
const label = 'grid gap-1 text-sm';
function fresh(): Ticket {
  return {version:1,id:`WORK-${crypto.randomUUID().slice(0,8)}`,title:'',type:'feature',status:'draft',priority:'normal',description:'',model_refs:[],acceptance:[],verification:{},delivery:{base_branch:'main'}};
}

// @forge:code
// id: manage_project_tickets
// name: Manage Project Tickets
// description: Unify requested tickets and maintenance incidents in an attention-first workspace, retaining optional planning views, protected ticket editing and native agent handoffs separately from verification.
//   Work search supports clearing a query with Escape while preserving focus and active filters.
// component: component:dashboard_workbench
// @forge:end
export function WorkPage({headerActions}: {headerActions?: HTMLElement | null} = {}) {
  const [data,setData] = useState<WorkState>({tickets:[],launches:[],connectors:[]});
  const [ticket,setTicket] = useState<Ticket | null>(null);
  const [savedTicket,setSavedTicket] = useState<Ticket | null>(null);
  const [pending,setPending] = useState<(() => void) | null>(null);
  const [revision,setRevision] = useState(0);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [syncBusy,setSyncBusy] = useState(false);
  const [githubBusy,setGithubBusy] = useState(false);
  const [codexBusy,setCodexBusy] = useState(false);
  const checkoutCommit = useRef<string | null>(null);
  const [filter,setFilter] = useState('all');
  const [storedView,setView] = useURLValue('workView','work');
  const view = ['board','list'].includes(storedView) ? storedView : 'work';
  const maintenance = useMaintenance();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [search,setSearch] = useState('');
  const [agent,setAgent] = useState('codex');
  const [requestId,setRequestId] = useState(() => crypto.randomUUID());
  const [source,setSource] = useState<Snapshot['source'] | null>(null);
  const [sourceError,setSourceError] = useState('');
  const sourceRequest = useRef(0);
  const refreshSource = async () => {
    const request = ++sourceRequest.current;
    setSource(null); setSourceError('Checking current model revision…');
    try { const snapshot=await loadSnapshot(); if(request===sourceRequest.current) { rememberModel(snapshot); setSource(snapshot.source); setSourceError(''); } }
    catch { if(request===sourceRequest.current) { setSource(null); setSourceError('Model revision unavailable. Refresh to check ticket evidence.'); } }
  };
  useEffect(()=>{void refreshSource();},[]);
  const evidenceRevision = source?.tree_state === 'dirty' ? null : source?.revision ?? null;
  const refresh = async () => { await Promise.all([workRequest<WorkState>().then(setData), refreshSource(), maintenance.refresh()]); };
  useEffect(() => { let alive=true; const load=async()=>{try { const next=await workRequest<WorkState>(); if(alive) {setData(next);setError(''); if(next.checkout?.commit && next.checkout.commit!==checkoutCommit.current) {checkoutCommit.current=next.checkout.commit;void refreshSource();}} } catch(e) {if(alive)setError((e as Error).message);} finally {if(alive)setLoading(false);} }; void load(); const timer=setInterval(()=>void load(),10000); return()=>{alive=false;clearInterval(timer);}; },[]);
  const checkUpdates = async () => {setSyncBusy(true);setError('');try {await workRequest({action:'sync'});await refresh();}catch(e){setError((e as Error).message);}finally{setSyncBusy(false);}};
  const reconnectGithub = async () => {setGithubBusy(true);setError('');try {const result=await workRequest<{github:GitHubState}>({action:'github_login'});setData(current=>({...current,checkout:current.checkout?{...current.checkout,github:result.github}:undefined}));await refresh();}catch(e){setError((e as Error).message);}finally{setGithubBusy(false);}};
  useEffect(()=>{if(!['starting','pending'].includes(data.checkout?.github?.state??''))return;let alive=true;const timer=setInterval(()=>{void workRequest<WorkState>().then(next=>{if(alive)setData(next);}).catch(()=>{});},2000);return()=>{alive=false;clearInterval(timer);};},[data.checkout?.github?.state]);
  const reconnectCodex = async () => {setCodexBusy(true);setError('');try {await workRequest({action:'codex_login'});await refresh();}catch(e){setError((e as Error).message);}finally{setCodexBusy(false);}};
  const cancel = (id:string) => void act(async()=>{await workRequest({action:'cancel',id});await refresh();});
  const patch = (change: Partial<Ticket>) => setTicket(current => current ? {...current,...change} : current);
  const act = async (action:()=>Promise<void>) => {setBusy(true);setError('');try {await action();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  const save = () => act(async()=>{const saved=await workRequest<{ticket:Ticket;revision:number}>({action:'save',ticket,revision});setTicket(saved.ticket);setSavedTicket(structuredClone(saved.ticket));setRevision(saved.revision);await workRequest<WorkState>().then(setData);void refreshSource();void maintenance.refresh();});
  const launch = () => act(async()=>{if(!ticket)return;await workRequest({action:'launch',ticket_id:ticket.id,agent,connector:'local',request_id:requestId});setRequestId(crypto.randomUUID());await refresh();});
  const choose = (next:Ticket, rev:number) => {setTicket(structuredClone(next));setSavedTicket(rev ? structuredClone(next) : null);setRevision(rev);setRequestId(crypto.randomUUID());};
  const dirty = !!ticket && JSON.stringify(ticket)!==JSON.stringify(savedTicket);
  const leave = (action: () => void) => { if (dirty) setPending(() => action); else action(); };
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    const navigate = (event: Event) => {
      event.preventDefault();
      setPending(() => (event as CustomEvent<() => void>).detail);
    };
    let currentURL = window.location.href;
    const pop = (event: PopStateEvent) => {
      if (event.state?.forgeNavigation) return;
      const target = window.location.href;
      if (target === currentURL) return;
      event.stopImmediatePropagation();
      window.history.replaceState(window.history.state, '', currentURL);
      setPending(() => () => {
        currentURL = target;
        window.history.replaceState(window.history.state, '', target);
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
    };
    window.addEventListener('beforeunload', beforeUnload);
    window.addEventListener('forge:navigate', navigate);
    window.addEventListener('popstate', pop, true);
    return () => {
      window.removeEventListener('beforeunload', beforeUnload);
      window.removeEventListener('forge:navigate', navigate);
      window.removeEventListener('popstate', pop, true);
    };
  }, [dirty]);
  const visible = data.tickets.filter(row => (filter==='all'||row.ticket.status===filter) && `${row.ticket.id} ${row.ticket.title}`.toLowerCase().includes(search.trim().toLowerCase()));
  const reconcile = (id:string) => {if(window.confirm('Confirm you have checked the local agent and it is no longer working on this ticket. This does not stop a running agent.'))void act(async()=>{await workRequest({action:'reconcile',id});await refresh();});};
  const card = (row: WorkState['tickets'][number]) => <li key={row.ticket.id}><button disabled={busy} className={`w-full rounded-md border bg-background p-3 text-left shadow-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${ticket?.id===row.ticket.id?'ring-1 ring-ring':''}`} onClick={()=>leave(()=>choose(row.ticket,row.revision))}><span className="block break-words text-sm font-medium leading-5">{row.ticket.title}</span>{view==='list' && <span className="mt-3 inline-flex rounded-full border bg-muted/50 px-2 py-1 text-xs text-muted-foreground">{ticketStages.find(([status])=>status===row.ticket.status)?.[1]}</span>}<TicketProgress row={row} data={data} revision={evidenceRevision} sourceDirty={source?.tree_state === 'dirty'}/></button></li>;
  const toolbar = <div className="flex flex-wrap items-center justify-end gap-2"><Button variant="outline" aria-label="Maintenance settings" onClick={()=>setSettingsOpen(value=>!value)} aria-expanded={settingsOpen}><Settings2/><span className="hidden sm:inline">Maintenance settings</span></Button><Button variant="outline" aria-label="Refresh" disabled={busy} onClick={()=>void act(refresh)}><RefreshCw/><span className="hidden sm:inline">Refresh</span></Button><Button aria-label="New ticket" disabled={busy} onClick={()=>leave(()=>choose(fresh(),0))}><Plus/><span className="hidden sm:inline">New ticket</span></Button></div>;
  return <section className="flex h-full min-h-0 flex-col gap-4 overflow-auto" aria-label="Work">
    <Dialog.Root open={!!pending} onOpenChange={open=>{if(!open)setPending(null);}}>
      <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-50 bg-black/40"/>
        <Dialog.Content onCloseAutoFocus={event=>event.preventDefault()} className="fixed left-1/2 top-1/2 z-50 w-96 max-w-[90vw] -translate-x-1/2 -translate-y-1/2 space-y-4 rounded border bg-background p-6">
          <Dialog.Title className="font-medium">Discard unsaved edits?</Dialog.Title>
          <Dialog.Description>Your ticket has unsaved changes.</Dialog.Description>
          <div className="flex justify-end gap-2"><Button variant="outline" onClick={()=>setPending(null)}>Keep editing</Button><Button onClick={()=>{const action=pending;setPending(null);setTicket(null);action?.();}}>Discard</Button></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    {headerActions ? createPortal(toolbar, headerActions) : toolbar}
    {data.checkout && <CheckoutStatus value={data.checkout} busy={syncBusy} check={()=>void checkUpdates()} reconnect={()=>void reconnectGithub()} githubBusy={githubBusy}/>}
    {data.checkout?.mode==='cloud' && data.agents?.codex && <section role="region" aria-label="Coding agent connection" className="flex flex-wrap items-center gap-3 rounded-sm border px-3 py-2 text-xs">
      <span role="status">{data.agents.codex.reason}</span>
      <Button variant="outline" size="sm" disabled={codexBusy||['starting','pending'].includes(data.agents.codex.state)} onClick={()=>void reconnectCodex()}>{['starting','pending'].includes(data.agents.codex.state)?'Codex sign-in pending':'Reconnect Codex'}</Button>
      {data.agents.codex.state==='pending' && /^[A-Z0-9]{4}-[A-Z0-9]{5}$/.test(data.agents.codex.user_code??'') && <>
        <code aria-label="Codex device code" className="select-all">{data.agents.codex.user_code}</code>
        <a className="underline underline-offset-4" href="https://auth.openai.com/codex/device" target="_blank" rel="noopener noreferrer">Open Codex sign-in</a>
        {data.agents.codex.expires_at && <span>Expires at {new Date(data.agents.codex.expires_at*1000).toLocaleTimeString()}</span>}
      </>}
    </section>}
    {maintenance.error && <div role="alert" className="flex flex-wrap items-center gap-3 rounded-sm border border-destructive p-3 text-sm"><span>{maintenance.error}</span><Button variant="outline" size="sm" onClick={()=>void maintenance.refresh()}>Retry maintenance</Button></div>}
    {settingsOpen && maintenance.data && <div className="rounded-md border p-4"><MaintenanceSettings data={maintenance.data} busy={maintenance.busy} toggle={maintenance.toggle}/>{!!maintenance.data.events.length && <details className="mt-4 border-t pt-3 text-xs"><summary className="cursor-pointer text-muted-foreground">Recent diagnostic events ({maintenance.data.events.length})</summary><ul className="mt-2 divide-y">{maintenance.data.events.slice(0,10).map(event=><li key={event.id} className="py-2">{new Date(event.at).toLocaleString()} · {event.code.replaceAll('_',' ')} · {event.environment} {event.detail && <p className="mt-1 break-words">{event.detail}</p>}</li>)}</ul></details>}</div>}
    {sourceError && <p role="status" className="text-sm text-muted-foreground">{sourceError}</p>}
    {error && !ticket && <p role="alert" className="rounded-sm border border-destructive p-3 text-sm">{error}</p>}
    <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-4" aria-label="Ticket list">
      <div className="flex shrink-0 flex-wrap items-end gap-3 border-b pb-4">
        <label className={`${label} min-w-48 max-w-sm flex-1`}>{view==='work'?'Search work':'Search tickets'}<div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input className={`${field} pl-9`} type="search" value={search} onChange={event=>setSearch(event.target.value)}
          onKeyDown={event=>{
            if(event.key==='Escape' && search && !event.nativeEvent.isComposing) {
              event.preventDefault();
              setSearch('');
            }
          }} placeholder="Title or ID"/></div></label>
        {search && <Button type="button" variant="outline" onClick={()=>setSearch('')}>Clear search</Button>}
        {view!=='work' && <div className={label}><span id="ticket-status-filter-label">Status</span><Select value={filter} onValueChange={setFilter}><SelectTrigger aria-labelledby="ticket-status-filter-label" className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All tickets</SelectItem>{statuses.map(s=><SelectItem key={s} value={s}>{s.replaceAll('_',' ')}</SelectItem>)}</SelectContent></Select></div>}
        <div className="ml-auto flex gap-1" aria-label="Work view"><Button variant={view==='work'?'secondary':'outline'} aria-pressed={view==='work'} onClick={()=>setView('work')}>Workspace</Button><Button variant={view==='board'?'secondary':'outline'} aria-pressed={view==='board'} onClick={()=>setView('board')}>Board</Button><Button variant={view==='list'?'secondary':'outline'} aria-pressed={view==='list'} onClick={()=>setView('list')}>List</Button></div>
      </div>
      {loading ? <p role="status">Loading tickets…</p> : <>
        {view!=='work' && data.tickets.length===0 && <p className="text-sm text-muted-foreground">No tickets yet. Create one with a clear outcome and acceptance criteria.</p>}
        {view!=='work' && data.tickets.length>0 && !visible.length && <p className="text-sm text-muted-foreground">No tickets match these filters.</p>}
        {view==='work' ? <WorkQueue data={data} maintenance={maintenance.data} revision={evidenceRevision} sourceDirty={source?.tree_state==='dirty'} search={search} busy={busy} onEdit={row=>leave(()=>choose(row.ticket,row.revision))} reconcile={reconcile} cancel={cancel}/> : view==='list' ? <ul className="grid content-start gap-2 sm:grid-cols-2 xl:grid-cols-3">{visible.map(card)}</ul> : <div className="min-h-0 min-w-0 flex-1 overflow-auto pb-2" role="region" aria-label="Ticket board" tabIndex={0}><div className="grid h-full min-h-[24rem] w-max min-w-full grid-flow-col auto-cols-[240px] items-stretch gap-3">{ticketStages.filter(([status])=>filter==='all'||filter===status).map(([status,name])=><section key={status} aria-label={`${name} tickets`} className="flex min-h-0 flex-col rounded-md border bg-muted/40"><h3 className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-3 text-sm font-medium">{name}<span className="rounded-sm bg-background px-2 py-0.5 text-xs text-muted-foreground">{visible.filter(row=>row.ticket.status===status).length}</span></h3><div className="min-h-0 flex-1 overflow-y-auto p-2"><ul className="space-y-2">{visible.filter(row=>row.ticket.status===status).map(card)}</ul>{!visible.some(row=>row.ticket.status===status)&&<p className="px-1 py-3 text-xs text-muted-foreground">No tickets</p>}</div><button type="button" disabled={busy} aria-label={`Add ticket to ${name}`} className="flex shrink-0 items-center gap-2 border-t px-3 py-3 text-left text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" onClick={()=>leave(()=>choose({...fresh(),status},0))}><Plus className="size-3.5"/>Add ticket</button></section>)}</div></div>}
      </>}
    </section>
    {ticket && <section className="fixed inset-y-0 right-0 z-40 w-full max-w-xl space-y-4 overflow-y-auto border-l bg-background p-5 shadow-xl sm:p-6" aria-label="Ticket details">
        <div className="flex items-center justify-between gap-3"><h2 className="font-medium">{savedTicket ? ticket.id : 'New ticket'}</h2><div className="flex gap-2"><Button variant="outline" disabled={busy} onClick={()=>leave(()=>setTicket(null))}>Close</Button><Button disabled={busy || !ticket.title.trim()} onClick={()=>void save()}>{savedTicket ? 'Save ticket' : 'Create ticket'}</Button></div></div>
        {error && <p role="alert" className="rounded-sm border border-destructive p-3 text-sm">{error}</p>}
        {!savedTicket && <p className="text-sm text-muted-foreground">Describe the work and add acceptance criteria. Save it as ready when an agent can start.</p>}
        {data.tickets.find(row=>row.ticket.id===ticket.id) && <TicketProgress row={data.tickets.find(row=>row.ticket.id===ticket.id)!} data={data} revision={evidenceRevision} sourceDirty={source?.tree_state === 'dirty'} detailed/>}
        {dirty && savedTicket && <p className="text-sm text-muted-foreground">Unsaved changes — verification below applies to the saved ticket.</p>}
        <label className={label}>Title<input className={field} value={ticket.title} maxLength={200} onChange={e=>patch({title:e.target.value})}/></label>
        <div className="grid gap-3 sm:grid-cols-3">{(['type','status','priority'] as const).map(key=><div className={label} key={key}><span id={`ticket-${key}-label`}>{key[0].toUpperCase()+key.slice(1)}</span><Select value={ticket[key]} onValueChange={value=>patch({[key]:value})}><SelectTrigger aria-labelledby={`ticket-${key}-label`} className="w-full"><SelectValue /></SelectTrigger><SelectContent>{(key==='type'?types:key==='status'?statuses:['low','normal','high','urgent']).map(s=><SelectItem key={s} value={s}>{s.replaceAll('_',' ')}</SelectItem>)}</SelectContent></Select></div>)}</div>
        {savedTicket && <TicketVerification key={`${ticket.id}-${revision}`} ticketId={ticket.id} state={data} revisionOverride={evidenceRevision}/>}
        <label className={label}>Description<textarea className={field} rows={3} value={ticket.description} onChange={e=>patch({description:e.target.value})}/></label>
        <label className={label}>Model references <span className="text-xs text-muted-foreground">One per line, for example flow:recover_payment or container:api.</span><textarea className={field} value={ticket.model_refs.join('\n')} onChange={e=>patch({model_refs:e.target.value.split('\n')})} onBlur={()=>patch({model_refs:ticket.model_refs.map(s=>s.trim()).filter(Boolean)})}/></label>
        <fieldset className="space-y-2"><legend className="text-sm font-medium">Acceptance criteria</legend>{ticket.acceptance.map((criterion,index)=><div className="flex items-center gap-2" key={criterion.id}><label className="sr-only" htmlFor={`criterion-${criterion.id}`}>{criterion.id}</label><span className="text-xs">{criterion.id}</span><input id={`criterion-${criterion.id}`} className={field} value={criterion.description} onChange={e=>patch({acceptance:ticket.acceptance.map((a,i)=>i===index?{...a,description:e.target.value}:a)})}/><Button variant="ghost" aria-label={`Remove ${criterion.id}`} onClick={()=>patch({acceptance:ticket.acceptance.filter((_,i)=>i!==index)})}>Remove</Button></div>)}<Button variant="outline" onClick={()=>{let n=1;while(ticket.acceptance.some(a=>a.id===`AC${n}`))n++;patch({acceptance:[...ticket.acceptance,{id:`AC${n}`,description:''}]});}}>Add criterion</Button></fieldset>
        <div className="grid gap-3 sm:grid-cols-2">{(['unit','e2e'] as const).map(layer=><label className={label} key={layer}>{layer==='unit'?'Unit test command':'E2E test command'}<input className={field} value={ticket.verification[layer]?.command ?? ''} onChange={e=>patch({verification:{...ticket.verification,[layer]:e.target.value?{...ticket.verification[layer],command:e.target.value}:undefined}})}/></label>)}</div>
        <label className={label}>E2E environment<input className={field} value={ticket.verification.e2e?.environment ?? ''} disabled={!ticket.verification.e2e} onChange={e=>patch({verification:{...ticket.verification,e2e:{...ticket.verification.e2e!,environment:e.target.value}}})}/></label>
        <div className="grid gap-3 sm:grid-cols-2"><label className={label}>Base branch<input className={field} value={ticket.delivery.base_branch} onChange={e=>patch({delivery:{...ticket.delivery,base_branch:e.target.value}})}/></label><label className={label}>Working branch<input className={field} value={ticket.delivery.working_branch??''} onChange={e=>patch({delivery:{...ticket.delivery,working_branch:e.target.value||null}})}/></label></div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={ticket.delivery.open_pull_request??false} onChange={e=>patch({delivery:{...ticket.delivery,open_pull_request:e.target.checked}})}/>Allow this cloud task to push a feature branch and open a draft PR</label>
        <label className={label}>GitHub pull request<input className={field} type="url" placeholder="https://github.com/owner/repo/pull/123" value={ticket.delivery.pull_request??''} onChange={e=>patch({delivery:{...ticket.delivery,pull_request:e.target.value||null}})}/></label>
        {ticket.delivery.pull_request && /^https:\/\/github.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(ticket.delivery.pull_request) && <div className="space-y-2 text-sm"><a className="underline" href={ticket.delivery.pull_request} target="_blank" rel="noreferrer">Open pull request</a></div>}
        {savedTicket && <><AgentSessions runs={data.launches.filter(run=>run.ticket===ticket.id)} busy={busy} reconcile={reconcile} cancel={cancel}/>
        <fieldset className="space-y-3 border-t pt-4"><legend className="text-sm font-medium">Coding agent</legend><div className="flex flex-wrap gap-3"><div className={label}><span id="ticket-agent-label">Agent</span><Select value={agent} onValueChange={setAgent}><SelectTrigger aria-labelledby="ticket-agent-label" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="codex">Codex CLI</SelectItem><SelectItem value="claude">Claude Code CLI</SelectItem></SelectContent></Select></div><Button className="self-end" disabled={busy || dirty || !['ready','blocked','in_progress'].includes(ticket.status)} onClick={()=>void launch()}>Start agent</Button></div><p className="text-xs text-muted-foreground">Save the ticket as ready before launching. The existing agent uses its own authentication and permissions. Completed sessions still need review and verification.</p></fieldset></>}
      </section>}
  </section>;
}
