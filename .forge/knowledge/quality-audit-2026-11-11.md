---
id: quality_requirements_audit
name: Correctness requirements and repository audit
kind: explanation
relates_to:
- system:forge_model
- container:commercial_browser
- container:commercial_api
- container:dashboard_backend
- container:dashboard_browser
- container:workbench_cli
---
# Correctness audit — 11 November 2026

## Result and scope

The refined checklist is now maintained as observable requirements in the canonical
specialist skills. Idempotency is explicit in architect, build, security, test,
devops and review (and routed by forge). This audit applied those requirements to
the repository's product surfaces, supporting code and retained archive. It does
**not** certify complete production or legal compliance. Gaps below remain open.

Work is on `codex/quality-requirements-audit`, derived from a checkout containing
substantial pre-existing staged/unstaged/untracked work. No commit, deployment,
production mutation, live payment, message delivery or global-skill installation
was performed. This is author self-review, not independent verification. Other work continued
changing this shared checkout during the audit (including CLI work dispatch and
branch-cache code/tests). Results below are point-in-time runs; they do not certify
subsequent concurrent edits. The local final-source manifest records the end-of-audit
state, not a fabricated hash of earlier test runs.

Canonical source: `skills/`. Distribution installs references into customer agent
folders; it does not automatically update the developer's global skill copies.

## Concrete changes

- Added scoped requirements and evidence routing to eight canonical skill entrypoints;
  extended interface, security and performance references and added motion,
  reliability/idempotency, recovery, product-obligation and evidence references.
- Expanded terms/privacy under `apps/marketing/src/lib/legal.ts`, using the user's
  assumed Forge Software Services Pty Ltd name. Corrected per-project licence copy,
  described actual providers/data/cache boundaries and disclosed unresolved policies.
  Email signup metadata now identifies the draft version. This is not durable legal
  acceptance enforcement across all identity methods.
- Removed the mock support submission and false receipt. The support page clearly
  states that no channel is configured and collects no messages.
- Separated pricing status typography from price typography, made the pricing grid
  shrinkable and rejected malformed plan responses before rendering.
- Fixed React Flow deployment cards disappearing after rerender: fixed node sizes
  now exist in node metadata, not only CSS. Existing failed-refresh/reload browser
  assertions pass without weakening them.
- Hardened hosted static assets against hidden-file access and symlinks outside the
  asset root, with framing headers and controlled malformed-path rejection. The
  new HTTP regression failed before the fix (private file returned 200), then passed.
- Repaired stale test imports after the existing deployment-evidence/cache moves.
  Branch tests now model Git trees/blobs, isolate persistent caches, verify cache
  hits still check caller access, and verify rollback and temporary-source cleanup.
- Added an actual signed OAuth mismatch/expiry regression, including the exact expiry
  boundary. It failed before correcting the boundary comparison and now passes;
  the existing unmapped criterion has a real negative test.
- Added marketing browser regression tests and CI for isolated database tests,
  builds and phone/tablet/desktop checks. Updated deployment/privacy documentation
  to disclose the existing persistent private branch cache.

## Repository surfaces and evidence limits

| Surface | Inspection / evidence | Limit |
|---|---|---|
| `packages/model`, examples | Safe parsing/path boundaries, model/self-model tests, lint/types, example crawls, build and clean-wheel checks | Model validity is not application correctness |
| `packages/cli` | Credentials, local HTTP boundary, execution/store/idempotency; full CLI checks and distribution portability | Local locks are not distributed transaction guarantees |
| `apps/marketing` | Public pages, identity/billing/workspace/seat routes, SQL roles, inbox/reconciliation; disposable Postgres and browser suites | Stripe/Supabase providers are substituted; authenticated real-device/production journeys not established |
| `apps/dashboard` | Rendering/refresh, GitHub read/cache, static server/auth boundary; unit, HTTP, Python and browser suites | No live GitHub deployment penetration test or screen-reader verification |
| `scripts`, `.github`, `contracts`, `recipes`, `deploy` | Target/retry/documentation inspection, deployment-tracking tests, new marketing CI | Recipes/docs are not proof of operational backups, DNS or production infrastructure |
| `skills` | Entry points/reference routing, validators and real installation/link-preservation tests | Skill text guides agents; it does not enforce runtime controls |
| `legacy/v3` | Retained full legacy-check and source pattern inventory | Preserved compatibility, not retroactive certification under V4 requirements; vendored submodule internals excluded |
| Supporting docs/model | Fresh crawl, source-owned legal/test annotations and updated boundary docs | Dirty-source review acknowledgements are not fabricated |

## Verification

Evidence logs and browser images are kept locally under `.forge/local/quality-audit-2026-11-11/` (ignored, not published).

