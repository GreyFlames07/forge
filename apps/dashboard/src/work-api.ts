import type { TicketEvidence } from "./ticket-verification";
import { githubLocator } from './snapshot-provider';
import { githubToken } from './github-session';

export interface Ticket {
  version: 1; id: string; title: string; type: string; status: string; priority: string; description: string;
  model_refs: string[]; acceptance: {id: string; description: string}[];
  verification: {unit?: Check; e2e?: Check};
  delivery: {base_branch: string; working_branch?: string | null; pull_request?: string | null};
}
interface Check {command: string; environment?: string; flows?: string[]}
export interface WorkState {
  evidence?: TicketEvidence[];
  tickets: {ticket: Ticket; revision: number; digest?: string}[];
  launches: {id: string; ticket: string; agent: string; state: string; detail: string; updated: number}[];
  connectors: {id: string; seen: number}[];
}
export async function workRequest<T>(value: Record<string, unknown> = {action:'list'}, signal?:AbortSignal): Promise<T> {
  const locator = githubLocator();
  if (!locator && import.meta.env.MODE === 'hosted') throw new Error('Connect a GitHub repository first.');
  const token = githubToken();
  if (locator && !token) throw new Error('Sign in to GitHub to manage project work.');
  const response = await fetch(locator ? '/api/work' : '/api/forge/work', {
    signal, method:'POST', cache:'no-store', redirect:'error', headers:{'Content-Type':'application/json',
      ...(locator ? {Authorization:`Bearer ${token}`} : {'X-Forge-Observe':'1'})},
    body:JSON.stringify({...value, ...(locator ? {repository:locator.repository, ref:locator.ref} : {})}),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Work request failed. Refresh and retry.');
  if ((value.action??'list')==='list' && (!Array.isArray(result.tickets)||!Array.isArray(result.launches)||!Array.isArray(result.connectors))) throw new Error('Project work response is invalid. Refresh and retry.');
  return result as T;
}

// @forge:code
// id: request_project_work
// name: Request Project Work
// description: Send same-origin ticket operations to the local service or authenticated cloud repository service.
// component: component:dashboard_workbench
// @forge:end
