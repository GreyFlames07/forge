import { useState } from "react";
import { Link } from "./navigation";
import { useIdentity } from "./accounts";
import { accountApi } from "@/lib/accounts";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Check, ShieldCheck } from "lucide-react";

export function CliAuthorizePage() {
  const { session, loading } = useIdentity();
  const [code, setCode] = useState(""),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [complete, setComplete] = useState<"approve" | "deny" | null>(null);
  async function decide(decision: "approve" | "deny") {
    setBusy(true);
    setMessage("");
    try {
      await accountApi("/cli/approve", "POST", {
        userCode: code.trim().toUpperCase(),
        decision,
      });
      setComplete(decision);
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  if (loading)
    return (
      <section className="wrap cli-approval-page">
        <p role="status">Loading your account…</p>
      </section>
    );
  return (
    <section className="wrap cli-approval-page">
      <header className="cli-approval-intro">
        <h1>Connect your CLI.</h1>
        <p>Connect the Forge CLI to your account on this device.</p>
        <div className="cli-approval-guidance">
          <ShieldCheck aria-hidden="true" />
          <p>
            Only approve a code from a <code>forge login</code> request you
            started.
          </p>
        </div>
      </header>
      <div className="cli-approval-card">
        {complete ? (
          <div className="cli-approval-result">
            <Check aria-hidden="true" />
            <h2>
              {complete === "approve"
                ? "Your CLI is connected."
                : "Request denied."}
            </h2>
            <p role="status">
              {complete === "approve"
                ? "CLI approved. Return to your terminal."
                : "No access was granted. You can start a new login from your terminal."}
            </p>
            <Button variant="outline" asChild>
              <Link to="/account">Back to Account</Link>
            </Button>
          </div>
        ) : !session ? (
          <>
            <h2>Sign in to continue</h2>
            <p>Use the same account you use on the Forge website.</p>
            <Button asChild>
              <Link
                to="/sign-in"
                onClick={() =>
                  sessionStorage.setItem("forge.auth.return", "/cli/authorize")
                }
              >
                Sign In to Continue
              </Link>
            </Button>
          </>
        ) : (
          <>
            <h2>Authorise Forge CLI</h2>
            <div className="cli-approval-identity">
              <span>Signed in as</span>
              <strong>{session.user.email}</strong>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (/^[a-fA-F0-9]{12}$/.test(code.trim()))
                  void decide("approve");
              }}
            >
              <label className="workspace-field">
                Code from your terminal
                <Input
                  className="cli-code-input"
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="ABCDEF123456"
                  value={code}
                  maxLength={12}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  aria-describedby="cli-code-help"
                />
              </label>
              <p id="cli-code-help" className="workspace-help">
                Enter the 12-character code shown by Forge. Approval grants
                access to your account as you.
              </p>
              {message && (
                <p role="alert" className="workspace-feedback workspace-error">
                  {message}
                </p>
              )}
              <div className="cli-approval-actions">
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy || !/^[a-fA-F0-9]{12}$/.test(code.trim())}
                  onClick={() => void decide("deny")}
                >
                  Deny
                </Button>
                <Button
                  type="submit"
                  disabled={busy || !/^[a-fA-F0-9]{12}$/.test(code.trim())}
                >
                  {busy ? "Authorising…" : "Approve CLI"}
                </Button>
              </div>
            </form>
          </>
        )}
      </div>
    </section>
  );
}

// @forge:component
// id: cli_approval_ui
// name: CLI Account Authorization
// description: Approve or deny a CLI device login for the signed-in account.
// container: container:commercial_browser
// responsibilities:
// - Require explicit approval of the device code.
// @forge:end
// @forge:code
// id: approve_cli_browser
// name: Approve CLI in Browser
// description: Require explicit approval of the terminal code using the current website session.
// component: component:cli_approval_ui
// symbol: CliAuthorizePage
// @forge:end
