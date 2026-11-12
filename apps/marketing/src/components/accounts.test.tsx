import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthPage, AccountPage, IdentityProvider } from "./accounts";
const mocks = vi.hoisted(() => ({
  session: null as unknown,
  callback: null as null | ((event: string, session: unknown) => void),
  signIn: vi.fn(),
  verify: vi.fn(),
  signOut: vi.fn(),
  api: vi.fn(),
  redirect: vi.fn(),
}));
vi.mock("./embedded-checkout", () => ({
  AccountCheckout: ({ onBack }: { onBack: () => void }) => (
    <div>
      <h1>Complete your subscription.</h1>
      <button onClick={onBack}>Back to Account</button>
    </div>
  ),
}));
vi.mock("@/lib/accounts", () => {
  const auth = {
    signInWithOtp: mocks.signIn,
    verifyOtp: mocks.verify,
    signOut: mocks.signOut,
    onAuthStateChange: (
      callback: (event: string, session: unknown) => void,
    ) => {
      mocks.callback = callback;
      callback("INITIAL_SESSION", mocks.session);
      return { data: { subscription: { unsubscribe: vi.fn() } } };
    },
  };
  return {
    loadSocialProviders: vi.fn(async () => []),
    socialProviders: [],
    startSocialSignIn: vi.fn(),
    completeSocialSignIn: vi.fn(),
    authClient: { auth },
    configuredAuth: () => ({ auth }),
    accountApi: mocks.api,
    loadPlans: vi.fn(async () => [
      { cycle: "monthly", amount: 4900, currency: "usd" },
      { cycle: "annual", amount: 49000, currency: "usd" },
    ]),
    formatPrice: () => "$49.00",
    openBilling: mocks.redirect,
  };
});
function setup(path = "/sign-in") {
  render(
    <MemoryRouter initialEntries={[path]}>
      <IdentityProvider>
        <Routes>
          <Route path="/sign-in" element={<AuthPage signIn />} />
          <Route path="/sign-up" element={<AuthPage />} />
          <Route path="/account" element={<AccountPage />} />
        </Routes>
      </IdentityProvider>
    </MemoryRouter>,
  );
  return userEvent.setup();
}
const identity = { user: { id: "user_1", email: "owner@example.com" } };
const account = {
  subscription: { subscription_status: "none", cancel_at_period_end: false },
};
beforeEach(() => {
  vi.clearAllMocks();
  mocks.session = null;
  mocks.signIn.mockResolvedValue({ error: null });
  mocks.verify.mockResolvedValue({
    error: new Error("Code expired."),
    data: { session: null },
  });
  mocks.api.mockImplementation(async (path: string) =>
    path === "/account"
      ? account
      : path.endsWith("/members")
        ? { members: [], invitations: [] }
        : { url: "https://checkout.stripe.com/c/pay/test" },
  );
});
describe("verified commercial journeys", () => {
  it("requires an email code and preserves a failed verification for retry", async () => {
    const user = setup();
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.click(
      screen.getByRole("button", { name: "Continue with Email" }),
    );
    expect(mocks.signIn).toHaveBeenCalledWith({
      email: "owner@example.com",
      options: { shouldCreateUser: false },
    });
    expect(await screen.findByLabelText("Email code")).toBeVisible();
    expect(
      screen.queryByRole("button", { name: "Continue to Forge" }),
    ).not.toBeInTheDocument();
    await user.type(screen.getByLabelText("Email code"), "123456");
    await user.click(screen.getByRole("button", { name: "Verify Email" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Code expired");
    expect(screen.queryByText("Your repositories.")).not.toBeInTheDocument();
    mocks.verify.mockImplementationOnce(async () => {
      mocks.callback?.("SIGNED_IN", identity);
      return { error: null, data: { session: identity } };
    });
    await user.click(screen.getByRole("button", { name: "Verify Email" }));
    expect(await screen.findByText("Forge, wherever you build.")).toBeVisible();
  });
  it("requires signup consent before requesting a verification code", async () => {
    const user = setup("/sign-up");
    expect(
      screen.getByRole("button", { name: "Continue with Email" }),
    ).toBeDisabled();
    await user.type(screen.getByLabelText("Your name"), "Owner");
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.click(
      screen.getByLabelText("I agree to the product terms and privacy notice."),
    );
    await user.click(
      screen.getByRole("button", { name: "Continue with Email" }),
    );
    expect(mocks.signIn).toHaveBeenCalledWith(
      expect.objectContaining({
        options: expect.objectContaining({ shouldCreateUser: true }),
      }),
    );
  });

  // @forge:test_case
  // id: flow_checkout_selection
  // name: Choose subscription checkout
  // description: Selecting monthly checkout sends the embedded checkout request and displays
  //   the checkout screen using a substituted account API and checkout provider.
  // symbol: keeps unpaid repositories at checkout
  // verifies:
  // - criterion: criterion:flow_checkout_selection
  //   description: Selecting monthly checkout sends the embedded checkout request and displays
  //     the checkout screen using a substituted account API and checkout provider.
  // @forge:end
  it("keeps unpaid repositories at checkout", async () => {
    mocks.session = identity;
    const user = setup("/account");
    await user.click(
      await screen.findByRole("button", {
        name: "Continue to Checkout",
      }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Complete your subscription.",
      }),
    ).toBeVisible();
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(screen.queryByText("Checkout help")).not.toBeInTheDocument();
    expect(screen.queryByText("none")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Manage Billing" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: "Subscribe for another repository",
      }),
    ).not.toBeInTheDocument();
    expect(mocks.api).toHaveBeenCalledWith("/account/checkout", "POST", {
      cycle: "monthly",
      uiMode: "embedded",
    });
    expect(
      screen.queryByRole("button", { name: "Register repository" }),
    ).not.toBeInTheDocument();
  });
  it("changes billing cycle without exposing checkout cleanup controls", async () => {
    mocks.session = identity;
    mocks.api.mockImplementation(async (path) =>
      path === "/account"
        ? {
            ...account,
            subscription: {
              ...account.subscription,
              checkout_cycle: "monthly",
            },
          }
        : { url: "https://checkout.stripe.com/c/pay/test" },
    );
    const user = setup("/account");
    await screen.findByRole("button", { name: "Continue to Checkout" });
    await user.click(screen.getByRole("tab", { name: "Annually" }));
    await user.click(
      screen.getByRole("button", { name: "Continue to Checkout" }),
    );
    expect(
      await screen.findByRole("heading", {
        name: "Complete your subscription.",
      }),
    ).toBeVisible();
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(mocks.api).toHaveBeenCalledWith("/account/cancel-checkout", "POST");
    expect(mocks.api).toHaveBeenCalledWith("/account/checkout", "POST", {
      cycle: "monthly",
      uiMode: "embedded",
    });
    expect(mocks.api).toHaveBeenCalledWith("/account/checkout", "POST", {
      cycle: "annual",
      uiMode: "embedded",
    });
    expect(screen.queryByText("Checkout help")).not.toBeInTheDocument();
  });
  it("allows subscribing without GitHub configuration", async () => {
    mocks.session = identity;
    mocks.api.mockResolvedValue({ ...account, githubConfigured: false });
    setup("/account");
    expect(
      await screen.findByRole("button", {
        name: "Continue to Checkout",
      }),
    ).toBeEnabled();
  });
  it("shows an active account without repository registration or extra purchases", async () => {
    mocks.session = identity;
    mocks.api.mockResolvedValue({
      ...account,
      subscription: { ...account.subscription, subscription_status: "active" },
    });
    setup("/account");
    expect(
      await screen.findByRole("heading", { name: "Subscription active" }),
    ).toBeVisible();
    expect(
      screen.getByRole("button", { name: "Manage Billing" }),
    ).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "Connect GitHub" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Continue to Checkout" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Your subscription is active/)).toBeVisible();
  });
  it("does not expose billing controls without an account subscription", async () => {
    mocks.session = identity;
    mocks.api.mockResolvedValue({
      ...account,
      subscription: null,
    });
    setup("/account");
    await screen.findByRole("button", { name: "Continue to Checkout" });
    expect(
      screen.queryByRole("button", { name: "Manage Billing" }),
    ).not.toBeInTheDocument();
  });
});

// @forge:test_case
// symbol: verified commercial journeys
// id: suite_apps_marketing_src_components_accounts_test_tsx
// name: accounts.test verification
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: requires an email
//   code and preserves a failed verification for retry; requires signup consent before requesting
//   a verification code; keeps unpaid repositories at checkout; changes billing cycle without
//   exposing checkout cleanup controls; allows subscribing without GitHub configuration; shows
//   an active account without repository registration or extra purchases; does not expose
//   billing controls without an account subscription.'
// component: component:commercial_site
// verifies: []
// @forge:end
