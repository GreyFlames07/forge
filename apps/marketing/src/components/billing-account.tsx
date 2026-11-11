import { BillingManagement } from "./billing-management";
import { AccountCheckout, type CheckoutSession } from "./embedded-checkout";
import { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useIdentity } from "./accounts";
import {
  accountApi,
  configuredAuth,
  loadPlans,
  formatPrice,
  type Plan,
} from "@/lib/accounts";
import { Button } from "./ui/button";
import { Tabs, TabsList, TabsTrigger } from "./ui/tabs";
import { Link } from "./navigation";

type Subscription = {
  subscription_status: string;
  checkout_cycle?: string | null;
  cancel_at_period_end: boolean;
  current_period_end: string | null;
};
type Account = {
  organization?: { id: string; name: string };
  subscription: Subscription | null;
};
export function BillingAccount() {
  const { session, loading } = useIdentity();
  const [params] = useSearchParams();
  const [checkout, setCheckout] = useState<CheckoutSession | null>(null);
  const navigate = useNavigate();
  const [data, setData] = useState<Account | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [cycle, setCycle] = useState(
    params.get("cycle") === "annual" ? "annual" : "monthly",
  );
  const [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const refreshed = useRef(false);
  async function reload() {
    setData(await accountApi<Account>("/account"));
  }
  async function run(work: () => Promise<void>) {
    setPending(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  useEffect(() => {
    if (session)
      void run(async () => {
        await reload();
        setPlans(await loadPlans());
      });
  }, [session?.user.id]);
  const current = data?.subscription;
  const active = current?.subscription_status === "active";
  const canSubscribe =
    !current ||
    ["none", "canceled", "incomplete_expired"].includes(
      current.subscription_status,
    );
  const plan = plans.find((p) => p.cycle === cycle);
  async function refresh() {
    await accountApi("/account/refresh", "POST");
    await reload();
  }
  useEffect(() => {
    if (data && params.get("checkout") === "returned" && !refreshed.current) {
      refreshed.current = true;
      void run(refresh);
    }
  }, [data, params]);
  async function buy() {
    if (current?.checkout_cycle && current.checkout_cycle !== cycle) {
      await accountApi("/account/checkout", "POST", {
        cycle: current.checkout_cycle,
        uiMode: "embedded",
      });
      await accountApi("/account/cancel-checkout", "POST");
    }
    await reload();
    setCheckout(
      await accountApi<CheckoutSession>("/account/checkout", "POST", {
        cycle,
        uiMode: "embedded",
      }),
    );
  }
  if (loading || (session && !data && !error))
    return (
      <section className="wrap auth-page">
        <p role="status">Loading your account…</p>
      </section>
    );
  if (!session)
    return (
      <section className="wrap auth-page">
        <div>
          <h1>Sign in to continue.</h1>
          <Button asChild>
            <Link to="/sign-in">Sign In</Link>
          </Button>
        </div>
      </section>
    );
  if (params.get("billing") === "1")
    return (
      <BillingManagement
        onBack={() => {
          navigate("/account");
          void run(reload);
        }}
      />
    );
  if (checkout)
    return (
      <AccountCheckout
        session={checkout}
        onBack={() => {
          setCheckout(null);
          void run(reload);
        }}
        onComplete={() => {
          setCheckout(null);
          navigate("/account?checkout=returned");
          void run(refresh);
        }}
      />
    );
  return (
    <section className="wrap first-section repository-account account-overview">
      <header className="account-overview-heading">
        <div className="repository-intro">
          <h1>
            {data?.organization?.name ||
              (active ? "Your Forge account." : "Forge, wherever you build.")}
          </h1>
          <p>
            One subscription per organisation. Your code and
            infrastructure stay with you.
          </p>
        </div>
        <div className="account-signout">
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() =>
              void run(async () => {
                const r = await configuredAuth().auth.signOut();
                if (r.error) throw r.error;
              })
            }
          >
            Sign Out
          </Button>
        </div>
      </header>
      <section className="account-workspace-panel">
        <h2>Projects and team access</h2>
        <p>Manage your workspaces, projects, members and invitations.</p>
        <div className="account-actions account-workspace-navigation">
          <Button variant="outline" asChild>
            <Link to="/workspaces">Workspaces, Projects and Team Access</Link>
          </Button>
        </div>
      </section>
      <div className="repository-content">
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {!data ? (
          <Button disabled={pending} onClick={() => void run(reload)}>
            Try Again
          </Button>
        ) : (
          <>
            {params.get("checkout") === "cancelled" && (
              <p role="status">
                Checkout was cancelled. You can continue when you’re ready.
              </p>
            )}
            {params.get("checkout") === "returned" && !active && (
              <p role="status">
                {pending
                  ? "Confirming your payment…"
                  : "Payment is not confirmed yet. Refresh payment status to check again."}
              </p>
            )}
            {canSubscribe ? (
              <>
                <div className="subscription-choice">
                  <Tabs value={cycle} onValueChange={setCycle}>
                    <TabsList aria-label="Billing cycle">
                      <TabsTrigger value="monthly">Monthly</TabsTrigger>
                      <TabsTrigger value="annual">Annually</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  <p className="subscription-price">
                    {plan
                      ? `${formatPrice(plan)} / ${cycle === "annual" ? "year" : "month"}`
                      : "Loading pricing…"}
                  </p>
                </div>
                <div className="account-panel">
                  <h2>Your Forge subscription</h2>
                  <p>Choose your billing cycle and continue to checkout.</p>
                  <Button
                    disabled={pending || !plan}
                    onClick={() => void run(buy)}
                  >
                    {pending ? "Opening Checkout…" : "Continue to Checkout"}
                  </Button>
                </div>
              </>
            ) : (
              <div className="account-panel">
                <h2>
                  {active
                    ? "Subscription active"
                    : "Subscription needs attention"}
                </h2>
                <p>
                  {active
                    ? "Your subscription is active. Sign in with forge login to connect your CLI."
                    : "Open billing to review your payment details and subscription status."}
                </p>
                {current?.cancel_at_period_end && (
                  <p>
                    Renewal cancelled. Access continues{" "}
                    {current.current_period_end
                      ? `until ${new Date(current.current_period_end).toLocaleDateString()}`
                      : "until the end of your billing period"}
                    .
                  </p>
                )}
              </div>
            )}
            {current && (
              <div className="account-actions">
                <Button
                  variant="outline"
                  disabled={pending}
                  onClick={() => void run(refresh)}
                >
                  Refresh Payment Status
                </Button>
                {!canSubscribe && (
                  <Button
                    disabled={pending}
                    onClick={() => navigate("/account?billing=1")}
                  >
                    Manage Billing
                  </Button>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

// @forge:component
// id: commercial_billing_ui
// name: Commercial Billing Ui
// description: Display authoritative account billing and embed Stripe checkout and payment-method
//   collection.
// container: container:commercial_browser
// responsibilities:
// - Display authoritative account billing and embed Stripe checkout and payment-method collection.
// @forge:end

// @forge:code
// id: render_billing_account
// name: Render Billing Account
// description: Load the subscription, create or cancel checkout and refresh provider state after
//   the return journey.
// component: component:commercial_billing_ui
// @forge:end
