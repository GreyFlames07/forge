import "dotenv/config";
import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";

if (!process.env.STRIPE_SECRET_KEY?.startsWith("sk_test_"))
  throw new Error("Local webhook forwarding requires Stripe test mode.");
const env = { ...process.env, STRIPE_API_KEY: process.env.STRIPE_SECRET_KEY };
let signingSecret;
try {
  signingSecret = execFileSync("stripe", ["listen", "--print-secret"], {
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 20000,
  }).trim();
} catch {
  throw new Error(
    "Install the Stripe CLI and check the configured test API key.",
  );
}
if (
  !/^whsec_[A-Za-z0-9]+$/.test(signingSecret) ||
  signingSecret !== process.env.STRIPE_WEBHOOK_SECRET
)
  throw new Error(
    "The local listener secret does not match .env. Update STRIPE_WEBHOOK_SECRET privately and restart the API.",
  );
const child = spawn(
  "stripe",
  [
    "listen",
    "--forward-to",
    "http://127.0.0.1:4175/api/stripe/webhook",
    "--events",
    "customer.subscription.created,customer.subscription.updated,customer.subscription.deleted,invoice.paid,invoice.payment_failed,invoice.finalized,checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed",
  ],
  { env, stdio: ["ignore", "pipe", "pipe"] },
);
for (const stream of [child.stdout, child.stderr])
  createInterface({ input: stream }).on("line", (line) => {
    console.log(
      line
        .replaceAll(signingSecret, "[redacted]")
        .replace(/(?:whsec_|[sr]k_(?:test|live)_)[A-Za-z0-9]+/g, "[redacted]"),
    );
  });
child.on("error", () => {
  console.error("Stripe listener could not start.");
  process.exitCode = 1;
});
child.on("exit", (code) => {
  process.exitCode = code ?? 0;
});
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => child.kill(signal));

// @forge:code
// id: commercial_dev_webhooks
// name: Commercial Dev Webhooks
// description: Require Stripe test mode, verify the private listener secret and forward selected
//   events while redacting secrets.
// component: component:repository_release_tools
// @forge:end
