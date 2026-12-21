import { expect, it } from 'vitest';
import { containerHealth } from './overview-health';
import type { DeploymentTarget } from './deployment-model';
const targets = (...health: (string | undefined)[]) => health.map(value => ({check:value ? {health:value} : undefined})) as DeploymentTarget[];
it('never marks missing or partially observed container targets healthy', () => {
  expect(containerHealth([])).toBe('unknown');
  expect(containerHealth(targets('healthy',undefined))).toBe('unknown');
  expect(containerHealth(targets('healthy','unknown'))).toBe('unknown');
  expect(containerHealth(targets('healthy','healthy'))).toBe('healthy');
});
it('keeps a failed check visible across environments', () => {
  expect(containerHealth(targets('healthy','unhealthy'))).toBe('unhealthy');
});

// @forge:test_case
// id: overview_health_test_ts
// name: overview health test ts
// description: Verify overview health.test behavior.
// verifies: []
// @forge:end
