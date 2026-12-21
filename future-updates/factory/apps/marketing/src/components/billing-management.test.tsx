import { beforeEach, describe, it, expect, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { BillingManagement } from "./billing-management";
const api = vi.hoisted(() => vi.fn());
vi.mock("@/lib/accounts", () => ({ accountApi: api }));
vi.mock("./embedded-checkout", () => ({
  AccountCheckout: ({
    onComplete,
    onBack,
    title,
  }: {
    onComplete: () => void;
    onBack: () => void;
    title: string;
  }) => (
    <div>
      <h1>{title}</h1>
      <button onClick={onComplete}>Complete card update</button>
      <button onClick={onBack}>Back to Billing</button>
    </div>
  ),
}));
const billing = {
  status: "active",
  cancelAtPeriodEnd: false,
  periodEnd: "2026-12-01",
  price: { amount: 500, currency: "aud", interval: "month" },
  paymentMethod: { brand: "visa", last4: "4242", expMonth: 12, expYear: 2030 },
  invoices: [
    {
      id: "in_1",
      number: "INV-1",
      created: 1800000000,
      amount: 500,
      currency: "aud",
      status: "paid",
      pdf: "https://pay.stripe.com/invoice/test/pdf",
    },
  ],
};
const show = () => {
  render(
    <MemoryRouter initialEntries={["/account?billing=1"]}>
      <BillingManagement onBack={vi.fn()} />
    </MemoryRouter>,
  );
  return userEvent.setup();
};
beforeEach(() => {
  vi.resetAllMocks();
  api.mockImplementation(async (path) =>
    path === "/account/billing" ? billing : { ok: true },
  );
});
describe("in-site billing", () => {
  it("shows subscription, card and invoices without a hosted portal", async () => {
    show();
    expect(await screen.findByText("VISA ending in 4242")).toBeVisible();
    expect(
      screen.getByRole("link", { name: "Download Invoice INV-1" }),
    ).toHaveAttribute("href", billing.invoices[0].pdf);
    expect(api).toHaveBeenCalledWith("/account/billing");
  });
  it("requires confirmation before cancelling renewal", async () => {
    const user = show();
    await user.click(
      await screen.findByRole("button", { name: "Cancel Renewal" }),
    );
    expect(api).not.toHaveBeenCalledWith(
      "/account/renewal",
      expect.anything(),
      expect.anything(),
    );
    await user.click(screen.getByRole("button", { name: "Keep Subscription" }));
    expect(
      screen.queryByRole("button", { name: "Confirm Cancellation" }),
    ).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel Renewal" }));
    await user.click(
      screen.getByRole("button", { name: "Confirm Cancellation" }),
    );
    await waitFor(() =>
      expect(api).toHaveBeenCalledWith("/account/renewal", "POST", {
        cancelAtPeriodEnd: true,
      }),
    );
  });
  it("opens embedded card setup and confirms on the server", async () => {
    api.mockImplementation(async (path) =>
      path === "/account/billing"
        ? billing
        : path === "/account/payment-method"
          ? { clientSecret: "secret", publishableKey: "public" }
          : { ok: true },
    );
    const user = show();
    await user.click(
      await screen.findByRole("button", { name: "Update Payment Method" }),
    );
    expect(
      await screen.findByRole("heading", { name: "Update payment method." }),
    ).toBeVisible();
    await user.click(
      screen.getByRole("button", { name: "Complete card update" }),
    );
    expect(await screen.findByText(/Payment method updated/)).toBeVisible();
    expect(api).toHaveBeenCalledWith(
      "/account/payment-method/complete",
      "POST",
    );
  });
  it("retries failed card confirmation rather than falsely reporting success", async () => {
    let failed = true;
    api.mockImplementation(async (path) => {
      if (path === "/account/payment-method/complete" && failed) {
        failed = false;
        throw Error("Try Again later");
      }
      return path === "/account/billing"
        ? billing
        : path === "/account/payment-method"
          ? { clientSecret: "secret", publishableKey: "public" }
          : { ok: true };
    });
    const user = show();
    await user.click(
      await screen.findByRole("button", { name: "Update Payment Method" }),
    );
    await user.click(
      await screen.findByRole("button", { name: "Complete card update" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Try Again later",
    );
    await user.click(screen.getByRole("button", { name: "Try Again" }));
    expect(await screen.findByText(/Payment method updated/)).toBeVisible();
  });
});

// @forge:test_case
// id: suite_apps_marketing_src_components_billing_management_test_tsx
// name: billing-management.test verification
// description: 'Render components or call browser helpers with mocked account/provider responses
//   and assert user-visible state and request behavior. Authored cases: shows subscription, card
//   and invoices without a hosted portal; requires confirmation before cancelling renewal; opens
//   embedded card setup and confirms on the server; retries failed card confirmation rather than
//   falsely reporting success.'
// component: component:commercial_site
// verifies: []
// @forge:end
