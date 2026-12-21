import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import { AgentContextBlockers } from "./agent-context-blockers";

// @forge:test_case
// id: agent_context_blocker_feedback
// name: Agent context blocker feedback
// description: Show missing context with remediation while keeping verification
//   and maintainer approval separate from a complete context summary.
// verifies:
// - criterion: criterion:maintenance_context_obligations
//   description: Unresolved obligations remain visible and block acceptance.
// @forge:end
it("shows unresolved context with remediation and no acceptance claim", async () => {
  render(<AgentContextBlockers context={{ context_complete: false, blockers: [{
    code: "criterion_tests_missing", ref: "criterion:durable", stage: "acceptance",
    detail: "Author a native test mapped to this criterion.",
  }] }} />);
  expect(screen.getByText(/Acceptance remains blocked/)).toBeInTheDocument();
  await userEvent.click(screen.getByText("Review context blockers"));
  expect(screen.getByText("criterion:durable")).toBeVisible();
  expect(screen.getByText(/Author a native test/)).toBeVisible();
});

it("keeps verification and approval separate from complete context", () => {
  render(<AgentContextBlockers context={{ context_complete: true, blockers: [] }} />);
  expect(screen.getByText(/Verification and maintainer approval remain separate/)).toBeVisible();
});
