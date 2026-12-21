import { Component, useMemo, type ReactNode } from "react";
import { loadStripe } from "@stripe/stripe-js/pure";
import {
  EmbeddedCheckout,
  EmbeddedCheckoutProvider,
} from "@stripe/react-stripe-js";
import { Button } from "./ui/button";

export type CheckoutSession = { clientSecret: string; publishableKey: string };
class CheckoutBoundary extends Component<
  { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p role="alert">
        Checkout could not load. Return to your account and try again.
      </p>
    ) : (
      this.props.children
    );
  }
}
/** Payment fields are hosted by the provider; session secrets remain in memory. */
export function AccountCheckout({
  session,
  onBack,
  onComplete,
  title = "Complete your subscription.",
  backLabel = "Back to Account",
}: {
  title?: string;
  backLabel?: string;
  session: CheckoutSession;
  onBack: () => void;
  onComplete: () => void;
}) {
  const stripe = useMemo(
    () => loadStripe(session.publishableKey),
    [session.publishableKey],
  );
  const options = useMemo(
    () => ({ clientSecret: session.clientSecret, onComplete }),
    [session.clientSecret, onComplete],
  );
  return (
    <section className="wrap first-section embedded-checkout-page">
      <header>
        <h1>{title}</h1>
        <Button variant="ghost" onClick={onBack}>
          {backLabel}
        </Button>
      </header>
      <CheckoutBoundary>
        <EmbeddedCheckoutProvider stripe={stripe} options={options}>
          <EmbeddedCheckout />
        </EmbeddedCheckoutProvider>
      </CheckoutBoundary>
    </section>
  );
}

// @forge:code
// id: embed_provider_checkout
// name: Embed Provider Checkout
// description: Mount Stripe-hosted payment fields using an in-memory session secret and release
//   them on unmount.
// component: component:commercial_billing_ui
// @forge:end
