import { LEGAL_VERSION } from "@/lib/legal";
import { BillingAccount } from "./billing-account";
import { ProviderLogo } from "./provider-logo";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
  type FormEvent,
} from "react";
import type { Session } from "@supabase/supabase-js";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Link } from "./navigation";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Checkbox } from "./ui/checkbox";
import { Label } from "./ui/label";
import {
  loadSocialProviders,
  socialProviders,
  startSocialSignIn,
  completeSocialSignIn,
  type SocialProvider,
  authClient,
  configuredAuth,
} from "@/lib/accounts";

const IdentityContext = createContext<{
  session: Session | null;
  loading: boolean;
}>({ session: null, loading: true });
export const useIdentity = () => useContext(IdentityContext);
export function IdentityProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(Boolean(authClient));
  useEffect(() => {
    if (!authClient) return;
    // onAuthStateChange emits INITIAL_SESSION and refresh/sign-out events.
    const { data } = authClient.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <IdentityContext.Provider value={{ session, loading }}>
      {children}
    </IdentityContext.Provider>
  );
}
export function AuthPage({ signIn = false }: { signIn?: boolean }) {
  const [providers, setProviders] = useState<SocialProvider[]>([]);
  useEffect(() => {
    let active = true;
    loadSocialProviders()
      .then((value) => {
        if (active) setProviders(value);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  const [email, setEmail] = useState(""),
    [name, setName] = useState(""),
    [code, setCode] = useState("");
  const [consent, setConsent] = useState(false),
    [sent, setSent] = useState(false),
    [pending, setPending] = useState(false),
    [error, setError] = useState("");
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { session } = useIdentity();
  const cycle = params.get("cycle") === "annual" ? "annual" : "monthly";
  useEffect(() => {
    if (session) navigate(`/account?cycle=${cycle}`, { replace: true });
  }, [session, navigate, cycle]);
  async function socialSignIn(provider: SocialProvider) {
    if (!signIn && !consent) return;
    setError("");
    setPending(true);
    try {
      await startSocialSignIn(provider, cycle);
    } catch {
      setError("Unable to start sign-in. Please try again or use email.");
      setPending(false);
    }
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setPending(true);
    try {
      const auth = configuredAuth().auth;
      if (sent) {
        const result = await auth.verifyOtp({
          email: email.trim(),
          token: code.trim(),
          type: "email",
        });
        if (result.error) throw result.error;
        if (!result.data.session)
          throw new Error("Verification failed. Request a new code.");
        navigate(`/account?cycle=${cycle}`, { replace: true });
      } else {
        const result = await auth.signInWithOtp({
          email: email.trim(),
          options: {
            shouldCreateUser: !signIn,
            ...(!signIn
              ? {
                  data: {
                    full_name: name.trim(),
                    terms_version: LEGAL_VERSION,
                  },
                }
              : {}),
          },
        });
        if (result.error) throw result.error;
        setSent(true);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPending(false);
    }
  }
  return (
    <section className="wrap auth-page">
      <div>
        <h1>
          {signIn ? "Sign in to your account." : "Start with your account."}
        </h1>
        <p>
          {providers.length
            ? "Sign in with Google, GitHub or an email code."
            : "Sign in with a one-time email code."}
        </p>
      </div>
      <div className="auth-form">
        <h3>
          {sent
            ? "Check your email."
            : signIn
              ? "Sign in to Forge"
              : "Create an Account"}
        </h3>
        {!sent && !signIn && (
          <div className="check-row">
            <Checkbox
              id="account-consent"
              checked={consent}
              onCheckedChange={(checked) => setConsent(checked === true)}
            />
            <Label htmlFor="account-consent">
              I agree to the product terms and privacy notice.
            </Label>
          </div>
        )}
        {!sent && providers.length > 0 && (
          <div className="social-sign-in" aria-label="Other sign-in methods">
            {socialProviders
              .filter((provider) => providers.includes(provider.id))
              .map((provider) => (
                <Button
                  key={provider.id}
                  className={`provider-button provider-button-${provider.id}`}
                  type="button"
                  variant="outline"
                  disabled={pending || (!signIn && !consent)}
                  onClick={() => void socialSignIn(provider.id)}
                >
                  <ProviderLogo provider={provider.id} />
                  <span>Continue with {provider.label}</span>
                </Button>
              ))}
          </div>
        )}
        {!sent && providers.length > 0 && (
          <p className="auth-divider">Or use an email code</p>
        )}
        <form onSubmit={submit}>
          {sent ? (
            <>
              <p>
                Enter the sign-in code sent to <strong>{email}</strong>.
              </p>
              <div className="field">
                <Label htmlFor="code">Email code</Label>
                <Input
                  id="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  required
                  minLength={6}
                  maxLength={10}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
              </div>
            </>
          ) : (
            <>
              {!signIn && (
                <div className="field">
                  <Label htmlFor="name">Your name</Label>
                  <Input
                    id="name"
                    autoComplete="name"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
              )}
              <div className="field">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </>
          )}
          <Button type="submit" disabled={pending || (!signIn && !consent)}>
            {pending
              ? "Please Wait…"
              : sent
                ? "Verify Email"
                : "Continue with Email"}
          </Button>
        </form>
        {sent && (
          <Button
            variant="ghost"
            disabled={pending}
            onClick={() => {
              setSent(false);
              setCode("");
              setError("");
            }}
          >
            Use Another Email or Request a New Code
          </Button>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <p className="form-terms">
          Read the <Link to="/terms">Product Terms</Link> and{" "}
          <Link to="/privacy">Privacy Notice</Link>.
        </p>
        <p>
          <Link to={`${signIn ? "/sign-up" : "/sign-in"}?cycle=${cycle}`}>
            {signIn ? "Create an Account" : "Already Have an Account? Sign In"}
          </Link>
        </p>
      </div>
    </section>
  );
}
export function AuthCallback() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const code = params.get("code");
    const providerError =
      params.has("error") ||
      new URLSearchParams(window.location.hash.slice(1)).has("error");
    // Remove credentials and provider errors from browser history immediately.
    window.history.replaceState(window.history.state, "", "/auth/callback");
    if (!code || providerError) {
      setError(
        "Sign-in was cancelled or could not be completed. Please try again.",
      );
      return;
    }
    completeSocialSignIn(code)
      .then(() => {
        if (!active) return;
        const cycle =
          sessionStorage.getItem("forge.auth.cycle") === "annual"
            ? "annual"
            : "monthly";
        sessionStorage.removeItem("forge.auth.cycle");
        navigate(`/account?cycle=${cycle}`, { replace: true });
      })
      .catch(() => {
        if (active)
          setError("Sign-in could not be completed. Please try again.");
      });
    return () => {
      active = false;
    };
  }, [params, navigate]);
  return (
    <section className="wrap auth-page">
      <div>
        <h1>{error ? "Sign-in unsuccessful." : "Completing sign-in…"}</h1>
        {error ? (
          <>
            <p role="alert">{error}</p>
            <Link to="/sign-in">Back to Sign In</Link>
          </>
        ) : (
          <p role="status">Please wait while we verify your account.</p>
        )}
      </div>
    </section>
  );
}

export function AccountPage() {
  const { session } = useIdentity();
  const navigate = useNavigate();
  useEffect(() => {
    if (
      session &&
      sessionStorage.getItem("forge.auth.return") === "/cli/authorize"
    ) {
      sessionStorage.removeItem("forge.auth.return");
      navigate("/cli/authorize", { replace: true });
    }
  }, [session, navigate]);
  return <BillingAccount key={session?.user.id || "signed-out"} />;
}

// @forge:component
// id: commercial_auth_ui
// name: Commercial Auth Ui
// description: Maintain the Supabase browser session and handle email and enabled social-provider
//   sign-in callbacks.
// container: container:commercial_browser
// responsibilities:
// - Maintain the Supabase browser session and handle email and enabled social-provider sign-in callbacks.
// @forge:end

// @forge:code
// id: authenticate_website_user
// name: Authenticate Website User
// description: Subscribe to Supabase sessions, submit sign-in/signup and exchange social callbacks
//   before routing to the account.
// component: component:commercial_auth_ui
// @forge:end
