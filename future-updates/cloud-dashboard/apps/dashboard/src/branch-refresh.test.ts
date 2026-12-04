import { afterEach, expect, it, vi } from 'vitest';
import { refreshBranchModel } from './branch-refresh';
import { rememberModel, cachedModel } from './model-cache';
import { setGithubToken } from './github-session';
import type { Snapshot } from './data';
const model=(sha:string)=>({schema_version:'1.1.0',model:{system:{id:'example',name:'Example'}},findings:[],links:[],locations:{},freshness:{},sources:{},source:{revision:sha,repository:'example/notes',branch:'main'}} as unknown as Snapshot);
afterEach(()=>{vi.unstubAllGlobals();rememberModel(null);setGithubToken('');window.history.replaceState({},'','/');});
// @forge:test_case
// id: branch_refresh_integrity
// name: Branch Refresh Integrity
// description: Check that unchanged heads avoid model downloads and failed updates retain the previously loaded revision.
// verifies:
// - criterion: criterion:incremental_model_integrity
//   description: Avoid unnecessary model retrieval and preserve the previous model after refresh failure.
// @forge:end
it('checks the head without downloading an unchanged model',async()=>{
  window.history.replaceState({},'','/?provider=github&repository=example/notes&ref=main');
  rememberModel(model('a'.repeat(40)));
  const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({revision:'a'.repeat(40)})});
  vi.stubGlobal('fetch',fetcher);
  expect(await refreshBranchModel(new AbortController().signal)).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toContain('/api/model-head?');
});
it('retains the last model when a changed revision fails compilation',async()=>{
  window.history.replaceState({},'','/?provider=github&repository=example/notes&ref=main');
  const previous=model('a'.repeat(40));rememberModel(previous);
  vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({revision:'b'.repeat(40)})}).mockResolvedValueOnce({ok:false,status:502}));
  await expect(refreshBranchModel(new AbortController().signal)).rejects.toThrow();
  expect(cachedModel()).toBe(previous);
});
