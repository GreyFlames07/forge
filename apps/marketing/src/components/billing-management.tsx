import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { accountApi } from "@/lib/accounts";
import { Button } from "./ui/button";
import { AccountCheckout, type CheckoutSession } from "./embedded-checkout";

type Billing = {
  status: string;
  cancelAtPeriodEnd: boolean;
  periodEnd: string | null;
  price: { amount: number | null; currency: string; interval: string } | null;
  paymentMethod: {
    brand: string;
    last4: string;
    expMonth: number;
    expYear: number;
  } | null;
  invoices: {
    id: string;
    number: string | null;
    created: number;
    status: string;
    amount: number;
    currency: string;
    pdf: string | null;
  }[];
};
const money = (amount: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency }).format(
    amount / 100,
  );
const invoiceUrl = (value: string | null) => {
  try {
    const u = new URL(value || "");
    return u.protocol === "https:" && u.hostname === "pay.stripe.com"
      ? u.href
      : undefined;
  } catch {
    return undefined;
  }
};
export function BillingManagement({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<Billing | null>(null),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [setup, setSetup] = useState<CheckoutSession | null>(null),
    [confirmCancel, setConfirmCancel] = useState(false);
  const [params, setParams] = useSearchParams();
  const started = useRef(false);
  const completionPending = useRef(params.get("payment") === "returned");
  const load = async () =>
    setData(await accountApi<Billing>("/account/billing"));
  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function complete() {
    setSetup(null);
    completionPending.current = true;
    await accountApi("/account/payment-method/complete", "POST");
    completionPending.current = false;
    setParams({ billing: "1" }, { replace: true });
    await load();
    setMessage(
      "Payment method updated. Future subscription payments will use this card.",
    );
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void run(async () => {
      if (completionPending.current) await complete();
      else await load();
    });
  }, []);
  async function updatePayment() {
    const result = await accountApi<CheckoutSession | { complete: true }>(
      "/account/payment-method",
      "POST",
    );
    if ("complete" in result) await complete();
    else setSetup(result);
  }
  async function renewal(cancel: boolean) {
    await accountApi("/account/renewal", "POST", { cancelAtPeriodEnd: cancel });
    await load();
    setConfirmCancel(false);
    setMessage(
      cancel
        ? "Renewal cancelled. Access continues until the end of your billing period."
        : "Your subscription will renew automatically.",
    );
  }
  if (setup)
    return (
      <AccountCheckout
        session={setup}
        title="Update payment method."
        backLabel="Back to Billing"
        onBack={() => setSetup(null)}
        onComplete={() => void run(complete)}
      />
    );
  return (
    <section className="wrap first-section billing-management">
      <header className="billing-heading">
        <h1>Billing.</h1>
        <Button variant="ghost" onClick={onBack}>
          Back to Account
        </Button>
      </header>
      {error && (
        <div role="alert">
          <p>{error}</p>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                if (completionPending.current) await complete();
                else await load();
              })
            }
          >
            Try Again
          </Button>
        </div>
      )}
      {message && <p role="status">{message}</p>}
      {!data ? (
        !error && <p role="status">Loading billing…</p>
      ) : (
        <>
          <div className="billing-summary">
            <section>
              <h2>Your subscription</h2>
              <p>
                {data.price?.amount != null
                  ? `${money(data.price.amount, data.price.currency)} / ${data.price.interval}`
                  : data.status.replaceAll("_", " ")}
              </p>
              <p>
                {data.status.replaceAll("_", " ")}
                {data.periodEnd &&
                  ` · ${data.cancelAtPeriodEnd ? "Ends" : "Current period ends"} ${new Date(data.periodEnd).toLocaleDateString()}`}
              </p>
              {["active", "trialing", "past_due"].includes(data.status) &&
                (data.cancelAtPeriodEnd ? (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void run(() => renewal(false))}
                  >
                    Resume Renewal
                  </Button>
                ) : confirmCancel ? (
                  <div className="billing-confirm">
                    <p>
                      Cancel renewal? You’ll keep access until the end of this
                      billing period. You won’t be charged for another period.
                    </p>
                    <div className="account-actions">
                      <Button
                        disabled={busy}
                        onClick={() => void run(() => renewal(true))}
                      >
                        Confirm Cancellation
                      </Button>
                      <Button
                        variant="ghost"
                        disabled={busy}
                        onClick={() => setConfirmCancel(false)}
                      >
                        Keep Subscription
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => setConfirmCancel(true)}
                  >
                    Cancel Renewal
                  </Button>
                ))}
            </section>
            <section>
              <h2>Payment method</h2>
              {data.paymentMethod ? (
                <>
                  <p>
                    {data.paymentMethod.brand.toUpperCase()} ending in{" "}
                    {data.paymentMethod.last4}
                  </p>
                  <p>
                    Expires {data.paymentMethod.expMonth}/
                    {data.paymentMethod.expYear}
                  </p>
                </>
              ) : (
                <p>No default card saved.</p>
              )}
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void run(updatePayment)}
              >
                Update Payment Method
              </Button>
            </section>
          </div>
          <section className="billing-invoices">
            <h2>Invoices</h2>
            {data.invoices.length ? (
              <div className="billing-table">
                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Invoice</th>
                      <th>Amount</th>
                      <th>Status</th>
                      <th>
                        <span className="sr-only">Download</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.invoices.map((i) => (
                      <tr key={i.id}>
                        <td>
                          {new Date(i.created * 1000).toLocaleDateString()}
                        </td>
                        <td>{i.number || "Invoice"}</td>
                        <td>{money(i.amount, i.currency)}</td>
                        <td>{i.status.replaceAll("_", " ")}</td>
                        <td>
                          {invoiceUrl(i.pdf) && (
                            <a
                              href={invoiceUrl(i.pdf)}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Download Invoice ${i.number || ""}`}
                            >
                              Download PDF
                            </a>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p>No invoices yet.</p>
            )}
            <p className="muted">Showing your latest 12 invoices.</p>
          </section>
        </>
      )}
    </section>
  );
}

// @forge:code
// id: manage_account_billing
// name: Manage Account Billing
// description: Display invoices and payment details, update renewal and complete payment-method
//   setup through authenticated endpoints.
// component: component:commercial_billing_ui
// @forge:end
