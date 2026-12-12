import type { CheckoutState } from './work-api';
import { Button } from '@/components/ui/button';

const labels: Record<string,string> = {
  local: 'Local checkout', synced: 'Up to date', update_pending: 'Update pending',
  ahead: 'Worker ahead', diverged: 'History diverged', error: 'Sync failed',
  not_configured: 'Sync not configured', stale: 'Sync check overdue',
  auth_required: 'GitHub sign-in required',
};

// @forge:code
// id: show_worker_checkout_status
// name: Show Worker Checkout Status
// description: Identify the actual served checkout in the shared header's connection popover,
//   showing its last fetched remote state and explaining
//   pending updates without conflating agent task branches with the worker's model checkout.
// component: component:dashboard_workbench
// @forge:end
export function CheckoutStatus({value,busy,check,reconnect,githubBusy=false}: {value:CheckoutState;busy:boolean;check:()=>void;reconnect?:()=>void;githubBusy?:boolean}) {
  const github=value.github;
  const pending=github && ['starting','pending'].includes(github.state);
  const code=github?.state==='pending' && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(github.user_code??'') ? github.user_code : null;
  return <section aria-label="Checkout status" className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-sm border px-3 py-2 text-xs">
    <div className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="font-medium">{value.mode==='cloud'?'Worker checkout':'Local checkout'}</span>
        <span className="min-w-0 break-all">Branch <strong className="font-medium">{value.branch==='HEAD'?'Detached HEAD':value.branch??'Unavailable'}</strong></span>
        <span>Commit <code title={value.commit??undefined}>{value.commit?.slice(0,8)??'Unavailable'}</code></span>
        {value.dirty && <span className="text-muted-foreground">Uncommitted changes</span>}
        {value.mode==='cloud' && <span role="status">{labels[value.state]??'Sync unavailable'}</span>}
      </div>
      {value.mode==='cloud' && <p className="break-words text-muted-foreground">
        {value.tracking_branch && <>Tracking origin/{value.tracking_branch}. </>}{value.reason}
        {value.last_checked && <> Last checked {new Date(value.last_checked*1000).toLocaleTimeString()}.</>}
      </p>}
    </div>
    {value.mode==='cloud' && <div className="flex flex-wrap gap-2">
      {github && github.state!=='unsupported' && reconnect && <Button variant="outline" size="sm" disabled={githubBusy||pending} onClick={reconnect}>{githubBusy||pending?'GitHub sign-in pending':'Reconnect GitHub'}</Button>}
      <Button variant="outline" size="sm" disabled={busy} onClick={check}>{busy?'Checking updates…':'Check for updates'}</Button>
    </div>}
    {value.mode==='cloud' && github && github.state!=='unsupported' && <div className="w-full border-t pt-2" aria-label="GitHub sign-in" role="region">
      {github.state==='authenticated' ? <p className="text-muted-foreground">GitHub access verified{github.repository ? ` · ${github.repository}`:''}</p> : <>
        <p role="status">{github.reason}</p>
        {code && <div className="mt-2 flex flex-wrap items-center gap-3">
          <span>Device code <code aria-label="GitHub device code" className="select-all rounded border px-2 py-1 font-medium">{code}</code></span>
          <a className="underline underline-offset-4" href="https://github.com/login/device" target="_blank" rel="noopener noreferrer">Open GitHub</a>
          <span className="text-muted-foreground">Review GitHub’s requested permissions, then return here.</span>
          {github.expires_at && <span className="text-muted-foreground">Expires at {new Date(github.expires_at*1000).toLocaleTimeString()}.</span>}
        </div>}
      </>}
    </div>}
  </section>;
}
