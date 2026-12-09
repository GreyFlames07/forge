import type { TicketEvidence } from "./ticket-verification";

export interface Ticket {
  version: 1; id: string; title: string; type: string; status: string; priority: string; description: string;
  model_refs: string[]; acceptance: {id: string; description: string}[];
  verification: {unit?: Check; e2e?: Check};
  delivery: {open_pull_request?: boolean; base_branch: string; working_branch?: string | null; pull_request?: string | null};
}
interface Check {command: string; environment?: string; flows?: string[]}
export interface WorkState {
  agents?: {codex?: GitHubState};
  checkout?: CheckoutState;
  evidence?: TicketEvidence[];
  tickets: {ticket: Ticket; revision: number; digest?: string}[];
  launches: {id: string; ticket: string; agent: string; state: string; detail: string; updated: number}[];
  connectors: {id: string; seen: number}[];
}
export interface CheckoutState {
  github?: GitHubState;
  mode: 'local' | 'cloud'; branch: string | null; commit: string | null;
  tracking_branch: string | null; remote_commit: string | null;
  state: string; reason: string; dirty: boolean; last_checked: number | null;
  ahead?: number; behind?: number;
}
export interface GitHubState {
  state: string; reason: string; repository?: string; user_code?: string;
  verification_uri?: string; expires_at?: number;
}
export async function workRequest<T>(value: Record<string, unknown> = {action:'list'}, signal?:AbortSignal): Promise<T> {
  const response = await fetch('/api/forge/work', {
    signal, method:'POST', cache:'no-store', redirect:'error',
    headers:{'Content-Type':'application/json', 'X-Forge-Observe':'1'},
    body:JSON.stringify(value),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Work request failed. Refresh and retry.');
  if ((value.action??'list')==='list' && (!Array.isArray(result.tickets)||!Array.isArray(result.launches)||!Array.isArray(result.connectors))) throw new Error('Project work response is invalid. Refresh and retry.');
  return result as T;
}

// @forge:code
// id: request_project_work
// name: Request Project Work
// description: Send same-origin ticket operations to the local project service.
// component: component:dashboard_workbench
// @forge:end
