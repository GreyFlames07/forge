import { renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { checkEnvironment, saveMonitoringSettings, useObservationControls } from './observation-controls';

afterEach(() => vi.unstubAllGlobals());

it('reads manual status without scheduling or triggering checks on mount', async () => {
  const fetcher = vi.fn().mockImplementation(async (url: string) => ({ok: true, json: async () =>
    url.endsWith('/monitoring') ? {running: false, completed_at: 123, error: ''} : {available: true}}));
  vi.stubGlobal('fetch', fetcher);
  const view = renderHook(() => useObservationControls());
  await waitFor(() => expect(view.result.current.monitoring?.completed_at).toBe(123));
  expect(view.result.current.available).toBe(true);
  expect(fetcher.mock.calls.every(([, options]) => !options?.method || options.method === 'GET')).toBe(true);
  view.unmount();
});

it('runs only the explicitly requested environment through the fixed observation endpoint', async () => {
  const fetcher = vi.fn().mockResolvedValue({ok: true, json: async () => ({completed: true, healthy: false})});
  vi.stubGlobal('fetch', fetcher);
  expect(await checkEnvironment('staging')).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(1);
  expect(fetcher.mock.calls[0][0]).toContain('/api/forge/observe');
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual({environment: 'staging'});
});

it('saves the schedule through the local same-origin endpoint and surfaces errors', async () => {
  const fetcher = vi.fn().mockResolvedValueOnce({ok: true}).mockResolvedValueOnce({ok: false});
  vi.stubGlobal('fetch', fetcher);
  const settings = {interval_seconds: 60, environments: ['local']};
  await saveMonitoringSettings(settings);
  expect(fetcher.mock.calls[0][0]).toContain('/api/forge/monitoring');
  expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(settings);
  expect(fetcher.mock.calls[0][1].headers['X-Forge-Observe']).toBe('1');
  await expect(saveMonitoringSettings(settings)).rejects.toThrow('Could not save monitoring settings');
});

// @forge:test_case
// id: explicit_observation_controls
// name: Explicit observation controls
// description: Mount controls with a substituted status API and assert no checks are submitted; explicit checks send exactly the selected environment and preserve unhealthy results.
// component: component:dashboard_deployments_view
// verifies: []
// @forge:end
