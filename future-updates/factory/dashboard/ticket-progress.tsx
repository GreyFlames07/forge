import type { WorkState } from './work-api';
import { cachedModel } from './model-cache';
import { criterionOutcome } from './ticket-verification';

type Row = WorkState['tickets'][number];
export const ticketStages = [
  ['draft', 'Backlog'], ['ready', 'Ready'], ['in_progress', 'In progress'],
  ['in_review', 'In review'], ['done', 'Done'], ['blocked', 'Blocked'], ['cancelled', 'Cancelled'],
] as const;

// @forge:code
// id: assess_ticket_progress
// name: Assess Ticket Progress
// description: Display declared workflow, agent exit and current acceptance evidence separately, with explicit review steps for incomplete work.
// component: component:dashboard_workbench
// @forge:end
export function ticketProgress(row: Row, data: WorkState, revision: string | null | undefined) {
  const ticket = row.ticket;
  const evidence = (data.evidence ?? []).filter(item => item.ticket === ticket.id);
  const outcomes = ticket.acceptance.flatMap(criterion => ['unit', 'e2e'].map(layer =>
    criterionOutcome(evidence, criterion.id, layer, row.digest ?? '', revision,
      layer === 'e2e' ? ticket.verification.e2e?.environment : undefined)));
  const passed = outcomes.filter(outcome => outcome === 'passed').length;
  const verified = outcomes.length > 0 && passed === outcomes.length;
  const run = data.launches.filter(item => item.ticket === ticket.id)
    .sort((a, b) => b.updated - a.updated)[0];
  const agent = !run ? 'Not started' : run.state === 'completed' ? 'Finished — review needed' : run.state.replaceAll('_', ' ');
  const evidenceLabel = verified ? 'Checks passed' : outcomes.includes('failed') ? 'Checks failed'
    : outcomes.includes('stale') ? 'Evidence out of date' : 'Verification incomplete';
  const next = verified ? 'Review the implementation and delivery before declaring the ticket done.'
    : !ticket.acceptance.length ? 'Define acceptance criteria before starting work.'
    : 'Review the implementation, run unit and deployed E2E checks, then attach results for each criterion.';
  return { agent, passed, total: outcomes.length, verified, evidenceLabel, next };
}

export function currentTicketRevision() {
  const source = cachedModel()?.source;
  return source?.tree_state === 'dirty' ? null : source?.revision;
}

export function TicketProgress({ row, data, detailed = false, revision, sourceDirty }: { row: Row; data: WorkState; detailed?: boolean; revision?: string | null; sourceDirty?: boolean }) {
  const progress = ticketProgress(row, data, revision === undefined ? currentTicketRevision() : revision);
  if (!detailed) return <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
    <span className="rounded-full border bg-muted/50 px-2 py-1 text-muted-foreground">Agent: {progress.agent}</span>
    <span className="rounded-full border bg-muted/50 px-2 py-1 text-muted-foreground">{progress.evidenceLabel} · {progress.passed}/{progress.total}</span>
  </div>;
  return <div className="space-y-2 rounded-sm border bg-muted/30 p-4 text-sm">
    <p>Agent: {progress.agent}</p>
    <p className={progress.verified ? 'font-medium text-foreground' : ''}>{progress.evidenceLabel} · {progress.passed}/{progress.total} acceptance checks</p>
    {detailed && <>
      <p>Workflow: <strong>{ticketStages.find(([status]) => status === row.ticket.status)?.[1]}</strong> (declared)</p>
      {row.ticket.status === 'done' && !progress.verified && <p role="status">Marked done, but current acceptance evidence does not verify completion.</p>}
      <p>{progress.next}</p>
      {(sourceDirty ?? (cachedModel()?.source?.tree_state === 'dirty')) && <p>Current checkout has uncommitted changes; commit-bound evidence cannot verify this working tree.</p>}
      <p className="text-xs text-muted-foreground">Unit and deployed E2E evidence must match the saved ticket and current clean revision. Agent exit and workflow status do not prove completion.</p>
    </>}
  </div>;
}
