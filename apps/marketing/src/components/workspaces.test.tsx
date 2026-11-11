import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { WorkspacesPage, CliAuthorizePage } from "./workspaces";
const mocks = vi.hoisted(() => ({
  api: vi.fn(),
  session: { user: { id: "user", email: "user@example.com" } } as {
    user: { id: string; email: string };
  } | null,
}));
vi.mock("./accounts", () => ({
  useIdentity: () => ({ session: mocks.session, loading: false }),
}));
vi.mock("@/lib/accounts", () => ({ accountApi: mocks.api }));
beforeEach(() => {
  sessionStorage.clear();
  vi.clearAllMocks();
  mocks.session = { user: { id: "user", email: "user@example.com" } };
  mocks.api.mockImplementation(async (path: string) => {
    if (path === "/workspaces")
      return {
        workspaces: [{ id: "workspace", name: "Example team", role: "owner" }],
      };
    if (path === "/invitations")
      return {
        invitations: [
          {
            id: "invite",
            organization_name: "Another team",
            project_name: "Private project",
            role: "viewer",
          },
        ],
      };
    if (path.endsWith("/projects"))
      return { projects: [{ id: "project", name: "Example project" }] };
    if (path.endsWith("/subscription"))
      return { seat_quantity: 2, used: 1, subscription_status: "active" };
    if (path.endsWith("/members"))
      return { members: [{ user_id: "user", role: "owner" }] };
    return { ok: true };
  });
});
const show = (node: React.ReactNode) =>
  render(<MemoryRouter>{node}</MemoryRouter>);
