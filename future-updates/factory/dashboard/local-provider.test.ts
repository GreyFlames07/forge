import { afterEach, expect, it, vi } from 'vitest';
import { loadSnapshot } from './snapshot-provider';
import { workRequest } from './work-api';

// @forge:test_case
// id: local_dashboard_provider
// name: Local dashboard provider
// description: Verify old cloud URLs still load only the local model and local work API.
// component: component:dashboard_workbench
// verifies: []
// @forge:end
afterEach(() => { vi.unstubAllGlobals(); window.history.replaceState({}, '', '/'); });

it('uses the local model and work service even when an old cloud link is opened', async () => {
  window.history.replaceState({}, '', '/?provider=github&repository=example/repo&ref=main');
  const fetcher = vi.fn().mockResolvedValueOnce({ok:true, json:async()=>({
    schema_version:'1.1.0', model:{system:{id:'local',name:'Local',purpose:'Example'}},
    findings:[], links:[], locations:{}, source:{}, freshness:{}, sources:{}, source_errors:{},
  })}).mockResolvedValueOnce({ok:true, json:async()=>({tickets:[],launches:[],connectors:[]})});
  vi.stubGlobal('fetch', fetcher);
  const snapshot = await loadSnapshot();
  expect((snapshot.model.system as {id: string}).id).toBe('local');
  expect(fetcher.mock.calls[0][0]).toBe('/forge-model.json');
  await workRequest();
  expect(fetcher.mock.calls[1][0]).toBe('/api/forge/work');
  expect(fetcher.mock.calls[1][1].headers).toEqual({'Content-Type':'application/json','X-Forge-Observe':'1'});
});
