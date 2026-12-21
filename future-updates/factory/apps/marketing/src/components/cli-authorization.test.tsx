import { expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { CliAuthorizePage } from "./cli-authorization";
const mocks = vi.hoisted(() => ({ api: vi.fn().mockResolvedValue({}) }));
vi.mock("./accounts", () => ({
  useIdentity: () => ({
    session: { user: { email: "user@example.com" } },
    loading: false,
  }),
}));
vi.mock("@/lib/accounts", () => ({ accountApi: mocks.api }));
// @forge:test_case
// id: cli_account_authorization_ui
// name: CLI account authorization
// description: Explicitly approve the terminal code for the signed-in account.
// verifies:
// - criterion: criterion:flow_authorize_cli_06_behavior
//   description: A terminal code requires explicit approval before a request is sent.
// @forge:end
it("approves a CLI login only after an explicit code submission", async () => {
  render(
    <MemoryRouter>
      <CliAuthorizePage />
    </MemoryRouter>,
  );
  expect(mocks.api).not.toHaveBeenCalled();
  await userEvent.type(
    screen.getByLabelText("Code from your terminal"),
    "ABCDEF123456",
  );
  await userEvent.click(screen.getByRole("button", { name: "Approve CLI" }));
  expect(mocks.api).toHaveBeenCalledWith("/cli/approve", "POST", {
    userCode: "ABCDEF123456",
    decision: "approve",
  });
  expect(await screen.findByText("Your CLI is connected.")).toBeInTheDocument();
});

it("shows an approval error and lets the user retry", async () => {
  mocks.api.mockClear().mockRejectedValueOnce(new Error("Code expired"));
  render(
    <MemoryRouter>
      <CliAuthorizePage />
    </MemoryRouter>,
  );
  await userEvent.type(
    screen.getByLabelText("Code from your terminal"),
    "ABCDEF123456",
  );
  await userEvent.click(screen.getByRole("button", { name: "Approve CLI" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Code expired");
  expect(screen.getByRole("button", { name: "Approve CLI" })).toBeEnabled();
});
