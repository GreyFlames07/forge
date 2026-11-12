import { expect, it } from 'vitest';
import type { Snapshot } from './data';
import { testHealth, testHealthSummary, executionCounts, executionOutcome } from './test-health';

// @forge:test_case
// id: execution_health_summary
// name: Execution health summary
// description: Separate stale, skipped, failed and never-run cases and aggregate every native outcome in the latest run.
// verifies: []
// @forge:end
it('uses the latest run and never treats missing or partial evidence as a passing case', () => {
  const snapshot = {test_evidence: {records: [], rejected: 0, unavailable: false}} as unknown as Snapshot;
  expect(testHealth(snapshot, 'test_case:a')).toBe('never-run');
  const base = {test_case:'test_case:a',native_id:'one',duration_ms:1,environment:'local',revision:'abc',current:true,run_id:'new',completed_at:'2026-11-09T00:00:00Z'};
  snapshot.test_evidence!.records = [{...base,status:'passed'}, {...base,native_id:'two',status:'skipped'}, {...base,run_id:'old',completed_at:'2026-11-08T00:00:00Z',status:'failed'}];
  expect(testHealth(snapshot, 'test_case:a')).toBe('skipped');
  expect(executionOutcome(executionCounts(snapshot, ['test_case:a']))).toBe('skipped');
  snapshot.test_evidence!.records[1].status = 'error';
  expect(testHealth(snapshot, 'test_case:a')).toBe('failed');
  snapshot.test_evidence!.records[1].current = false;
  expect(testHealth(snapshot, 'test_case:a')).toBe('stale');
  expect(testHealthSummary(snapshot, ['test_case:a', 'test_case:a', 'test_case:b'])).toEqual({passed:0,failed:0,skipped:0,stale:1,'never-run':1});
});

it('counts native checks once across overlapping Forge groups and retains stale failures',()=>{
  const records = ['test_case:a','test_case:b'].map(test_case=>({test_case,native_id:`file::check#${test_case}`,status:'failed' as const,duration_ms:1,completed_at:'2026-11-10T00:00:00Z',run_id:'run',environment:'local',revision:'abc',current:false}));
  const counts = executionCounts({test_evidence:{records,rejected:0,unavailable:false}} as Snapshot);
  expect(counts.failed).toBe(1);
  expect(counts.groups).toBe(2);
  expect(counts.stale).toBe(true);
});
