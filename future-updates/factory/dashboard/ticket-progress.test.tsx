import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { TicketProgress, ticketProgress } from './ticket-progress';
import type { WorkState } from './work-api';
import type { TicketEvidence } from './ticket-verification';

const row: WorkState['tickets'][number] = { revision: 1, digest: 'intent', ticket: {
  version: 1, id: 'WORK-1', title: 'Fix checkout', type: 'bug', priority: 'normal', status: 'done',
  description: '', model_refs: [], acceptance: [{ id: 'AC1', description: 'Checkout succeeds' }],
  verification: { unit: { command: 'test' }, e2e: { command: 'journey', environment: 'isolated' } },
  delivery: { base_branch: 'main' },
} };
const proof: TicketEvidence = { id: 'proof', ticket: 'WORK-1', ticket_digest: 'intent', layer: 'unit',
  revision: 'sha', source_clean: true, deployed_revision: null, environment: null, working_tree_digest: null,
  substitutes: [], tests: [{ id: 'test', status: 'passed', criteria: ['AC1'] }], artifacts: {} };
const data: WorkState = { tickets: [row], connectors: [], evidence: [], launches: [
  { id: 'session', ticket: 'WORK-1', agent: 'codex', state: 'completed', detail: '', updated: 10 },
] };

// @forge:test_case
// id: ticket_completion_visibility
// name: Ticket Completion Visibility
// description: Assess a declared-done ticket with a completed agent, missing tests, stale source and both current native evidence layers without conflating these states.
// verifies:
// - criterion: criterion:ticket_evidence_truth
//   description: Require every acceptance check in both layers and show explicit unverified completion warnings.
// @forge:end
it('does not equate done or an exited agent with verified acceptance', () => {
  expect(ticketProgress(row, data, 'sha')).toMatchObject({ agent: 'Finished — review needed', verified: false, passed: 0, total: 2 });
  render(<TicketProgress row={row} data={data} detailed/>);
  expect(screen.getByRole('status')).toHaveTextContent('Marked done, but current acceptance evidence does not verify completion.');
});
it('requires current complete unit and deployed evidence and never passes unknown test outcomes', () => {
  const complete = { ...data, evidence: [proof, { ...proof, id: 'e2e', layer: 'e2e' as const, environment: 'isolated', deployed_revision: 'sha' }] };
  expect(ticketProgress(row, complete, 'sha').verified).toBe(true);
  expect(ticketProgress(row, complete, null).verified).toBe(false);
  expect(ticketProgress(row, { ...data, evidence: [proof] }, 'sha').passed).toBe(1);
  for (const status of ['skipped', 'unknown', 'failed']) {
    expect(ticketProgress(row, { ...complete, evidence: complete.evidence.map(e => ({ ...e, tests: [{ ...e.tests[0], status }] })) }, 'sha').verified).toBe(false);
  }
  expect(ticketProgress({ ...row, ticket: { ...row.ticket, acceptance: [] } }, complete, 'sha').verified).toBe(false);
});
