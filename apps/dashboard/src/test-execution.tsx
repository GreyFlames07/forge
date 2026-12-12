import { useState } from 'react';
import type { Snapshot } from './data';
import { executionCounts } from './test-health';

// @forge:code
// id: render_test_execution
// name: Render Test Execution
// description: Inspect latest mapped native results, failure diagnostics and saved artifacts separately from source freshness.
// component: component:dashboard_testing_view
// @forge:end
export function TestExecution({snapshot, testCase}: {snapshot:Snapshot;testCase:string}) {
  const [failuresOnly, setFailuresOnly] = useState(false);
  const evidence = snapshot.test_evidence;
  const counts = executionCounts(snapshot, [testCase]);
  const latest = counts.records[0];
  const cases = counts.records.filter(record => !failuresOnly || ['failed','error'].includes(record.status))
    .sort((a,b)=>Number(['failed','error'].includes(b.status))-Number(['failed','error'].includes(a.status)));
  return <section className="space-y-3 border-t pt-3" aria-label="Latest test execution"><h3>Latest test execution</h3>
    {evidence?.unavailable || evidence?.rejected ? <p className="text-xs text-destructive">Some execution evidence could not be read.</p> : null}
    {!latest ? <p className="text-xs text-muted-foreground">No execution result linked to this test case.</p> : <>
      <p className="text-xs">{counts.passed} passed · {counts.failed} failed · {counts.skipped} skipped</p>
      <p className="text-xs text-muted-foreground">{latest.environment ?? 'No environment'} · {counts.stale ? 'Different source revision or working tree' : 'Current source'}</p>
      <p className="text-xs text-muted-foreground">{latest.completed_at ? new Date(latest.completed_at).toLocaleString() : 'Time unavailable'} · {latest.revision?.slice(0,10) ?? 'Uncommitted source'}</p>
      {counts.failed > 0 && <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={failuresOnly} onChange={event=>setFailuresOnly(event.target.checked)}/>Failures only</label>}
      <ul className="space-y-2">{cases.map(result=><li key={result.native_id} className="min-w-0 rounded border p-2 text-xs"><details open={['failed','error'].includes(result.status)}><summary className="cursor-pointer break-words"><span className={['failed','error'].includes(result.status) ? 'text-destructive' : ''}>{result.status}</span>{result.duration_ms !== null && ` · ${Math.round(result.duration_ms)} ms`}<span className="block break-words text-muted-foreground">{result.native_id.split('#test_case:')[0].split('::').slice(1).join(' · ') || result.native_id}</span></summary>
      <p className="my-2 break-all text-muted-foreground">{result.native_id.split('::')[0]}</p>
      {result.message && <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words text-xs">{result.message.replace(/\u001b\[[0-9;]*m/g,'')}</pre>}
      {!result.message && ['failed','error'].includes(result.status) && <p>Failure diagnostics were not recorded. Inspect the saved reports.</p>}
      {!!result.artifacts?.length && <details className="mt-2"><summary className="cursor-pointer">Screenshots, traces and logs</summary><ul className="mt-2 space-y-1">{result.artifacts.filter(artifact=>artifact.url.startsWith('/api/forge/test-artifact?')).map(artifact=><li key={artifact.url}><a className="break-all underline" href={artifact.url} download>{artifact.name}</a></li>)}</ul></details>}
      </details></li>)}</ul>
    </>}
  </section>;
}

export function ExecutionSummary({snapshot, ids, inspect, label='Latest linked results'}: {snapshot:Snapshot;ids?:string[];inspect:(id:string)=>void;label?:string}) {
  const counts = executionCounts(snapshot, ids);
  const failed = [...new Map(counts.records.filter(record=>['failed','error'].includes(record.status)).map(record=>[record.test_case,record])).values()];
  if (!counts.records.length) return <p className="text-xs text-muted-foreground">No execution results</p>;
  return <details className="shrink-0 rounded border px-3 py-2 text-xs"><summary className="cursor-pointer">{label} · {counts.passed} passed · {counts.failed} failed · {counts.skipped} skipped{counts.groups > 0 && ` · ${counts.groups} failing groups`}{counts.stale && ' · Source changed'}</summary>
    <p className="my-2 text-muted-foreground">Latest result per test group. Saved results remain visible while tests run. {new Date(counts.records[0].completed_at).toLocaleString()}</p>
    {failed.map(record=><button key={record.test_case} className="mr-3 block py-1 text-left text-destructive underline" onClick={()=>inspect(record.test_case)}>{record.test_case.replace('test_case:','')} · inspect failures</button>)}
  </details>;
}
