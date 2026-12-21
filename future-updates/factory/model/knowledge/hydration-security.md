---
id: hydration_security
name: Hydrated trust boundaries
kind: explanation
relates_to:
- container:commercial_api
- container:workbench_cli
---
# Source-based security self-review

This maps inspected enforcement to model boundaries. It is a hydration self-review, not an independent security assessment or live penetration test.

| Boundary | Observed enforcement | Evidence |
| --- | --- | --- |
| Customer model input | Bounded safe YAML, contained paths, no source imports or remote schema fetch | `packages/model/src/forge_model/source.py`, `extract.py`, `schema.py` |
| Local model preview | Fixed server-selected root, GET only, bounded previews from model locations | `apps/dashboard/server/model-plugin.ts`, `packages/cli/src/forge_cli/dashboard.py` |
| Deferred GitHub viewer | Hosted authorization and branch-viewer sources are deferred; they do not protect the current local dashboard | `future-updates/cloud-dashboard`, `deploy/dashboard/README.md` |
| Commercial HTTP | Verified Supabase user or scoped CLI/installation identity, request origin and size checks, per-user mutation limits | `apps/marketing/server/app.ts` |
| Account access | Verified account identity scopes billing and CLI installations | `apps/marketing/server/app.ts` and `apps/marketing/server/cli-identity.ts` |
| Payments | Explicit account-owner action, durable request IDs, signed webhook inbox, customer locks and authoritative reconciliation | `apps/marketing/server/app.ts`, `apps/marketing/server/billing.ts` |
| Database | Verified TLS, nonprivileged runtime role checks, private schema/RLS and separate migration credential | `apps/marketing/server/database.ts`, `database-security.ts`, `migrations/` |
| CLI credentials | OS keyring without plaintext fallback, pinned EdDSA issuer/audience/time checks, revocable refresh/session state | `packages/cli/src/forge_cli/services.py`, `apps/marketing/server/cli-identity.ts` |
| Script execution | Submission records source/script identity; local request locks, bounded child processes and result identity checks exist. Scripts execute with the invoking user's permissions; deployment approvals and permissions belong to native provider tools | `packages/cli/src/forge_cli/execution.py`, `packages/cli/src/forge_cli/store.py`, `contracts/execution/README.md` |

The runner is not a sandbox and does not enforce production approval tokens or
environment mutation locks. Native agent CLIs own their command/filesystem
permissions; repository/CI and deployment providers own review and deployment
approval. Configuration must establish those controls before relying on them.

The development audit reproduced a queued-script replacement executing under its
prior script hash and source changing during a successful test run. Submission
identity alone is not proof of immutable execution. execution.py now checks script
bytes before and after execution and test/maintenance source identity on both sides.
Rejecting regressions cover these reproduced races. Scripts still run with the user's
permissions: before/after fingerprints are not an adversarial execution sandbox.

Unverified deployment obligations: actual provider App registration and permissions, origin/secret configuration, TLS certificates, production database role/grants, operational key rotation and recovery, provider webhooks, and live OS keychain. Configuration and tests are evidence of mechanisms, not proof that a deployed environment is configured correctly. The model does not invent sensitive values or publish any credentials.