| Check | Result |
|---|---|
| `make model-check` | Initial 225 tests passed with lint/types/examples/build/clean wheel. Later full run had 224 pass and one self-model failure from a concurrently added unannotated cache test; its annotation was added and the self-model check passed after completing required annotation fields on concurrently added tests |
| `make cli-check` | 306 tests passed; lint/types, assets, package and clean-wheel onboarding passed |
| `make dashboard-check` | 136 browser-component/unit tests, 1 original HTTP test, 19 Python tests and 79 Chromium checks passed; 1 expected reduced-motion-only skip |
| Subsequent dashboard unit run | 139 tests passed across 34 files, including the OAuth regression and concurrent additions present at execution |
| Subsequent hosted boundary regression | 2 HTTP tests passed; new negative control failed before hardening; server bundle builds |
| Additional Python suites | 37 passed across dashboard backend/cache/export and deployment tracking after stale test adapters corrected |
| Marketing disposable-Postgres suite | 175 tests passed; identity/payment services are controlled substitutes |
| Marketing browser regressions | 18 passed across phone/light, tablet/dark/reduced motion and desktop/light; loading, malformed pricing, legal navigation and truthful support |
| Marketing layout sweep | 66 route/theme/viewport combinations; no horizontal overflow with valid API fixtures; static legal/support screenshots inspected |
| OAuth boundary | 7 targeted tests passed, including new mismatch/exact-expiry/expired rejection with no provider exchange |
| Canonical skill validators | Eight entrypoints valid; portable installation/reference tests pass |
| npm production audit | Zero reported vulnerabilities in both app dependency trees at audit time |
| Retained `make legacy-check` | 55 tests and legacy packaging/onboarding checks passed; not product-model coverage |

The first exploratory browser harness returned an invalid plan envelope and was
corrected to the actual API contract. That exposed a real rendering robustness bug;
malformed responses are now explicit negative regression cases. The final layout
sweep uses a valid empty-plan response. Vite bundle-size warnings remain; they are
not a measured user-facing performance regression or a performance budget.

## Open launch and operational requirements

1. Confirm incorporation, registration details, governing jurisdiction and a real
   support/privacy contact. The user authorised an assumed name, not invented facts.
2. Set refund, retention/deletion, complaint and account export policies and implement
   the resulting workflows. Review terms/privacy against actual activities and
   applicable law, including acceptance recording for all sign-in methods.
3. Establish production backup/recovery targets and perform an isolated populated
   database restore with role, membership, billing and idempotency verification.
4. Verify actual identity-provider configuration, anti-abuse/email settings, secrets,
   deployment origin/TLS/headers, DNS ownership, webhook delivery and provider recovery.
5. Agree meaningful performance budgets and exercise representative concurrent load,
   saturation and recovery. Existing local tests do not establish capacity.
6. Complete real mobile-keyboard, text scaling, contrast and assistive-technology
   checks for critical authenticated journeys. Desktop emulation is insufficient.

## Requirement-by-requirement disposition

Each row points to the single canonical requirement definition. “Local” describes
only the exercised cases; “partial” explicitly retains gaps across the rest of the
system. Numerical visual preferences have not been converted into arbitrary gates.

