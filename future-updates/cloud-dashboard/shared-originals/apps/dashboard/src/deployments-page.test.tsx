import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { DeploymentsPage } from './deployments-page';
import { rememberModel } from './model-cache';
import { deploymentModel } from './deployment-model';
import { loadSnapshot } from './snapshot-provider';
import type { Snapshot } from './data';
vi.mock('./deployment-graph',()=>({DeploymentGraph:()=>null,deploymentGraph:(snapshot:Snapshot)=>({targets:deploymentModel(snapshot).targets})}));
vi.mock('./snapshot-provider',()=>({loadSnapshot:vi.fn()}));
function fixture():Snapshot {
 const check={id:'readiness',kind:'http',path:'/readyz',stale_after_seconds:2};
 return {schema_version:'1.1.0',model:{container:[{id:'api',name:'API',deployment:[{environment:'local',endpoint:'https://example.test',monitoring:{checks:[check]}}]}]},findings:[],links:[],locations:{},sources:{},source_errors:{},freshness:{},source:{},deployment_evidence:{unavailable:false,rejected:0,records:[{id:'r',environment:'local',target:'model',containers:['container:api'],action:'observe',state:'observed',started_at:new Date().toISOString(),checks:[{id:'readiness',url:'https://example.test/readyz',health:'healthy',checked_at:new Date().toISOString(),configuration:check,fingerprint:'a'.repeat(64),duration_ms:30}]}]}};
}
afterEach(()=>{vi.unstubAllGlobals();vi.useRealTimers();window.history.replaceState({},'', '/');});
it('updates individual results to stale without refreshing the snapshot',async()=>{
 vi.useFakeTimers();
 window.history.replaceState({},'', '/?deployment=container%3Aapi%2Fdeployment%3A0');
 rememberModel(fixture());vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:true,json:async()=>({available:true})}));
 render(<DeploymentsPage/>);
 await act(async()=>{});
 expect(screen.getByText('Healthy')).toBeVisible();
 await act(async()=>{vi.advanceTimersByTime(3000);});
 expect(screen.getByText('Healthy · Stale')).toBeVisible();
 expect(screen.getByText(/Last checked 3s ago/)).toBeVisible();
});
it('runs local checks then reloads evidence',async()=>{
 rememberModel(fixture());
 const fetcher=vi.fn(async (url:string, options?:RequestInit)=>({ok:true,json:async()=>options?.method === 'POST' ? {completed:true,healthy:false} : url.endsWith('monitoring') ? {settings:{interval_seconds:60,environments:[]},completed_at:0,running:false,error:''} : {available:true}}));
 vi.stubGlobal('fetch',fetcher);vi.mocked(loadSnapshot).mockResolvedValue(fixture());
 render(<DeploymentsPage/>);
 fireEvent.click(await screen.findByRole('button',{name:'Check now'}));
 await waitFor(()=>expect(loadSnapshot).toHaveBeenCalled());
 expect(fetcher.mock.calls.find(call=>call[1]?.method === 'POST')?.[1]).toMatchObject({method:'POST',body:'{"environment":"local"}'});
 expect(screen.getByText(/Checks completed with failures/)).toBeVisible();
});
it('does not register local controls for a GitHub-backed dashboard',()=>{
 window.history.replaceState({},'', '/?provider=github');rememberModel(fixture());const fetcher=vi.fn();vi.stubGlobal('fetch',fetcher);
 render(<DeploymentsPage/>);
 expect(screen.queryByRole('button',{name:'Check now'})).not.toBeInTheDocument();
 expect(screen.getByText(/Cloud branch view/)).toBeVisible();
 expect(fetcher).not.toHaveBeenCalled();
});
// @forge:test_case
// id: deployment_health_controls
// name: Deployment health controls
// description: Verify automatic expiry, explicit local observation and refresh, and absence of execution controls for GitHub snapshots.
// component: component:dashboard_deployments_view
// verifies: []
// @forge:end
