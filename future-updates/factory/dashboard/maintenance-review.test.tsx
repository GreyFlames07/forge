import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { MaintenanceReview } from "./maintenance-review";

// @forge:test_case
// id: maintenance_review_ui_safety
// name: Maintenance review UI safety
// description: Handle missing retained reviews and altered evidence without false approval,
//   and render candidate source as text rather than executable HTML.
// verifies:
// - criterion: criterion:maintenance_review_packet
//   description: Review errors and unsafe source text remain visible without granting approval.
// @forge:end

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

it("reports unavailable review and allows retry without pretending to approve", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: false })),
  );
  render(<MaintenanceReview id="INC-test" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Review proposal" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Review is unavailable",
  );
  await user.click(screen.getByRole("button", { name: "Retry review" }));
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(
    screen.queryByRole("button", { name: "Approve" }),
  ).not.toBeInTheDocument();
});

it("renders code as text and reports altered evidence instead of a passing preview", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) =>
      url.includes("review-artifact")
        ? { ok: false }
        : {
            ok: true,
            json: async () => ({
              id: "INC-test",
              label: "Forge self-audit proposal",
              imported: true,
              captured_at: "2026-12-01T10:00:00Z",
              diff: "<script>throw new Error('must remain text')</script>",
              files: [],
              warnings: [],
              artifact_sha256: { "verify/junit.xml": "hash" },
              packet: {
                state: "awaiting_review",
                baseline: "a",
                candidate: "b",
                branch: "codex/fix",
                runs: [
                  {
                    stage: "verify",
                    state: "succeeded",
                    cases: [],
                    artifacts: ["junit.xml"],
                  },
                ],
              },
            }),
          },
    ),
  );
  render(<MaintenanceReview id="INC-test" />);
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Review proposal" }));
  expect(await screen.findByLabelText("Candidate code diff")).toHaveTextContent(
    "<script>",
  );
  expect(screen.getByText("Imported review", { exact: true })).toBeInTheDocument();
  expect(screen.queryByText("Local example")).not.toBeInTheDocument();
  await user.click(screen.getByRole("tab", { name: "Tests & evidence" }));
  await user.click(screen.getByRole("button", { name: "View junit.xml" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "missing or changed",
  );
});
