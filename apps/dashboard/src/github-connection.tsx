import { useCallback, useEffect, useRef, useState } from 'react';
import { Popover } from 'radix-ui';
import { Github } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { CheckoutStatus } from './checkout-status';
import { workRequest, type CheckoutState, type GitHubState, type WorkState } from './work-api';

// @forge:code
// id: shared_github_connection
// name: Shared GitHub connection
// description: Keep checkout identity, native GitHub consent and explicit synchronization
//   available from a persistent header popover across dashboard navigation. Poll pending
//   consent without replaying login, retain failures and reject outdated status replies.
// component: component:dashboard_workbench
// symbol: GitHubConnection
// @forge:end
export function GitHubConnection() {
  const [checkout, setCheckout] = useState<CheckoutState | null>(null);
  const [error, setError] = useState('');
  const [operation, setOperation] = useState<'sync' | 'github_login' | null>(null);
  const mounted = useRef(false);
  const sequence = useRef(0);
  const busy = useRef(false);
  const pending = ['starting', 'pending'].includes(checkout?.github?.state ?? '');
  const load = useCallback(async (signal?: AbortSignal) => {
    const request = ++sequence.current;
    try {
      const next = await workRequest<WorkState>({action:'list'}, signal);
      if (!next.checkout) throw new Error('Checkout status is unavailable. Retry the connection status.');
      if (mounted.current && !signal?.aborted && request === sequence.current) {
        setCheckout(next.checkout); setError('');
      }
    } catch (problem) {
      if (mounted.current && !signal?.aborted && request === sequence.current)
        setError(problem instanceof Error ? problem.message : 'Connection status unavailable.');
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void load(controller.signal);
    return () => {mounted.current = false; sequence.current++; controller.abort();};
  }, [load]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setInterval(() => {
      if (!busy.current) void load(controller.signal);
    }, pending ? 2000 : 10000);
    return () => {window.clearInterval(timer); controller.abort();};
  }, [pending, load]);
  const perform = async (action:'sync' | 'github_login') => {
    if (busy.current) return;
    busy.current = true; sequence.current++;
    setOperation(action); setError('');
    try {
      const result = await workRequest<{github?:GitHubState}>({action});
      if (!mounted.current) return;
      if (result.github) setCheckout(current => current ? {...current, github:result.github} : current);
      if (action === 'sync') window.dispatchEvent(new Event('forge:checkout-updated'));
      await load();
    } catch (problem) {
      if (mounted.current) setError(problem instanceof Error ? problem.message : 'Connection request failed.');
    } finally {
      busy.current = false;
      if (mounted.current) setOperation(null);
    }
  };
  const status = error ? 'Connection status unavailable' : checkout?.mode === 'local' ? 'Local checkout' : checkout?.github?.state === 'authenticated' ? 'GitHub access verified' : checkout?.github?.reason ?? checkout?.reason ?? 'Loading checkout';
  return <Popover.Root>
    <Popover.Trigger asChild><Button variant="outline" size="sm" className="shrink-0" aria-label="GitHub connection" aria-description={status} title={status}>
      <Github className="size-4"/><span className="hidden lg:inline">GitHub</span>
      <span aria-hidden="true" className={`size-1.5 rounded-full ${checkout?.github?.state === 'authenticated' && !error ? 'bg-emerald-600' : 'bg-muted-foreground'}`}/>
    </Button></Popover.Trigger>
    <Popover.Portal><Popover.Content align="end" sideOffset={8} aria-label="GitHub connection details" className="z-50 w-[min(32rem,calc(100vw-2rem))] space-y-3 rounded-md border bg-popover p-4 text-popover-foreground shadow-sm [&>section]:border-0 [&>section]:p-0">
      <h2 className="text-sm font-medium">GitHub &amp; checkout</h2>
      {checkout && <CheckoutStatus value={checkout} busy={operation !== null} check={()=>void perform('sync')} reconnect={()=>void perform('github_login')} githubBusy={operation !== null}/>}
      {error ? <div className="space-y-2"><p role="alert" className="text-sm text-destructive">{error}</p>{checkout && <p className="text-xs text-muted-foreground">Showing the last known checkout.</p>}<Button variant="outline" size="sm" onClick={()=>void load()}>Retry connection status</Button></div> : !checkout && <p role="status" className="text-sm text-muted-foreground">Loading checkout…</p>}
    </Popover.Content></Popover.Portal>
  </Popover.Root>;
}
