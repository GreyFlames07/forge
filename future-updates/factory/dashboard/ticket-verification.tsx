import { useEffect, useState } from 'react';
import { cachedModel } from './model-cache';
import { workRequest, type WorkState } from './work-api';

export interface TicketEvidence {
  id:string;ticket:string;ticket_digest:string;layer:'unit'|'e2e';revision:string;environment:string|null;
  source_clean:boolean;deployed_revision:string|null;working_tree_digest:string|null;substitutes:string[];
  tests:{id:string;status:string;criteria:string[]}[];artifacts:Record<string,string>;
}
export function criterionOutcome(evidence:TicketEvidence[], criterion:string, layer:string, digest:string, revision:string|null|undefined, environment?:string) {
  // Evidence arrives newest first; assess one complete run, never combine convenient cases.
  const latest=evidence.find(e=>e.layer===layer && (!environment || e.environment===environment));
  if(!latest)return 'missing';
  if(latest.ticket_digest!==digest || !revision || latest.revision!==revision)return 'stale';
  if(!latest.source_clean)return 'source unverified';
  const tests=latest.tests.filter(t=>t.criteria.includes(criterion));
  if(!tests.length)return 'missing';
  if(tests.some(t=>['failed','error'].includes(t.status)))return 'failed';
  if(tests.some(t=>t.status!=='passed'))return 'incomplete';
  if(layer==='e2e' && (!latest.environment || latest.deployed_revision!==latest.revision))return 'source unverified';
  return latest.substitutes.length?'passed with substitutes':'passed';
}
// @forge:code
// id: show_ticket_verification
// name: Show Ticket Verification
// description: Separate unit and deployed E2E evidence by acceptance criterion, ticket version and tested revision.
// component: component:dashboard_workbench
// @forge:end
export function TicketVerification({ticketId, state, revisionOverride}: {ticketId?:string; state?:WorkState; revisionOverride?:string|null}) {
  const [loaded,setData]=useState<WorkState|null>(null);
  const data=state??loaded;
  const [error,setError]=useState('');
  const [expanded,setExpanded]=useState(!!ticketId);
  useEffect(()=>{if(!expanded || state)return;let active=true;void workRequest<WorkState>().then(v=>{if(active)setData(v);}).catch(e=>{if(active)setError((e as Error).message);});return()=>{active=false;};},[ticketId,expanded,state]);
  const source=cachedModel()?.source;
  const revision=revisionOverride === undefined ? (source?.tree_state === "dirty" ? null : source?.revision) : revisionOverride;
  return <details className="shrink-0 rounded-sm border p-3 text-sm" open={expanded} onToggle={event=>setExpanded(event.currentTarget.open)}><summary className="cursor-pointer font-medium">Ticket acceptance evidence</summary>
    <p className="my-2 text-xs text-muted-foreground">Imported native reports, tied to a ticket version and commit. Producer metadata is not an independent deployment attestation. Compare the candidate branch to assess its results; working-tree changes require fresh checks.</p>
    {error?<p role="status">{error}</p>:!data?<p>Loading ticket evidence…</p>:<div className="space-y-3">{data.tickets.filter(row=>!ticketId||row.ticket.id===ticketId).map(row=><section key={row.ticket.id}><h3 className="font-medium">{row.ticket.id} · {row.ticket.title}</h3><div className="overflow-auto"><table className="w-full text-left"><thead><tr><th className="p-2">Criterion</th><th>Unit</th><th>Deployed E2E</th></tr></thead><tbody>{row.ticket.acceptance.map(c=><tr className="border-t" key={c.id}><td className="p-2">{c.id}: {c.description}</td>{['unit','e2e'].map(layer=><td className="p-2" key={layer}>{criterionOutcome((data.evidence??[]).filter(e=>e.ticket===row.ticket.id),c.id,layer,row.digest??'',revision,layer==='e2e'?row.ticket.verification.e2e?.environment:undefined)}</td>)}</tr>)}</tbody></table></div>{(data.evidence??[]).filter(e=>e.ticket===row.ticket.id).map(e=><details key={e.id} className="mt-2"><summary>{e.layer} · {e.revision.slice(0,8)} · {e.environment??'local'} · {e.tests.length} cases</summary><p>Deployed revision: {e.deployed_revision??'not supplied'}</p><p>Substitutes: {e.substitutes.join(', ')||'none declared'}</p><p>Working-tree fingerprint: {e.working_tree_digest??'unknown'}</p><ul>{Object.entries(e.artifacts).map(([name,hash])=><li className="break-all text-xs" key={name}>{name} · SHA256 {hash}</li>)}</ul></details>)}</section>)}{!data.tickets.length&&<p>No ticket acceptance criteria yet.</p>}</div>}
  </details>;
}
