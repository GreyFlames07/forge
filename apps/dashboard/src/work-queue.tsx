import { useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { AgentSessions } from './agent-sessions';
import { AgentContextBlockers } from './agent-context-blockers';
import { MaintenanceReview } from './maintenance-review';
import { ReviewEvidence } from './maintenance-panel';
import type { MaintenanceState } from './maintenance-state';
import { TicketProgress } from './ticket-progress';
import { TicketVerification } from './ticket-verification';
import { useURLValue } from './url-state';
import { workGroups, workItems, type WorkGroup } from './work-items';
import type { WorkState } from './work-api';
import { cachedModel } from './model-cache';
import { projectRecords } from './data';

// @forge:code
// id: render_unified_work_queue
// name: Render Unified Work Queue
// description: Prioritize requested and detected work in one themed queue with revision-bound evidence,
//   incident activity, model references and native review actions; separate execution from recovery.
// component: component:dashboard_workbench
// symbol: WorkQueue
// @forge:end
export function WorkQueue({data, maintenance, revision, sourceDirty, search, busy, onEdit, reconcile, cancel}: {
  data: WorkState; maintenance: MaintenanceState | null; revision: string | null; sourceDirty: boolean;
  search: string; busy: boolean; onEdit: (row: WorkState['tickets'][number]) => void;
  reconcile: (id: string) => void; cancel?: (id:string)=>void;
}) {
  const [group] = useURLValue('workGroup', 'all');
  const [selected, setSelected] = useURLValue('workItem');
  const [tab] = useURLValue('workTab', 'activity');
  const snapshot = cachedModel();
  const items = workItems(data, maintenance, revision, new Map(snapshot ? projectRecords(snapshot).map(record=>[record.id,record.name]) : []));
  const activeGroup: WorkGroup = workGroups.some(([id]) => id === group) ? group as WorkGroup : 'all';
  const visible = items.filter(item => (activeGroup === 'all' || item.group === activeGroup) &&
    `${item.id} ${item.title} ${item.environment ?? ''}`.toLowerCase().includes(search.trim().toLowerCase()));
  const review = new URLSearchParams(window.location.search).get('review');
  const requested = review ? items.find(item => item.proposal?.id === review)?.key ?? `proposal:${review}` : selected;
  const item = requested ? items.find(item => item.key === requested) : visible[0];
  const activeTab = ['activity', 'changes', 'evidence', 'impact'].includes(tab) ? tab : 'activity';
  useEffect(() => {
    // Keep a retained proposal link inspectable even when its incident is no longer listed.
    if (review && !selected && items.some(item => item.proposal?.id === review))
      setSelected(items.find(item => item.proposal?.id === review)!.key);
  }, [review, selected, items, setSelected]);
  const navigateWork = (changes: Record<string, string>) => {
    const url = new URL(window.location.href);
    Object.entries(changes).forEach(([key, value]) => {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    });
    const navigate = () => {
      window.history.replaceState({}, '', url);
      window.dispatchEvent(new PopStateEvent('popstate', {state: {forgeNavigation: true}}));
    };
    if (window.dispatchEvent(new CustomEvent('forge:navigate', {cancelable: true, detail: navigate}))) navigate();
  };
  const incident = item?.incident;
  const events = maintenance?.events.filter(event => event.incident === incident?.id)
    .sort((a, b) => a.at.localeCompare(b.at)) ?? [];
  const row = item?.ticket;
  const runs = data.launches.filter(run => run.ticket === row?.ticket.id).sort((a, b) => b.updated - a.updated);
  const related = row?.ticket.model_refs ?? (incident ? [incident.component] : []);
  const actionText = item?.kind === 'ticket' ? item.detail : item?.group === 'review'
    ? 'Review the exact candidate, changes and verification evidence. Merge and production actions remain in your repository and provider tools.'
    : item?.group === 'working' ? 'The configured runner is working. Inspect activity and evidence; no decision is required yet.'
    : item?.group === 'completed' || item?.group === 'recovery'
      ? 'Observation recovery does not establish that a proposed repair was released. Inspect production recovery evidence separately.'
      : 'Inspect the blocker and native runner state before continuing. Do not relaunch uncertain work blindly.';
  return <section aria-label="Unified work" className="flex min-h-0 min-w-0 flex-1 flex-col gap-4">
    <div aria-label="Work filters" className="flex flex-wrap gap-2">{workGroups.map(([id, label]) => <Button key={id} size="sm" variant={activeGroup === id ? 'secondary' : 'outline'} aria-pressed={activeGroup === id}
      onClick={() => navigateWork({workGroup: id === 'all' ? '' : id, workItem: '', review: '', workTab: ''})}>{label}<span className="text-xs tabular-nums text-muted-foreground">{id === 'all' ? items.length : items.filter(item => item.group === id).length}</span></Button>)}</div>
    <div className="context-frame grid min-h-0 min-w-0 flex-1 grid-cols-1 overflow-hidden rounded-md border lg:grid-cols-[minmax(240px,300px)_minmax(0,1fr)]">
      <section aria-label="Work queue" className="min-h-0 min-w-0 overflow-auto border-b lg:border-r lg:border-b-0">
        <p className="border-b px-4 py-3 text-xs text-muted-foreground">{visible.length} items · priority order</p>
        {!visible.length && <p className="p-4 text-sm text-muted-foreground">{items.length ? 'No work matches these filters.' : 'No work yet. Create a ticket or configure maintenance to detect incidents.'}</p>}
        <ul className="divide-y">{visible.map(entry => <li key={entry.key}><button type="button" aria-pressed={item?.key === entry.key} disabled={busy}
          className={`w-full space-y-2 px-4 py-4 text-left transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring ${item?.key === entry.key ? 'bg-muted/60' : 'bg-background'}`} onClick={() => navigateWork({workItem: entry.key, review: '', workTab: ''})}>
          <span title={entry.title} className="line-clamp-2 break-words text-sm font-medium [overflow-wrap:anywhere]">{entry.title}</span>
          <span className="flex flex-wrap justify-between gap-2 text-xs text-muted-foreground"><span className="break-all">{entry.id}</span><span>{entry.kind === 'ticket' ? 'Requested' : entry.proposal?.imported ? 'Imported proposal' : 'Detected'}</span></span>
          {entry.environment && <span className="block text-xs text-muted-foreground">{entry.environment}</span>}
          <span className="block text-xs">{entry.state}</span>
          <span className="block text-xs text-muted-foreground">Next: {entry.kind === 'ticket' ? entry.detail : entry.group === 'review' ? 'Review candidate and evidence' : entry.group === 'working' ? 'Follow agent activity' : entry.group === 'recovery' || entry.group === 'completed' ? 'Inspect recovery evidence' : 'Inspect blocker and runner state'}</span>
        </button></li>)}</ul>
      </section>
      <section aria-label="Work details" className="min-h-0 min-w-0 overflow-auto p-4 md:p-5">
        {!item ? <div className="space-y-3"><p className="text-sm text-muted-foreground">{requested ? 'This work item is unavailable in the current records. Select another item or refresh.' : 'Select work to inspect its activity, changes and evidence.'}</p>{review && maintenance && <MaintenanceReview id={review} />}</div> : <>
          <div className="mb-4 space-y-2"><div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{item.id}</span>{item.environment && <><span>·</span><span>{item.environment}</span></>}<Badge variant="outline" className="font-normal">{item.kind === 'ticket' ? row?.ticket.type : item.proposal?.imported ? 'Imported proposal' : 'Incident'}</Badge></div><h2 className="break-words text-lg font-medium [overflow-wrap:anywhere]">{item.title}</h2><p className="break-words text-sm text-muted-foreground">{row?.ticket.description || item.detail}</p></div>
          <div className="mb-4 grid gap-3 border-y py-3 text-xs sm:grid-cols-2">
            <div><p className="text-muted-foreground">Agent execution</p><p className="mt-1">{row ? runs[0] ? `${runs[0].agent} · ${runs[0].state.replaceAll('_', ' ')}` : 'Not started' : incident ? `${incident.dispatch ?? 'Unknown'} · Runner: ${maintenance?.runner.state ?? 'unknown'}` : 'Retained proposal · no live session'}</p></div>
            <div><p className="text-muted-foreground">{row ? 'Declared workflow' : 'Production recovery'}</p><p className="mt-1">{row ? row.ticket.status.replaceAll('_', ' ') : incident?.review?.production_recovery ?? 'Unverified'}</p></div>
          </div>
          <Tabs value={activeTab} onValueChange={value => navigateWork({workItem: item.key, workTab: value === 'activity' ? '' : value})}>
            <TabsList variant="line" className="mb-4 grid h-9 w-full grid-cols-4 gap-0 sm:flex sm:w-fit sm:justify-start sm:gap-4"><TabsTrigger className="px-1 text-xs sm:px-2 sm:text-sm" value="activity">Activity</TabsTrigger><TabsTrigger className="px-1 text-xs sm:px-2 sm:text-sm" value="changes">Changes</TabsTrigger><TabsTrigger className="px-1 text-xs sm:px-2 sm:text-sm" value="evidence">Evidence</TabsTrigger><TabsTrigger className="px-1 text-xs sm:px-2 sm:text-sm" value="impact">Impact</TabsTrigger></TabsList>
            <TabsContent value="activity" className="space-y-4">
              {row ? <><TicketProgress row={row} data={data} revision={revision} sourceDirty={sourceDirty} detailed/>{runs.length ? <AgentSessions key={row.ticket.id} runs={runs} busy={busy} reconcile={reconcile} cancel={cancel}/> : <p className="text-sm text-muted-foreground">No agent session yet. Open the ticket to review its acceptance criteria and start an installed coding agent.</p>}</> : <>
                {incident?.created_at && <p className="text-xs text-muted-foreground">Detected {new Date(incident.created_at).toLocaleString()}</p>}
                {incident?.latest && <p className="text-xs text-muted-foreground">Last observed {new Date(incident.latest.observed_at).toLocaleString()} · {incident.latest.healthy ? 'healthy at that observation' : 'unhealthy at that observation'}</p>}
                {events.length ? <ol aria-label="Incident timeline" className="divide-y">{events.map(event => <li key={event.id} className="space-y-1 py-3"><p className="text-xs text-muted-foreground">{new Date(event.at).toLocaleString()}</p><h3 className="text-sm font-medium">{event.code.replaceAll('_', ' ')}</h3>{event.detail && <p className="break-words text-sm text-muted-foreground">{event.detail}</p>}<p className="text-xs text-muted-foreground">Observed revision: {event.revision ?? 'Unknown'}</p></li>)}</ol> : <p className="text-sm text-muted-foreground">No diagnostic events retained for this item.</p>}
              </>}
            </TabsContent>
            <TabsContent value="changes" className="space-y-3 text-sm">
              {row ? <><p>Working branch: <span className="break-all">{row.ticket.delivery.working_branch ?? 'Not recorded'}</span></p>{row.ticket.delivery.pull_request && /^https:\/\/github.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(row.ticket.delivery.pull_request) ? <a className="underline" href={row.ticket.delivery.pull_request} target="_blank" rel="noreferrer">Open pull request</a> : <p className="text-muted-foreground">No pull request recorded. Inspect changes in your checkout or native agent session.</p>}</> : <><p>Candidate revision: <span className="break-all">{item.proposal?.candidate ?? incident?.review?.candidate ?? 'Unavailable'}</span></p><p className="text-muted-foreground">Open the retained proposal review below to inspect exact diffs and candidate files.</p></>}
            </TabsContent>
            <TabsContent value="evidence" className="space-y-3">
              {row ? <TicketVerification key={row.ticket.id} ticketId={row.ticket.id} state={data} revisionOverride={revision}/> : incident?.review ? <ReviewEvidence incident={incident}/> : <p className="text-sm text-muted-foreground">{item.proposal ? 'Open the retained proposal review below for native reports and explicit evidence gaps.' : 'No review evidence yet. Agent activity alone does not verify a repair.'}</p>}
            </TabsContent>
            <TabsContent value="impact" className="space-y-3 text-sm">
              <h3 className="font-medium">Model context</h3>{related.length ? <ul className="space-y-2">{related.map(ref => <li key={ref} className="break-all">{ref}</li>)}</ul> : <p className="text-muted-foreground">No model references recorded for this item.</p>}
              {incident?.review?.context && <AgentContextBlockers context={incident.review.context}/>}
              {row && <><h3 className="border-t pt-3 font-medium">Acceptance criteria</h3>{row.ticket.acceptance.length ? <ul className="space-y-2">{row.ticket.acceptance.map(criterion => <li key={criterion.id}>{criterion.id} · {criterion.description}</li>)}</ul> : <p className="text-muted-foreground">Define acceptance criteria before starting work.</p>}</>}
              <p className="text-xs text-muted-foreground">Recorded references describe scope; they do not establish complete impact analysis or passing verification.</p>
            </TabsContent>
          </Tabs>
          <div className="mt-5 space-y-3 border-t pt-4"><h3 className="text-sm font-medium">{item.group === 'review' ? 'Your next decision' : item.group === 'attention' ? 'Needs attention' : 'Next step'}</h3><p className="text-sm text-muted-foreground">{actionText}</p>
            {row ? <Button disabled={busy} variant="outline" onClick={() => onEdit(row)}>Open ticket & agent controls</Button> : <>
              {(item.proposal || incident?.review) && <MaintenanceReview key={item.key} id={item.id} initialTab={activeTab === 'evidence' ? 'tests' : activeTab === 'impact' ? 'architecture' : 'changes'}/>}
              <p className="text-xs text-muted-foreground">Merge, deployment and recovery actions use native repository and provider approvals.</p>
            </>}
          </div>
        </>}
      </section>
    </div>
  </section>;
}
