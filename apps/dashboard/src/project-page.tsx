import { TicketProgress, ticketStages } from './ticket-progress';
import { AgentSessions } from './agent-sessions';
import { TicketVerification } from "./ticket-verification";
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog } from 'radix-ui';
import { Plus, RefreshCw, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { workRequest, type Ticket, type WorkState } from './work-api';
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
// description: Search ticket queries ignoring surrounding whitespace without changing the input, and clear queries; create and edit model-linked tickets with explicit discard protection for editor and navigation changes; launch agents and show process state separately from verification.
// component: component:dashboard_workbench
// @forge:end
export function ProjectPage({headerActions}: {headerActions?: HTMLElement | null} = {}) {
  const [data,setData] = useState<WorkState>({tickets:[],launches:[],connectors:[]});
  const [ticket,setTicket] = useState<Ticket | null>(null);
  const [savedTicket,setSavedTicket] = useState<Ticket | null>(null);
  const [pending,setPending] = useState<(() => void) | null>(null);
  const [revision,setRevision] = useState(0);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(true);
  const [filter,setFilter] = useState('all');
  const [view,setView] = useState<'board'|'list'>('board');
  const [search,setSearch] = useState('');
  const [agent,setAgent] = useState('codex');
  const [requestId,setRequestId] = useState(() => crypto.randomUUID());
  const [source,setSource] = useState<Snapshot['source'] | null>(null);
  const [sourceError,setSourceError] = useState('');
  const refreshSource = async () => {
    try { const snapshot=await loadSnapshot(); rememberModel(snapshot); setSource(snapshot.source); setSourceError(''); }
    catch { setSource(null); setSourceError('Model revision unavailable. Refresh to check ticket evidence.'); }
  };
  useEffect(()=>{void refreshSource();},[]);
  const evidenceRevision = source?.tree_state === 'dirty' ? null : source?.revision ?? null;
  const refresh = async () => { await Promise.all([workRequest<WorkState>().then(setData), refreshSource()]); };
  useEffect(() => { let alive=true; const load=async()=>{try { const next=await workRequest<WorkState>(); if(alive) {setData(next);setError('');} } catch(e) {if(alive)setError((e as Error).message);} finally {if(alive)setLoading(false);} }; void load(); const timer=setInterval(()=>void load(),10000); return()=>{alive=false;clearInterval(timer);}; },[]);
  const patch = (change: Partial<Ticket>) => setTicket(current => current ? {...current,...change} : current);
  const act = async (action:()=>Promise<void>) => {setBusy(true);setError('');try {await action();}catch(e){setError((e as Error).message);}finally{setBusy(false);}};
  const save = () => act(async()=>{const saved=await workRequest<{ticket:Ticket;revision:number}>({action:'save',ticket,revision});setTicket(saved.ticket);setSavedTicket(structuredClone(saved.ticket));setRevision(saved.revision);await refresh();});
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
  const card = (row: WorkState['tickets'][number]) => <li key={row.ticket.id}><button disabled={busy} className={`w-full rounded-md border bg-background p-3 text-left shadow-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${ticket?.id===row.ticket.id?'ring-1 ring-ring':''}`} onClick={()=>leave(()=>choose(row.ticket,row.revision))}><span className="block break-words text-sm font-medium leading-5">{row.ticket.title}</span>{view==='list' && <span className="mt-3 inline-flex rounded-full border bg-muted/50 px-2 py-1 text-xs text-muted-foreground">{ticketStages.find(([status])=>status===row.ticket.status)?.[1]}</span>}<TicketProgress row={row} data={data} revision={evidenceRevision} sourceDirty={source?.tree_state === 'dirty'}/></button></li>;
  const toolbar = <div className="flex items-center justify-end gap-2"><Button variant="outline" disabled={busy} onClick={()=>void act(refresh)}><RefreshCw/>Refresh</Button><Button disabled={busy} onClick={()=>leave(()=>choose(fresh(),0))}><Plus/>New ticket</Button></div>;
  return <section className="flex h-full min-h-0 flex-col gap-4 overflow-auto" aria-label="Project management">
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
    {sourceError && <p role="status" className="text-sm text-muted-foreground">{sourceError}</p>}
    {error && !ticket && <p role="alert" className="rounded-sm border border-destructive p-3 text-sm">{error}</p>}
    <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-4" aria-label="Ticket list">
      <div className="flex shrink-0 flex-wrap items-end gap-3 border-b pb-4">
        <label className={`${label} min-w-48 max-w-sm flex-1`}>Search tickets<div className="relative"><Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"/><input className={`${field} pl-9`} type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Title or ticket ID"/></div></label>
        {search && <Button type="button" variant="outline" onClick={()=>setSearch('')}>Clear search</Button>}
        <div className={label}><span id="ticket-status-filter-label">Status</span><Select value={filter} onValueChange={setFilter}><SelectTrigger aria-labelledby="ticket-status-filter-label" className="w-40"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">All tickets</SelectItem>{statuses.map(s=><SelectItem key={s} value={s}>{s.replaceAll('_',' ')}</SelectItem>)}</SelectContent></Select></div>
        <div className="ml-auto flex gap-1" aria-label="Ticket view"><Button variant={view==='board'?'secondary':'outline'} aria-pressed={view==='board'} onClick={()=>setView('board')}>Board</Button><Button variant={view==='list'?'secondary':'outline'} aria-pressed={view==='list'} onClick={()=>setView('list')}>List</Button></div>
      </div>
      {loading ? <p role="status">Loading tickets…</p> : <>
        {data.tickets.length===0 && <p className="text-sm text-muted-foreground">No tickets yet. Create one with a clear outcome and acceptance criteria.</p>}
        {data.tickets.length>0 && !visible.length && <p className="text-sm text-muted-foreground">No tickets match these filters.</p>}
        {view==='list' ? <ul className="grid content-start gap-2 sm:grid-cols-2 xl:grid-cols-3">{visible.map(card)}</ul> : <div className="min-h-0 min-w-0 flex-1 overflow-auto pb-2" role="region" aria-label="Ticket board" tabIndex={0}><div className="grid h-full min-h-[24rem] w-max min-w-full grid-flow-col auto-cols-[240px] items-stretch gap-3">{ticketStages.filter(([status])=>filter==='all'||filter===status).map(([status,name])=><section key={status} aria-label={`${name} tickets`} className="flex min-h-0 flex-col rounded-md border bg-muted/40"><h3 className="flex shrink-0 items-center justify-between gap-2 border-b px-3 py-3 text-sm font-medium">{name}<span className="rounded-sm bg-background px-2 py-0.5 text-xs text-muted-foreground">{visible.filter(row=>row.ticket.status===status).length}</span></h3><div className="min-h-0 flex-1 overflow-y-auto p-2"><ul className="space-y-2">{visible.filter(row=>row.ticket.status===status).map(card)}</ul>{!visible.some(row=>row.ticket.status===status)&&<p className="px-1 py-3 text-xs text-muted-foreground">No tickets</p>}</div><button type="button" disabled={busy} aria-label={`Add ticket to ${name}`} className="flex shrink-0 items-center gap-2 border-t px-3 py-3 text-left text-xs text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring" onClick={()=>leave(()=>choose({...fresh(),status},0))}><Plus className="size-3.5"/>Add ticket</button></section>)}</div></div>}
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
        <label className={label}>GitHub pull request<input className={field} type="url" placeholder="https://github.com/owner/repo/pull/123" value={ticket.delivery.pull_request??''} onChange={e=>patch({delivery:{...ticket.delivery,pull_request:e.target.value||null}})}/></label>
        {ticket.delivery.pull_request && /^https:\/\/github.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(ticket.delivery.pull_request) && <div className="space-y-2 text-sm"><a className="underline" href={ticket.delivery.pull_request} target="_blank" rel="noreferrer">Open pull request</a></div>}
        {savedTicket && <><AgentSessions runs={data.launches.filter(run=>run.ticket===ticket.id)} busy={busy} reconcile={id=>{if(window.confirm('Confirm you have checked the local agent and it is no longer working on this ticket. This does not stop a running agent.'))void act(async()=>{await workRequest({action:'reconcile',id});await refresh();});}}/>
        <fieldset className="space-y-3 border-t pt-4"><legend className="text-sm font-medium">Coding agent</legend><div className="flex flex-wrap gap-3"><div className={label}><span id="ticket-agent-label">Agent</span><Select value={agent} onValueChange={setAgent}><SelectTrigger aria-labelledby="ticket-agent-label" className="w-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="codex">Codex CLI</SelectItem><SelectItem value="claude">Claude Code CLI</SelectItem></SelectContent></Select></div><Button className="self-end" disabled={busy || dirty || !['ready','blocked','in_progress'].includes(ticket.status)} onClick={()=>void launch()}>Start agent</Button></div><p className="text-xs text-muted-foreground">Save the ticket as ready before launching. The existing agent uses its own authentication and permissions. Completed sessions still need review and verification.</p></fieldset></>}
      </section>}
  </section>;
}
