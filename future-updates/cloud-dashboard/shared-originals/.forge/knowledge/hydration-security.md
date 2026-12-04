---
id: hydration_security
name: Hydrated trust boundaries
kind: explanation
relates_to:
- container:commercial_api
- container:workbench_cli
- container:dashboard_backend
---
# Source-based security self-review

This maps inspected enforcement to model boundaries. It is a hydration self-review, not an independent security assessment or live penetration test.

| Boundary | Observed enforcement | Evidence |
| --- | --- | --- |
| Customer model input | Bounded safe YAML, contained paths, no source imports or remote schema fetch | `packages/model/src/forge_model/source.py`, `extract.py`, `schema.py` |
| Local model preview | Fixed server-selected root, GET only, bounded previews from model locations | `apps/dashboard/server/model-plugin.ts`, `packages/cli/src/forge_cli/dashboard.py` |
| GitHub viewer | Signed expiring state cookie, PKCE, fixed origin and popup channel; memory-only token; bounded branch-archive compilation and source-provenance checks | `apps/dashboard/auth/worker.ts`, `src/github-session.ts`, `src/snapshot-provider.ts` |
| Commercial HTTP | Verified Supabase user or scoped CLI/installation identity, request origin and size checks, per-user mutation limits | `apps/marketing/server/app.ts` |
| Tenant access | Explicit workspace/project checks; invitation issuer/expiry/capacity enforcement | `apps/marketing/server/workspaces.ts` |
| Payments | Explicit owner action, durable request IDs, signed webhook inbox, customer locks and authoritative reconciliation | `apps/marketing/server/seats.ts`, `app.ts`, `billing.ts` |
| Database | Verified TLS, nonprivileged runtime role checks, private schema/RLS and separate migration credential | `apps/marketing/server/database.ts`, `database-security.ts`, `migrations/` |
| CLI credentials | OS keyring without plaintext fallback, pinned EdDSA issuer/audience/time checks, revocable refresh/session state | `packages/cli/src/forge_cli/services.py`, `apps/marketing/server/cli-identity.ts` |
| Script execution | Exact source/script identity, approval binding for protected mutations, local locks, bounded child processes, result identity checks | `packages/cli/src/forge_cli/execution.py`, `store.py` |

Unverified deployment obligations: actual provider App registration and permissions, origin/secret configuration, TLS certificates, production database role/grants, operational key rotation and recovery, provider webhooks, and live OS keychain. Configuration and tests are evidence of mechanisms, not proof that a deployed environment is configured correctly. The model does not invent sensitive values or publish any credentials.
