import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type Status = {environments:string[];running:boolean;active?:{run_id:string;stage:string|null;elapsed_seconds:number}|null;result:{run_id?:string;state:string;error?:string;counts?:Record<string,number>;completed_at?:string;duration_seconds?:number}|null};

// @forge:code
// id: control_local_test_execution
// name: Control local test execution
// description: Invoke configured test environments through the local CLI bridge and refresh evidence on completion.
// component: component:dashboard_testing_view
// @forge:end
export function TestControls({onComplete}:{onComplete:()=>void}) {
  const [status,setStatus] = useState<Status|null>(null);
  const [environment,setEnvironment] = useState('');
  const [error,setError] = useState('');
  const [disconnected,setDisconnected] = useState(false);
  const [submitting,setSubmitting] = useState(false);
  const lastResult = useRef('');
  const callback = useRef(onComplete); callback.current = onComplete;
  useEffect(()=>{
    let stopped = false;
    const poll = async () => {
      try {
        const response = await fetch('/api/forge/test', {cache:'no-store',signal:AbortSignal.timeout(10000)});
        if (!response.ok) throw new Error('Status unavailable');
        const next = await response.json() as Status;
        if (stopped || !Array.isArray(next.environments)) return;
        setStatus(next);setDisconnected(false);
        const id = next.result?.run_id ?? '';
        if (id && lastResult.current !== id) {lastResult.current=id; callback.current();}
      } catch { if (!stopped) setDisconnected(true); }
    };
    void poll(); const timer = setInterval(()=>void poll(),3000);
    return ()=>{stopped=true;clearInterval(timer);};
  },[]);
  if (!status?.environments.length) return null;
  const selected = status.environments.includes(environment) ? environment : status.environments[0];
  const run = async () => {
    setSubmitting(true);setError('');
    try {
      const response = await fetch('/api/forge/test',{method:'POST',headers:{'Content-Type':'application/json','X-Forge-Observe':'1'},body:JSON.stringify({environment:selected})});
      const next = await response.json();
      if (!response.ok) throw new Error(next.error ?? 'Could not start tests.');
      setStatus(next);
    } catch (problem) {setError(problem instanceof Error ? problem.message : 'Could not start tests.');}
    finally {setSubmitting(false);}
  };
  return <div className="flex items-center gap-2">
    {status.environments.length>1 && <Select value={selected} onValueChange={setEnvironment}><SelectTrigger aria-label="Test environment" className="w-28"><SelectValue/></SelectTrigger><SelectContent>{status.environments.map(value=><SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent></Select>}
    <Button variant="outline" disabled={submitting || status.running} onClick={()=>void run()}>{submitting || status.running?'Running tests…':`Run tests · ${selected}`}</Button>
    {status.running && <span role="status" className="text-xs text-muted-foreground">{disconnected ? 'Connection lost · retrying status…' : status.active ? `${status.active.stage ?? 'Starting'} · ${Math.floor(status.active.elapsed_seconds/60)}m ${status.active.elapsed_seconds%60}s elapsed` : 'Starting test runner…'}</span>}
    {(error || status.result?.error) && <span role="alert" className="max-w-48 text-xs text-destructive">{error || status.result?.error}</span>}
    {!status.running && status.result && <details className="relative text-xs"><summary className="cursor-pointer">Last run: {status.result.state}</summary><div className="absolute right-0 top-full z-50 min-w-64 rounded border bg-background p-3 shadow-md"><p>{status.result.counts && `${status.result.counts.passed} passed · ${status.result.counts.failed + status.result.counts.error} failed · ${status.result.counts.skipped} skipped`}</p><p>{status.result.completed_at && new Date(status.result.completed_at).toLocaleString()} · {Math.round((status.result.duration_seconds ?? 0)/60)} min</p></div></details>}
  </div>;
}
