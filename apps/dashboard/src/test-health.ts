import type { Snapshot } from './data';

export type TestHealth = 'passed' | 'failed' | 'skipped' | 'stale' | 'never-run';

// @forge:code
// id: summarize_test_health
// name: Summarize test health
// description: Aggregate the latest run for each declared case, separating stale and absent evidence from current outcomes.
// component: component:dashboard_testing_view
// @forge:end
export function testHealth(snapshot: Snapshot, id: string): TestHealth {
  const records = (snapshot.test_evidence?.records ?? []).filter(record => record.test_case === id);
  const latest = records.reduce<(typeof records)[number] | undefined>((best, record) => !best || record.completed_at > best.completed_at ? record : best, undefined);
  if (!latest) return 'never-run';
  const cases = records.filter(record => record.run_id === latest.run_id);
  if (cases.some(record => !record.current)) return 'stale';
  if (cases.some(record => record.status === 'failed' || record.status === 'error')) return 'failed';
  if (cases.some(record => record.status === 'skipped')) return 'skipped';
  return 'passed';
}

export function testHealthSummary(snapshot: Snapshot, ids: string[]) {
  const counts: Record<TestHealth, number> = {passed: 0, failed: 0, skipped: 0, stale: 0, 'never-run': 0};
  for (const id of new Set(ids)) counts[testHealth(snapshot, id)]++;
  return counts;
}

export function latestChecks(snapshot: Snapshot, ids?: string[]) {
  const records = (snapshot.test_evidence?.records ?? []).filter(record => !ids || ids.includes(record.test_case));
  const runs = new Map<string, typeof records[number]>();
  for (const record of records) {
    const prior = runs.get(record.test_case);
    if (!prior || record.completed_at > prior.completed_at) runs.set(record.test_case, record);
  }
  return records.filter(record => runs.get(record.test_case)?.run_id === record.run_id);
}

export function executionCounts(snapshot: Snapshot, ids?: string[]) {
  const records = latestChecks(snapshot, ids);
  const native = [...new Map(records.map(record => [`${record.run_id}:${record.native_id.split('#test_case:')[0]}`, record])).values()];
  const failed = records.filter(record => ['failed','error'].includes(record.status));
  return {passed: native.filter(record => record.status === 'passed').length,
    failed: native.filter(record => ['failed','error'].includes(record.status)).length,
    skipped: native.filter(record => record.status === 'skipped').length,
    groups: new Set(failed.map(record => record.test_case)).size,
    stale: native.some(record => !record.current), records};
}

/** Classify the latest linked checks without treating a partial run as passing. */
export function executionOutcome(counts: ReturnType<typeof executionCounts>) {
  return !counts.records.length ? 'missing' : counts.failed ? 'failed' : counts.skipped ? 'skipped' : 'passed';
}

export function recordTestIds(model: ReturnType<typeof import('./verification-levels').verificationLevelsModel>, ref: string) {
  const ids = new Set(model.testsForScope(ref).map(test => test.id));
  if (ref.startsWith('test_case:')) ids.add(ref);
  if (ref.startsWith('container:') || ref.startsWith('component:')) {
    for (const test of model.tests) {
      let parent = test.parent;
      const visited = new Set<string>();
      while (parent && !visited.has(parent)) {
        if (parent === ref) { ids.add(test.id); break; }
        visited.add(parent);
        parent = model.byId.get(parent)?.parent;
      }
    }
  }
  return [...ids];
}