describe("workspace and CLI account interfaces", () => {
  it("shows membership and accepts a project invitation without initiating checkout", async () => {
    show(<WorkspacesPage />);
    expect(
      await screen.findByText(/1 member/),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Accept" }));
    await waitFor(() =>
      expect(mocks.api).toHaveBeenCalledWith(
        "/invitations/invite/accept",
        "POST",
      ),
    );
    expect(mocks.api.mock.calls.some(([p]) => p.includes("checkout"))).toBe(
      false,
    );
  });
// @forge:test_case
// id: flow_manage_organization_access_16
// name: Creates an email-bound project invitation and says no email was sent
// description: Browser invitation input and response display preserve email binding and accurately
//   state that no email was sent; API is substituted.
// verifies:
// - criterion: criterion:flow_manage_organization_access_16_behavior
//   description: Browser invitation input and response display preserve email binding and
//     accurately state that no email was sent; API is substituted.
// symbol: creates an email-bound project invitation and says no email was sent
// @forge:end
  it("creates an email-bound project invitation and says no email was sent", async () => {
    show(<WorkspacesPage />);
    await screen.findByText("Invite someone");
    await userEvent.type(screen.getByLabelText("Email"), "guest@example.com");
    await userEvent.click(screen.getByRole("combobox", { name: "Access" }));
    await userEvent.click(
      screen.getByRole("option", { name: "Example project" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Create Invitation" }),
    );
    await screen.findByText(/No email was sent/);
    expect(mocks.api).toHaveBeenCalledWith(
      "/workspaces/workspace/invitations",
      "POST",
      expect.objectContaining({
        email: "guest@example.com",
        projectId: "project",
        role: "viewer",
        requestId: expect.any(String),
      }),
    );
  });
  it("reuses the creation request after a lost server response", async () => {
    let count = 0;
    const original = mocks.api.getMockImplementation()!;
    mocks.api.mockImplementation(
      async (path: string, method?: string, body?: unknown) => {
        if (path === "/workspaces" && method === "POST") {
          if (++count === 1) throw new Error("Lost response");
          return { id: "new" };
        }
        return original(path, method, body);
      },
    );
    show(<WorkspacesPage />);
    await screen.findByText("Invite someone");
    await userEvent.type(
      screen.getByLabelText("New organisation name"),
      "New team",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Create Organisation" }),
    );
    await screen.findByRole("alert");
    await userEvent.click(
      screen.getByRole("button", { name: "Create Organisation" }),
    );
    await waitFor(() => expect(count).toBe(2));
    const calls = mocks.api.mock.calls.filter(
      ([p, m]) => p === "/workspaces" && m === "POST",
    );
    expect(calls[0][2]).toEqual(calls[1][2]);
  });
// @forge:test_case
// id: flow_authorize_cli_06
// name: Requires explicit approval with the code from the terminal
// description: The browser requires explicit approval of a terminal code before sending the
//   device approval request; API is substituted.
// verifies:
// - criterion: criterion:flow_authorize_cli_06_behavior
//   description: The browser requires explicit approval of a terminal code before sending
//     the device approval request; API is substituted.
// symbol: requires explicit approval with the code from the terminal
// @forge:end
  it("requires explicit approval with the code from the terminal", async () => {
    show(<CliAuthorizePage />);
    expect(mocks.api).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Approve CLI" })).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText("Code from your terminal"),
      "AABBCCDDEEFF",
    );
    await userEvent.click(screen.getByRole("button", { name: "Approve CLI" }));
    expect(mocks.api).toHaveBeenCalledWith("/cli/approve", "POST", {
      userCode: "AABBCCDDEEFF",
      decision: "approve",
    });
    await screen.findByText("CLI approved. Return to your terminal.");
  });
  it("does not offer paid-seat purchases", async () => {
    show(<WorkspacesPage />);
    await screen.findByText(/Adding collaborators does not change the price/);
    expect(screen.queryByLabelText("Paid seats")).not.toBeInTheDocument();
    expect(mocks.api.mock.calls.some(([p]) => p.endsWith("/seats"))).toBe(false);
  });
  it("keeps revoked-session actions behind a cancellable confirmation", async () => {
    const original = mocks.api.getMockImplementation()!;
    mocks.api.mockImplementation(async (path: string, ...args: unknown[]) =>
      path === "/cli/sessions"
        ? {
            sessions: [
              {
                id: "session",
                created_at: "2026-11-03T12:00:00Z",
                revoked_at: null,
              },
            ],
          }
        : original(path, ...args),
    );
    show(<WorkspacesPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: "Revoke CLI Session" }),
    );
    await userEvent.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Cancel",
      }),
    );
    expect(mocks.api.mock.calls.some(([, method]) => method === "DELETE")).toBe(
      false,
    );
  });
  it("keeps CLI approval errors actionable and replaces the form after success", async () => {
    mocks.api.mockRejectedValueOnce(
      new Error("Code expired. Start a new login."),
    );
    show(<CliAuthorizePage />);
    await userEvent.type(
      screen.getByLabelText("Code from your terminal"),
      "AABBCCDDEEFF",
    );
    await userEvent.click(screen.getByRole("button", { name: "Approve CLI" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Code expired");
    await userEvent.click(screen.getByRole("button", { name: "Approve CLI" }));
    await screen.findByText("Your CLI is connected.");
    expect(
      screen.queryByRole("button", { name: "Approve CLI" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Back to Workspaces" }),
    ).toHaveAttribute("href", "/workspaces");
  });
  it("routes signed-out CLI users through the existing website sign-in", async () => {
    mocks.session = null;
    show(<CliAuthorizePage />);
    await userEvent.click(
      screen.getByRole("link", { name: "Sign In to Continue" }),
    );
    expect(sessionStorage.getItem("forge.auth.return")).toBe("/cli/authorize");
    expect(mocks.api).not.toHaveBeenCalled();
  });
});

// @forge:test_case
// id: suite_apps_marketing_src_components_workspaces_test_tsx
// name: workspaces.test verification
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: shows membership
//   and accepts a project invitation without initiating checkout; creates an email-bound project
//   invitation and says no email was sent; reuses the creation request after a lost server
//   response; requires explicit approval with the code from the terminal; reviews a seat change
//   before sending any billing mutation; keeps revoked-session actions behind a cancellable
//   confirmation; keeps CLI approval errors actionable and replaces the form after success;
//   routes signed-out CLI users through the existing website sign-in.'
// component: component:commercial_site
// verifies: []
// symbol: workspace and CLI account interfaces
// @forge:end