| Requirement | Owner | Disposition / evidence boundary |
|---|---|---|
| [UI01](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI02](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI03](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI04](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI05](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI06](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI07](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI08](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Verified locally for 66 marketing page/theme/viewport combinations and dashboard browser cases; pricing status overflow corrected. This does not cover every possible translation/content length. |
| [UI09](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI10](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI11](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI12](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UI13](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UX01](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Unverified: desktop Chromium emulation is not a real on-screen mobile keyboard. |
| [UX02](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UX03](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Unverified full text-scaling/zoom matrix; browser widths alone do not establish it. |
| [UX04](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UX05](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UX06](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UX07](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: pricing unavailable, empty model and signed-out account states covered by browser/component suites. |
| [UX08](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: malformed pricing now recovers with an actionable message; hosted malformed asset paths return a bounded error. Other provider error copy needs broader review. |
| [UX09](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Verified locally for pricing loading/failure and dashboard refresh retention; not every long-running operation. |
| [UX10](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Local duplicate/concurrent checkout, seat, project and CLI tests pass. No live charge was made. |
| [UX11](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: theme and environment reload tests pass; cross-device preference guarantees are not defined. |
| [UX12](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Fixed: unsent support no longer reports success; deployment cards survive failed refresh; malformed pricing cannot crash rendering. |
| [UX13](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [UX14](../../skills/forge-architect/references/interface-quality.md) | `forge-architect` | Partial: visual/interaction source review and browser evidence; assistive technology, real mobile keyboard and formal contrast/zoom coverage remain open. |
| [M01](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M02](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M03](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M04](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M05](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M06](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M07](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M08](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M09](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [M10](../../skills/forge-build/references/motion.md) | `forge-build` | Partial: reduced-motion and diagram/browser checks; not every interrupt, gesture or animation state has been exercised. |
| [R01](../../skills/forge-build/references/reliability.md) | `forge-build` | Local representative CLI/commercial tests pass; concurrent new dispatch code is not covered by the earlier full CLI run, and production provider/recovery remains unverified. |
| [R02](../../skills/forge-build/references/reliability.md) | `forge-build` | Local representative CLI/commercial tests pass; concurrent new dispatch code is not covered by the earlier full CLI run, and production provider/recovery remains unverified. |
| [R03](../../skills/forge-build/references/reliability.md) | `forge-build` | Local representative CLI/commercial tests pass; concurrent new dispatch code is not covered by the earlier full CLI run, and production provider/recovery remains unverified. |
| [R04](../../skills/forge-build/references/reliability.md) | `forge-build` | Local idempotency: real PostgreSQL checkout/project/seat/event tests and SQLite concurrent reservation tests pass; Stripe/Supabase calls are substitutes. |
| [R05](../../skills/forge-build/references/reliability.md) | `forge-build` | Local payload conflicts, concurrent duplicates and ambiguous seat/checkout recovery covered; live provider expiry/restart semantics remain unverified. |
| [R06](../../skills/forge-build/references/reliability.md) | `forge-build` | Local representative CLI/commercial tests pass; concurrent new dispatch code is not covered by the earlier full CLI run, and production provider/recovery remains unverified. |
| [PAY01](../../skills/forge-build/references/reliability.md) | `forge-build` | Local representative CLI/commercial tests pass; concurrent new dispatch code is not covered by the earlier full CLI run, and production provider/recovery remains unverified. |
| [PAY02](../../skills/forge-build/references/reliability.md) | `forge-build` | Local representative CLI/commercial tests pass; concurrent new dispatch code is not covered by the earlier full CLI run, and production provider/recovery remains unverified. |
| [PAY03](../../skills/forge-build/references/reliability.md) | `forge-build` | Local representative CLI/commercial tests pass; concurrent new dispatch code is not covered by the earlier full CLI run, and production provider/recovery remains unverified. |
| [PAY04](../../skills/forge-build/references/reliability.md) | `forge-build` | Open: no refund workflow/policy or refund integration evidence established; the draft does not invent a discretionary refund guarantee. |
| [PERF01](../../skills/forge-test/references/performance.md) | `forge-test` | Unverified capacity: no agreed workload/SLO or representative load/recovery measurements. Local large-model and cache tests are not capacity evidence. |
| [PERF02](../../skills/forge-test/references/performance.md) | `forge-test` | Unverified capacity: no agreed workload/SLO or representative load/recovery measurements. Local large-model and cache tests are not capacity evidence. |
| [PERF03](../../skills/forge-test/references/performance.md) | `forge-test` | Unverified capacity: no agreed workload/SLO or representative load/recovery measurements. Local large-model and cache tests are not capacity evidence. |
| [PERF04](../../skills/forge-test/references/performance.md) | `forge-test` | Unverified capacity: no agreed workload/SLO or representative load/recovery measurements. Local large-model and cache tests are not capacity evidence. |
| [SEC01](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC02](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC03](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC04](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC05](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC06](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC07](../../skills/forge-security/references/security.md) | `forge-security` | Not applicable to a password-reset route in the current passwordless commercial UI; OAuth/OTP redirects still require provider configuration review. |
| [SEC08](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC09](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC10](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC11](../../skills/forge-security/references/security.md) | `forge-security` | Partial: GitHub allowlisted redirect tests pass. Local monitoring intentionally accesses authorised local targets; this is not an unrestricted public URL fetcher. |
| [SEC12](../../skills/forge-security/references/security.md) | `forge-security` | Fixed/verified locally: hosted assets reject hidden paths and outside-root symlinks; model archive/path negative tests pass. |
| [SEC13](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC14](../../skills/forge-security/references/security.md) | `forge-security` | Fixed/verified locally: hosted static responses deny framing; commercial API already applies CSP/security headers. Public ingress remains unverified. |
| [SEC15](../../skills/forge-security/references/security.md) | `forge-security` | Partial: both npm production dependency audits reported zero advisories. Python, archived/vendored dependencies and complete supply-chain provenance not certified. |
| [SEC16](../../skills/forge-security/references/security.md) | `forge-security` | Partial: bounded credential-pattern scan of nonignored source found no candidates; frontend publishable-key guard tests pass. Ignored secrets and deployed secret stores intentionally not printed or audited. |
| [SEC17](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC18](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC19](../../skills/forge-security/references/security.md) | `forge-security` | Local webhook signature/mode rejection and durable inbox deduplication pass; real Stripe delivery remains unverified. |
| [SEC20](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [SEC21](../../skills/forge-security/references/security.md) | `forge-security` | Partial: source enforcement and local negative tests; provider settings and deployed enforcement remain unverified. |
| [OPS01](../../skills/forge-devops/references/recovery-readiness.md) | `forge-devops` | Unverified operational readiness: deployment target/configuration and recovery evidence are not established. |
| [OPS02](../../skills/forge-devops/references/recovery-readiness.md) | `forge-devops` | Unverified operational readiness: deployment target/configuration and recovery evidence are not established. |
| [OPS03](../../skills/forge-devops/references/recovery-readiness.md) | `forge-devops` | Unverified operational readiness: deployment target/configuration and recovery evidence are not established. |
| [OPS04](../../skills/forge-devops/references/recovery-readiness.md) | `forge-devops` | Local hardening verified for hidden files/symlink containment. Production artifact, source-map and hosting inspection remain open. |
| [OPS05](../../skills/forge-devops/references/recovery-readiness.md) | `forge-devops` | Not executed: no live charges or refunds authorised; deployment runbook records required procedure. |
| [OPS06](../../skills/forge-devops/references/recovery-readiness.md) | `forge-devops` | Partial: CLI local reservation/idempotency and operation boundaries tested; distributed provider retries and production recovery unverified. |
| [BIZ01](../../skills/forge-business/references/product-obligations.md) | `forge-business` | Partial: local product-copy review; illustrative diagrams remain examples and no live customer or certification claim was added. |
| [BIZ02](../../skills/forge-business/references/product-obligations.md) | `forge-business` | Draft corrected from per-project to account/workspace-seat terms, with mandatory-rights reservation. Assumed entity explicitly not confirmed. |
| [BIZ03](../../skills/forge-business/references/product-obligations.md) | `forge-business` | Draft expanded to actual identity/payment/workspace/CLI data and private branch-cache retention; provider regions and complete retention policy remain open. |
| [BIZ04](../../skills/forge-business/references/product-obligations.md) | `forge-business` | Partial draft: operator name assumed by user; entity/contact/jurisdiction, retention, refund and legal review remain open. |
| [BIZ05](../../skills/forge-business/references/product-obligations.md) | `forge-business` | Open launch requirement: no verified contact, automated account deletion/export or complete retention policy. Support no longer pretends to deliver requests. |
| [DEL01](../../skills/forge-review/references/quality-evidence.md) | `forge-review` | Applied in this self-review; source is dirty and evidence is scoped, not an independent release certification. |
| [DEL02](../../skills/forge-review/references/quality-evidence.md) | `forge-review` | Applied in this self-review; source is dirty and evidence is scoped, not an independent release certification. |
| [DEL03](../../skills/forge-review/references/quality-evidence.md) | `forge-review` | Applied in this self-review; source is dirty and evidence is scoped, not an independent release certification. |
| [DEL04](../../skills/forge-review/references/quality-evidence.md) | `forge-review` | Applied in this self-review; source is dirty and evidence is scoped, not an independent release certification. |
| [DEL05](../../skills/forge-review/references/quality-evidence.md) | `forge-review` | Applied in this self-review; source is dirty and evidence is scoped, not an independent release certification. |
| [DEL06](../../skills/forge-review/references/quality-evidence.md) | `forge-review` | Applied in this self-review; source is dirty and evidence is scoped, not an independent release certification. |
| [DEL07](../../skills/forge-review/references/quality-evidence.md) | `forge-review` | Applied in this self-review; source is dirty and evidence is scoped, not an independent release certification. |

## Current primary guidance consulted

Reviewed 11 November 2026. These support applicable control/policy design, not a
claim of certification: [Stripe idempotent requests](https://docs.stripe.com/api/idempotent_requests),
[Stripe webhooks](https://docs.stripe.com/webhooks),
[OWASP webhook security](https://cheatsheetseries.owasp.org/cheatsheets/Webhook_Security_Cheat_Sheet.html),
[OAIC privacy-policy guidance](https://www.oaic.gov.au/__data/assets/pdf_file/0021/1992/how-to-develop-an-app-privacy-policy-poster.pdf),
and [ACCC consumer remedies](https://www.accc.gov.au/consumers/problem-with-a-product-or-service-you-bought/repair-replace-refund-cancel).

Final model crawl: zero errors and zero warnings after adding the actual OAuth negative test and completing newly introduced test annotation fields. Informational freshness/coverage findings remain; no clean-baseline review acknowledgement is fabricated.
