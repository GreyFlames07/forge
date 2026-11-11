import { useEffect, useState } from "react";

export type MonitoringStatus = {running:boolean;completed_at:number;error:string};

// @forge:code
// id: dashboard_observation_controls
// name: Dashboard Observation Controls
// description: Discover the local observer without registering hosted controls and update freshness labels independently of network refreshes.
// component: component:dashboard_deployments_view
// symbol: useObservationControls
// @forge:end
export function useObservationControls() {
  const [monitoring, setMonitoring] = useState<MonitoringStatus|null>(null);
  const [revision, refreshSettings] = useState(0);
  const [available, setAvailable] = useState(false);
  const [now, setNow] = useState(Date.now);
  const remote = import.meta.env.MODE === "hosted" || new URLSearchParams(window.location.search).has("provider");
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    setAvailable(false);
    if (remote) return;
    const controller = new AbortController();
    void fetch(`${import.meta.env.BASE_URL}api/forge/observe`, {signal:controller.signal,cache:"no-store"})
      .then(response => response.ok ? response.json() : null)
      .then(result => {if (!controller.signal.aborted) setAvailable(result?.available === true);})
      .catch(() => {});
    return () => controller.abort();
  }, [remote]);
  useEffect(() => {
    if (remote) return;
    const controller = new AbortController();
    const poll = () => void fetch(`${import.meta.env.BASE_URL}api/forge/monitoring`, {signal:controller.signal,cache:'no-store'})
      .then(response => response.ok ? response.json() : null).then(value => { if (typeof value?.running === "boolean" && !controller.signal.aborted) setMonitoring(value); }).catch(()=>{});
    poll(); const timer = window.setInterval(poll, 3000);
    return () => {controller.abort();window.clearInterval(timer);};
  }, [remote, revision]);
  return {available, remote, now, monitoring, refreshSettings:()=>refreshSettings(value=>value+1)};
}

export async function checkEnvironment(environment: string): Promise<boolean> {
  const response = await fetch(`${import.meta.env.BASE_URL}api/forge/observe`, {
    method:"POST",headers:{"Content-Type":"application/json","X-Forge-Observe":"1"},
    body:JSON.stringify({environment}), signal:AbortSignal.timeout(65000),
  });
  const result = await response.json();
  if (!response.ok || result.completed !== true) throw new Error(result.error ?? "Checks could not complete.");
  return result.healthy === true;
}

export function checkedAgo(timestamp: string, now: number): string {
  const seconds = Math.max(0, Math.floor((now-Date.parse(timestamp))/1000));
  if (!Number.isFinite(seconds)) return "Unknown check time";
  if (seconds < 60) return `Last checked ${seconds}s ago`;
  if (seconds < 3600) return `Last checked ${Math.floor(seconds/60)}m ago`;
  if (seconds < 86400) return `Last checked ${Math.floor(seconds/3600)}h ago`;
  return `Last checked ${Math.floor(seconds/86400)}d ago`;
}
