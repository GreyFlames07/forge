import type { MaintenanceState } from './maintenance-state';
import { ticketProgress } from './ticket-progress';
import type { WorkState } from './work-api';

export const workGroups = [
  ['all', 'All work'], ['attention', 'Needs attention'], ['working', 'Working'],
  ['review', 'Ready for review'], ['recovery', 'Watching recovery'],
  ['backlog', 'Backlog'], ['completed', 'Completed'],
] as const;
export type WorkGroup = typeof workGroups[number][0];
export interface WorkItem {
  key: string; id: string; title: string; kind: 'ticket' | 'incident' | 'proposal';
  group: Exclude<WorkGroup, 'all'>; state: string; detail: string; environment?: string;
  updated: number; priority: number;
  ticket?: WorkState['tickets'][number];
  incident?: MaintenanceState['incidents'][number];
  proposal?: NonNullable<MaintenanceState['reviews']>[number];
}
const label = (state: string) => state.replaceAll('_', ' ');

// @forge:code
// id: assemble_work_queue
// name: Assemble Work Queue
// description: Combine authored tickets, detected incidents and retained proposals without duplicate
//   incident/review cards; use documented component names, keeping uncertain agents and
//   unverified completion visible for attention.
// component: component:dashboard_workbench
// symbol: workItems
// @forge:end
export function workItems(work: WorkState, maintenance: MaintenanceState | null, revision: string | null, recordNames: ReadonlyMap<string,string> = new Map()): WorkItem[] {
  const items: WorkItem[] = work.tickets.map(row => {
    const t = row.ticket;
    const run = work.launches.filter(run => run.ticket === t.id).sort((a, b) => b.updated - a.updated)[0];
    const progress = ticketProgress(row, work, revision);
    let group: WorkItem['group'] = 'backlog';
    if (run && ['running', 'queued'].includes(run.state)) group = 'working';
    else if (t.status === 'blocked' || (run && ['failed', 'unknown'].includes(run.state)) || (t.status === 'done' && !progress.verified)) group = 'attention';
    else if (t.status === 'done' || t.status === 'cancelled') group = 'completed';
    else if (t.status === 'in_review' || run?.state === 'completed') group = 'review';
    else if (t.status === 'in_progress') group = 'attention';
    return {key: `ticket:${t.id}`, id: t.id, title: t.title, kind: 'ticket', group,
      state: run && ['failed', 'unknown', 'queued', 'running'].includes(run.state) ? `Agent ${label(run.state)}` : t.status === 'done' && !progress.verified ? 'Done · verification incomplete' : label(t.status),
      detail: progress.next, updated: run?.updated ?? 0,
      priority: ['urgent', 'high', 'normal', 'low'].indexOf(t.priority), ticket: row};
  });
  for (const incident of maintenance?.incidents ?? []) {
    const proposal = maintenance?.reviews?.find(review => review.id === incident.id && !review.imported);
    let group: WorkItem['group'] = 'attention';
    if (incident.state === 'awaiting_review') group = 'review';
    else if (incident.state === 'observed_recovered') group = 'completed';
    else if (incident.dispatch === 'running' && maintenance?.runner.state === 'running') group = 'working';
    // Observed symptom recovery is separate from a verified production repair.
    if (incident.observed_recovered_at && group === 'attention' && incident.state !== 'blocked') group = 'recovery';
    items.push({key: `incident:${incident.id}`, id: incident.id, title: proposal?.label ?? incident.review?.finding ?? `${recordNames.get(incident.component) ?? incident.component} · ${label(incident.state)}`,
      kind: 'incident', group, state: label(incident.state), detail: incident.detail ?? incident.review?.finding ?? 'Inspect observations and verification before taking action.',
      environment: incident.environment, updated: Date.parse(incident.updated_at ?? incident.created_at ?? '') / 1000 || 0,
      priority: 0, incident, proposal});
  }
  for (const proposal of maintenance?.reviews ?? []) {
    if (!proposal.imported && items.some(item => item.incident?.id === proposal.id)) continue;
    items.push({key: `proposal:${proposal.id}`, id: proposal.id, title: proposal.label,
      kind: 'proposal', group: proposal.state === 'awaiting_review' ? 'review' : 'attention',
      state: label(proposal.state), detail: proposal.imported ? 'Imported proposal · separate from live incidents.' : 'Retained proposal · inspect its evidence.',
      updated: 0, priority: 1, proposal});
  }
  const order: WorkItem['group'][] = ['attention', 'review', 'working', 'recovery', 'backlog', 'completed'];
  return items.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.priority - b.priority || b.updated - a.updated || a.key.localeCompare(b.key));
}
