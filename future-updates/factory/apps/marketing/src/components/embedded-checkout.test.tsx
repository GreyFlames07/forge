import type { ReactNode } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { AccountCheckout } from "./embedded-checkout";
const provider = vi.hoisted(() => ({
  load: vi.fn(),
  options: null as null | { clientSecret: string; onComplete: () => void },
  fail: false,
}));
vi.mock("@stripe/stripe-js/pure", () => ({ loadStripe: provider.load }));
vi.mock("@stripe/react-stripe-js", () => ({
  EmbeddedCheckoutProvider: ({
    children,
    options,
  }: {
    children: ReactNode;
    options: { clientSecret: string; onComplete: () => void };
  }) => {
    provider.options = options;
    return children;
  },
  EmbeddedCheckout: () => {
    if (provider.fail) throw new Error("provider unavailable");
    return <div>Provider payment fields</div>;
  },
}));
beforeEach(() => {
  provider.options = null;
  provider.fail = false;
  provider.load.mockReset().mockResolvedValue(null);
});
// @forge:test_case
// id: flow_checkout_subscription_12
// name: Hands the checkout secret to the provider and requires its completion callback
// description: The real checkout wrapper passes its secret only to the substituted Stripe
//   SDK and reports completion only from the provider callback.
// verifies:
// - criterion: criterion:flow_checkout_subscription_12_behavior
//   description: The real checkout wrapper passes its secret only to the substituted Stripe
//     SDK and reports completion only from the provider callback.
// symbol: hands the checkout secret to the provider and requires its completion callback
// @forge:end
it("hands the checkout secret to the provider and requires its completion callback", async () => {
  const complete = vi.fn(),
    back = vi.fn();
  render(
    <AccountCheckout
      session={{
        publishableKey: "pk_test_fixture",
        clientSecret: "fixture-secret",
      }}
      onBack={back}
      onComplete={complete}
    />,
  );
  expect(provider.load).toHaveBeenCalledWith("pk_test_fixture");
  expect(provider.options?.clientSecret).toBe("fixture-secret");
  expect(screen.queryByText("fixture-secret")).not.toBeInTheDocument();
  expect(complete).not.toHaveBeenCalled();
  provider.options!.onComplete();
  expect(complete).toHaveBeenCalledOnce();
  await userEvent.click(
    screen.getByRole("button", { name: "Back to Account" }),
  );
  expect(back).toHaveBeenCalledOnce();
});
// @forge:test_case
// id: flow_checkout_subscription_13
// name: Shows a recoverable provider failure without reporting payment completion
// description: A substituted Stripe render failure shows recovery guidance without reporting
//   a completed payment.
// verifies:
// - criterion: criterion:flow_checkout_subscription_13_behavior
//   description: A substituted Stripe render failure shows recovery guidance without reporting
//     a completed payment.
// symbol: shows a recoverable provider failure without reporting payment completion
// @forge:end
it("shows a recoverable provider failure without reporting payment completion", () => {
  provider.fail = true;
  const complete = vi.fn();
  const quiet = vi.spyOn(console, "error").mockImplementation(() => {});
  try {
    render(
      <AccountCheckout
        session={{
          publishableKey: "pk_test_fixture",
          clientSecret: "fixture-secret",
        }}
        onBack={() => {}}
        onComplete={complete}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Checkout could not load",
    );
    expect(complete).not.toHaveBeenCalled();
  } finally {
    quiet.mockRestore();
  }
});
