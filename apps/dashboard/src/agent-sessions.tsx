import { useEffect, useState } from 'react';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Activity, ChevronDown, Terminal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { workRequest, type WorkState } from './work-api';

type Run = WorkState['launches'][number];
interface Event {id:string;kind:string;title:string;text:string;state:string}
interface Output {events:Event[];available:boolean;truncated:boolean}

// @forge:code
// id: view_agent_sessions
// name: View Agent Sessions
// description: Browse existing CLI sessions with live messages and command output, distinct from ticket acceptance evidence.
// component: component:dashboard_workbench
// @forge:end
export function AgentSessions({runs, cloud, busy, reconcile}: {
  runs:Run[]; cloud:boolean; busy:boolean; reconcile:(id:string)=>void;
}) {
  const [selected,setSelected]=useState<string|null>(null);
  const [open,setOpen]=useState(true);
  const run=runs.find(item=>item.id===selected)??runs[0];
  if(!run)return null;
  return <section aria-label="Agent activity" className="min-w-0 rounded-sm border bg-background">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
      <button type="button" className="flex items-center gap-2 text-sm font-medium" aria-expanded={open} onClick={()=>setOpen(!open)}>
        <Activity className="size-4" aria-hidden="true"/>Agent activity<ChevronDown className={`size-4 ${open?'':'-rotate-90'}`} aria-hidden="true"/>
      </button>
      <span role="status" className="text-xs">{run.agent} · {run.state.replaceAll('_',' ')}</span>
    </div>
    {open&&<div className="space-y-3 p-4">
      {runs.length>1&&<div className="flex flex-wrap gap-2" aria-label="Agent sessions">{runs.map(item=><Button key={item.id} size="sm" variant={run.id===item.id?'secondary':'outline'} aria-pressed={run.id===item.id} onClick={()=>setSelected(item.id)}>{item.agent} · {item.state} · {item.id.slice(0,8)}</Button>)}</div>}
      <div className="space-y-1 text-xs text-muted-foreground"><p>{run.detail||(run.state==='queued'?'Waiting for a connector to claim this request.':'Waiting for the first agent update.')}</p><p>Last update: {new Date(run.updated*1000).toLocaleString()} · Session <span className="break-all">{run.id}</span></p></div>
      {run.state==='unknown'&&<p className="text-sm" role="status">Heartbeat lost. The agent may still be running; check the local process before reconciling.</p>}
      {cloud?<p className="text-sm text-muted-foreground">Status is reported by your local connector. Detailed activity stays on that machine; inspect .forge/local/agent-sessions on that machine for the native session log.</p>:<SessionOutput key={run.id} run={run}/>}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><p className="text-xs text-muted-foreground">Agent completion is separate from review and passing tests.</p>{['queued','unknown'].includes(run.state)&&<Button variant="outline" size="sm" disabled={busy} onClick={()=>reconcile(run.id)}>Reconcile session</Button>}</div>
    </div>}
  </section>;
}

function SessionOutput({run}:{run:Run}) {
  const [output,setOutput]=useState<Output|null>(null);
  const [error,setError]=useState('');
  const [refresh,setRefresh]=useState(0);
  const [loading,setLoading]=useState(true);
  useEffect(()=>{
    const controller=new AbortController();let pending=false;
    const load=async()=>{
      if(pending)return;pending=true;
      try{
        const next=await workRequest<Output>({action:'activity',id:run.id},controller.signal);
        if(!Array.isArray(next.events))throw new Error('Agent activity response is invalid.');
        if(!controller.signal.aborted){setOutput(next);setError('');}
      }catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
      finally{pending=false;if(!controller.signal.aborted)setLoading(false);}
    };
    void load();
    const timer=['running','queued','unknown'].includes(run.state)?setInterval(()=>void load(),3000):undefined;
    return()=>{controller.abort();if(timer)clearInterval(timer);};
  },[run.id,run.state,refresh]);
  return <div className="space-y-2">
    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{['running','queued','unknown'].includes(run.state)?'Live · refreshes every 3 seconds':'Session output'} · Latest first</span><Button variant="ghost" size="sm" onClick={()=>setRefresh(value=>value+1)}>Refresh activity</Button></div>
    {error&&<p role="alert" className="text-sm text-destructive">{error} {output?'Showing the last retrieved activity.':''}</p>}
    {loading&&!output?<p role="status" className="text-sm">Loading agent activity…</p>:!output?.events.length?<p className="py-3 text-sm text-muted-foreground">{output?.available?'No displayable messages yet. The native CLI may still be starting.':'No session output yet. It appears after the local CLI starts.'}</p>:<ol aria-label="Session activity" className="max-h-[28rem] divide-y overflow-y-auto overscroll-contain border-y">{[...output.events].reverse().map(event=><li key={event.id} className="min-w-0 py-3 text-sm">{event.kind==='message'||event.kind==='error'||event.kind==='notice'?<div><p className="mb-1 text-xs font-medium text-muted-foreground">{event.title}{event.state?` · ${event.state}`:''}</p><div className="document-markdown break-words text-sm [overflow-wrap:anywhere]"><Markdown remarkPlugins={[remarkGfm]}>{event.text}</Markdown></div></div>:<details className="rounded-sm border bg-background p-2"><summary className="cursor-pointer break-words [overflow-wrap:anywhere]"><Terminal className="mr-1 inline size-3" aria-hidden="true"/><span className="font-mono text-xs">{event.title.length>150?event.title.slice(0,150)+"…":event.title}</span>{event.state&&<span className="ml-2 text-xs text-muted-foreground">{event.state}</span>}</summary><pre className="mt-2 whitespace-pre-wrap break-words text-xs [overflow-wrap:anywhere]">{event.title}{'\n\n'}{event.text||'No output reported yet.'}</pre></details>}</li>)}</ol>}
    {output?.truncated&&<p className="text-xs text-muted-foreground">Showing the most recent activity. Older or oversized output remains in the native local log.</p>}
  </div>;
}
