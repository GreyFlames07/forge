import { useEffect, useState } from 'react';
import { cachedModel, rememberModel } from './model-cache';
import { githubLocator, loadSnapshot } from './snapshot-provider';
import { githubToken, sessionRevision } from './github-session';

// @forge:code
// id: refresh_branch_head
// name: Refresh Branch Head
// description: Check visible cloud branch heads and replace the in-memory model only after a changed commit compiles successfully.
// component: component:github_snapshot_reader
// @forge:end
export async function refreshBranchModel(signal: AbortSignal): Promise<boolean> {
  const locator=githubLocator(), previous=cachedModel(), session=sessionRevision();
  if(!locator || !previous)return false;
  const token=githubToken();
  const response=await fetch('/api/model-head?'+new URLSearchParams({repository:locator.repository,ref:locator.ref}),{signal,cache:'no-store',redirect:'error',headers:token?{Authorization:`Bearer ${token}`}:{}});
  if(!response.ok)throw new Error('Branch refresh unavailable. Showing the last loaded model.');
  const head=await response.json();
  if(!/^[a-f0-9]{40,64}$/.test(head.revision))throw new Error('Invalid branch revision. Refresh the model to retry.');
  if(session!==sessionRevision()||signal.aborted)return false;
  if(head.revision===previous.source.revision)return false;
  const next=await loadSnapshot(signal);
  signal.throwIfAborted();
  if(session!==sessionRevision())return false;
  rememberModel(next);
  return true;
}
export function useBranchRefresh(connectionEpoch:number) {
  const [epoch,setEpoch]=useState(0), [error,setError]=useState('');
  useEffect(()=>{
    const controller=new AbortController();let running=false;
    const refresh=async()=>{
      if(running||document.visibilityState==='hidden')return;
      running=true;
      try {if(await refreshBranchModel(controller.signal))setEpoch(n=>n+1);if(!controller.signal.aborted)setError('');}
      catch(e){if(!controller.signal.aborted)setError((e as Error).message);}
      finally{running=false;}
    };
    setError('');
    const timer=setInterval(()=>void refresh(),60000);
    const visible=()=>void refresh();
    document.addEventListener('visibilitychange',visible);
    return()=>{controller.abort();clearInterval(timer);document.removeEventListener('visibilitychange',visible);};
  },[connectionEpoch]);
  return {epoch,error};
}
