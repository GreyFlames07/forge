import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentContextSummary } from './agent-context-blockers';

export interface MaintenanceState {
  reviews?: { id: string; label: string; candidate: string; state: string; imported: boolean }[];
  digest: string;
  settings: {
    enabled: boolean;
    interval_seconds?: number;
    controller?: { operation: string; environment: string };
    verification: Record<string, { environment: string; mode: 'shared' | 'isolated' }>;
  };
  runner: { state: string; heartbeat?: string };
  incidents: {
    id: string; state: string; environment: string; component: string; revision: string | null;
    detail?: string; dispatch?: string; created_at?: string; updated_at?: string;
    observed_recovered_at?: string; latest?: { healthy: boolean; observed_at: string };
    review?: {
      branch: string; candidate?: string; state: string; recovery: string;
      production_recovery: string; finding?: string; acceptance?: string; differences?: string[];
      context?: AgentContextSummary; architecture_reviews?: { ref: string; status: string }[];
      runs?: { role: string; stage: string; state: string; artifacts: string[];
        cases: { id: string; status: string }[];
        journeys: { id: string; steps: string[]; readbacks: string[] }[] }[];
    };
  }[];
  events: { id: string; code: string; at: string; environment: string; revision: string | null;
    incident?: string; state?: string; detail?: string }[];
}

// @forge:code
// id: load_work_maintenance
// name: Load Work Maintenance
// description: Poll persisted incident state independently of tickets, retain last observations on errors,
//   and update verification modes only after the server accepts the captured configuration digest.
// component: component:dashboard_workbench
// symbol: useMaintenance
// @forge:end
export function useMaintenance() {
  const [data, setData] = useState<MaintenanceState | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const version = useRef(0);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (pending.current) return;
    pending.current = true;
    const requestVersion = version.current;
    try {
      const response = await fetch('/api/forge/maintenance', { cache: 'no-store', signal });
      if (!response.ok) throw new Error('Maintenance status unavailable. Last observations may be stale.');
      const value: MaintenanceState = await response.json();
      if (!value.settings?.verification || !Array.isArray(value.incidents) || !Array.isArray(value.events) || !value.runner || typeof value.digest !== 'string')
        throw new Error('Maintenance response is invalid. Refresh and retry.');
      if (!signal?.aborted && requestVersion === version.current) { setData(value); setError(''); }
    } catch (problem) {
      if (!signal?.aborted) setError(problem instanceof Error ? problem.message : 'Maintenance status unavailable.');
    } finally { pending.current = false; }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void refresh(controller.signal);
    const timer = window.setInterval(() => void refresh(controller.signal), 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [refresh]);
  const toggle = async (target: string, mode: string) => {
    if (!data || busy) return;
    setBusy(true); setError(''); version.current++;
    try {
      const response = await fetch('/api/forge/maintenance', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forge-Observe': '1' },
        body: JSON.stringify({ target, mode, expected_digest: data.digest }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? 'Could not update deployment mode.');
      setData(current => current ? { ...current, settings: result.settings, digest: result.digest } : current);
    } catch (problem) { setError(problem instanceof Error ? problem.message : 'Could not update mode.'); }
    finally { version.current++; setBusy(false); }
  };
  return { data, error, busy, refresh, toggle };
}
