import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { StrictMode } from "react";
import { AuthPage, AuthCallback } from "./accounts";
import {
  loadSocialProviders,
  startSocialSignIn,
  completeSocialSignIn,
} from "@/lib/accounts";
vi.mock("@/lib/accounts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/accounts")>()),
  loadSocialProviders: vi.fn(),
  startSocialSignIn: vi.fn(),
  completeSocialSignIn: vi.fn(),
}));
beforeEach(() => {
  vi.mocked(loadSocialProviders)
    .mockReset()
    .mockResolvedValue(["google", "github", "azure"]);
  vi.mocked(startSocialSignIn).mockReset().mockResolvedValue();
  vi.mocked(completeSocialSignIn).mockReset().mockResolvedValue();
  sessionStorage.clear();
});
function auth(signIn = true) {
  return render(
    <MemoryRouter initialEntries={["/sign-in?cycle=annual"]}>
      <AuthPage signIn={signIn} />
    </MemoryRouter>,
  );
}
describe("social sign-in", () => {
  it.each([
    ["Google", "google"],
    ["GitHub", "github"],
    ["Microsoft", "azure"],
  ] as const)(
    "starts %s sign-in with the selected billing cycle",
    async (label, id) => {
      auth();
      await userEvent.click(
        await screen.findByRole("button", { name: `Continue with ${label}` }),
      );
      expect(startSocialSignIn).toHaveBeenCalledWith(id, "annual");
    },
  );
  it("only offers providers enabled in Supabase", async () => {
    vi.mocked(loadSocialProviders).mockResolvedValue(["google"]);
    auth();
    expect(
      await screen.findByRole("button", { name: "Continue with Google" }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "Continue with GitHub" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continue with Microsoft" }),
    ).not.toBeInTheDocument();
  });
  it("requires signup consent before OAuth", async () => {
    auth(false);
    const button = await screen.findByRole("button", {
      name: "Continue with Google",
    });
    expect(button).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    expect(button).toBeEnabled();
  });
  it("keeps email available if provider discovery fails", async () => {
    vi.mocked(loadSocialProviders).mockRejectedValue(new Error("offline"));
    auth();
    expect(
      screen.getByRole("button", { name: "Continue with Email" }),
    ).toBeEnabled();
    await waitFor(() => expect(loadSocialProviders).toHaveBeenCalled());
    expect(
      screen.queryByRole("button", { name: "Continue with Google" }),
    ).not.toBeInTheDocument();
  });
  it("recovers from provider startup errors without exposing provider details", async () => {
    vi.mocked(startSocialSignIn).mockRejectedValue(
      new Error("private provider details"),
    );
    auth();
    await userEvent.click(
      await screen.findByRole("button", { name: "Continue with Google" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to start sign-in",
    );
    expect(
      screen.getByRole("button", { name: "Continue with Email" }),
    ).toBeEnabled();
  });
  it("returns successful callbacks to the account without accepting an external next URL", async () => {
    sessionStorage.setItem("forge.auth.cycle", "annual");
    render(
      <StrictMode>
        <MemoryRouter
          initialEntries={[
            "/auth/callback?code=test&next=https://evil.example",
          ]}
        >
          <Routes>
            <Route path="/auth/callback" element={<AuthCallback />} />
            <Route path="/account" element={<p>Account destination</p>} />
          </Routes>
        </MemoryRouter>
      </StrictMode>,
    );
    expect(await screen.findByText("Account destination")).toBeVisible();
    expect(sessionStorage.getItem("forge.auth.cycle")).toBeNull();
  });
  it("shows a recoverable cancellation without reflecting provider errors", () => {
    render(
      <MemoryRouter
        initialEntries={[
          "/auth/callback?error=access_denied&error_description=secret",
        ]}
      >
        <AuthCallback />
      </MemoryRouter>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("cancelled");
    expect(completeSocialSignIn).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Back to Sign In" })).toBeVisible();
  });
});

// @forge:test_case
// id: suite_apps_marketing_src_components_social_auth_test_tsx
// name: social-auth.test verification
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: only offers providers enabled
//   in Supabase; requires signup consent before OAuth; keeps email available if provider discovery
//   fails; recovers from provider startup errors without exposing provider details; returns successful
//   callbacks to the account without accepting an external next URL; shows a recoverable cancellation
//   without reflecting provider errors.'
// component: component:commercial_site
// verifies: []
// @forge:end
