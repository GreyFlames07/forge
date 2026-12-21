# Security prompts and common agent omissions

Select rows relevant to the system's exposure. For each material control identify the enforcement location and a negative verification case; unchecked or untested means unknown, not secure. Extend this reference with user-supplied threat cases without making every case mandatory for unrelated work.

| Area | Often missed | Useful verification |
|---|---|---|
| Authentication/session | Expiry, refresh rotation, revocation, device approval, logout and credential leakage | Expired/revoked credentials fail; replay does not restore access |
| Authorisation/tenancy | Object ownership, list/search/export paths, background jobs, role changes, project guests | Different actors/tenants cannot read or mutate each other's resources |
| Browser boundary | CSRF, redirect allowlists, cookie flags, CORS, XSS through generated content | Untrusted origin/input cannot perform privileged actions or execute markup |
| Inputs and execution | Shell interpolation, path traversal/symlinks, SSRF, unsafe deserialisation, file upload limits | Crafted input is rejected at the actual server/runner boundary |
| Data/storage | Constraint races, retention/deletion, backups, migration rollback, logs containing sensitive data | Concurrent attempts preserve invariants; deleted/restricted data stays inaccessible |
| APIs and abuse | Missing pagination/limits, enumeration, replay, rate limiting and expensive operations | Bounded resource use and consistent denied/not-found behaviour |
| Webhooks/payments | Forged signatures, duplicate/out-of-order events, stale entitlements, price/client trust | Authentic events reconcile idempotently; client values cannot grant access |
| Secrets/supply chain | Tokens in source/CLI args/artifacts, overprivileged CI, untrusted PR scripts, dependency provenance | No secret-bearing trusted jobs execute untrusted code; redacted artifacts remain usable |
| Operations | Fail-open configuration, public admin bootstrap, weak defaults, unchecked health, unknown runs | Missing prerequisites prevent unsafe execution; recovery preserves state and evidence |
| Agent/tool boundaries | Repository/prompt injection, untrusted tool output, accidental external data transmission | External text cannot expand authorised actions or expose credentials |

Use applicable standards/vendor guidance for precise controls when needed. Do not promise compliance from a checklist. Avoid adding custom cryptography or identity mechanisms where vetted platform primitives fit. Verify both source configuration and deployed enforcement before claiming infrastructure security.

## Research and enforcement review

For a substantive security review, identify the most relevant attack vectors from the actual medium, exposed entrypoints, identities, data, dependencies and deployment. A short ranked set (often around five) is useful, but do not fill a quota with irrelevant threats. Research current authoritative references for the relevant web/API/cloud/mobile/CLI/AI surface and provider-specific controls; include source/date and explain applicability. If research is unavailable, disclose that limit rather than claiming a current threat assessment.

Trace each selected vector to code/configuration and a negative verification case. Report control observed, partial control, absent control or unknown evidence; static inspection alone cannot establish deployed hardening. Check least privilege, complete mediation, fail-closed defaults, separation of privileged duties, minimisation, confidentiality/integrity and availability at the actual enforcement boundary. TLS and a disabled UI button are not authorisation.

For each significant container and sensitive data path identify who authenticates/authorises, validates inbound data, controls secret access, enforces retention/deletion and emits audit events. Include third-party/async paths, high-risk mutations and denied access. Keep logs useful without leaking secrets or excessive personal data. Write actionable obligations at the owning layer, such as which handler checks resource ownership before returning fields, rather than duplicating “follow best practices” everywhere. Record accepted risks/deferrals with rationale and verification still required.

## Concrete security obligations

For applicable checks record the requirement, enforcement owner, evidence and verified/failed/unverified/not-applicable status with rationale.

| ID | Requirement |
|---|---|
| SEC01 | Every protected entry point authenticates at a trusted enforcement boundary. |
| SEC02 | Server-side authorisation enforces permissions and ownership across alternate endpoints and background operations. |
| SEC03 | Signup, verification and account linking cannot bind an attacker's credentials/session to another person's account. |
| SEC04 | Login and verification have appropriate credential-attack, automated-attempt and provider-cost abuse controls, including SMS where used. |
| SEC05 | Token validation rejects invalid signatures, unsupported algorithms, expiry and unintended issuer/audience; signing material is appropriately protected. |
| SEC06 | Authentication/recovery responses do not unnecessarily reveal account existence. |
| SEC07 | Password-reset destinations use trusted application URLs, not attacker-controlled request metadata. |
| SEC08 | Database/storage access is restricted to authorised identities/actions, including direct paths bypassing the UI. |
| SEC09 | User/tenant isolation holds across reads, writes, searches, exports, files, caches and agent tools. |
| SEC10 | Applicable row-level, bucket and platform policies enforce the intended access model. |
| SEC11 | User-controlled URLs cannot make servers access prohibited destinations (SSRF). |
| SEC12 | Paths cannot escape allowed file boundaries, including encoding and symbolic-link traversal. |
| SEC13 | Redirect destinations are restricted to intended navigation/authentication flows. |
| SEC14 | Browser policies prevent unauthorised framing and relevant browser attacks while preserving supported behaviour; select headers for the actual framework. |
| SEC15 | Dependencies and external scripts are checked for relevant vulnerabilities, compromise and provenance risks; resolve or explicitly accept material findings. Do not preserve a permanently stale vendor blacklist. |
| SEC16 | Secrets stay out of client bundles, public artifacts and logs and are limited to authorised runtime identities. |
| SEC17 | Untrusted documents, repository text and tool responses cannot override trusted instructions or expand authorised actions. |
| SEC18 | Agent tools independently enforce the acting user's permissions and data boundaries. |
| SEC19 | Payment events are authenticated before changing payment, fulfilment or access state. |
| SEC20 | Security claims have negative verification and deployed-enforcement evidence where deployment matters. |
| SEC21 | Idempotency and atomicity prevent replay/concurrency exploits at sensitive mutation boundaries; inspect durable key scope, payload binding and recovery, not only disabled UI buttons. |
