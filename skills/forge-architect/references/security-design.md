# Security design

Use this reference when architecting a feature, boundary or platform. Scale depth to data
sensitivity, exposure and consequence; document unknowns rather than assuming controls exist.

## Choose a defensible baseline

Use the project's agreed baseline first. For web applications and APIs, select applicable
requirements from [OWASP ASVS](https://asvs.owasp.org/); pin the version and exact requirement IDs
after checking the authoritative publication. Select the assurance level with a risk rationale.
Do not use an OWASP Top Ten list as a complete verification standard.
Use [OWASP WSTG](https://wstg.owasp.org/) for relevant security test methods, linking to a
specific published version. Use [NIST SSDF](https://csrc.nist.gov/pubs/sp/800/218/final) for
development and supply-chain practice requirements. These serve different purposes; none alone
establishes regulatory compliance. Verify versions when selecting a baseline; do not silently
upgrade an existing project or invent control identifiers.

Record the selected baseline, applicability, exclusions, rationale and unresolved assumptions in
a scoped knowledge/design document. Put enforceable product behaviour in requirements and
criteria, and material control tradeoffs in decision records. Use supported schema fields and
references; do not introduce unsupported top-level security records.

## Threat model the actual architecture

Identify actors and privileges, assets and data classification, tenant boundaries, entry points,
service identities, external dependencies and deployment trust boundaries. Trace a sensitive
operation through its real container/component flow, including asynchronous consumers.

For each material abuse/failure scenario record: actor and preconditions, entry point, affected
flow/data, impact and likelihood rationale, preventive/detective control, owning boundary,
requirement/criterion references, verification approach and residual risk. Distinguish an
implemented control from a proposed one. A browser restriction does not establish a server-side
authorization boundary; a gateway check does not automatically protect worker consumption.

## Controls to resolve where applicable

| Area | Design decisions and observable checks |
|---|---|
| Identity and sessions | Identity provider, login/recovery, MFA where warranted, expiry/revocation, cookie protections and service credentials; exercise expired and revoked sessions. |
| Authorization and tenancy | Server-side operation/object/field permissions, default denial and worker identities; verify cross-tenant reads, writes and privileged actions are denied with no mutation or disclosure. |
| Input and execution boundaries | Validation, parameterized data access, output encoding, upload limits, path/URL restrictions and safe process invocation; cover relevant injection, SSRF and traversal boundaries. |
| Secrets and data | Secret source/rotation, approved library/provider encryption, retention/deletion, backup access and log redaction; verify sensitive fields do not reach unauthorized responses or telemetry. |
| Browser, API and webhooks | CORS/CSRF as applicable, webhook authenticity/replay handling, rate and payload limits, pagination and enumeration behaviour. |
| Infrastructure and delivery | Least privilege, network exposure, sandbox isolation, dependency provenance, secret scanning and build protections; identify configuration owners and inspectable evidence. |
| Availability and recovery | Timeouts, quotas, bounded retries, idempotency, overload behaviour, restore and rollback; prevent partial operations from silently becoming successful ones. |
| Auditability | Security-relevant events, access control and retention for audit data, correlation and redaction; define useful evidence without collecting unnecessary personal data. |
| Agent-enabled features | Treat repo content, retrieved data and tool output as untrusted input; bound tool permissions, outbound access and secret exposure, and define approval boundaries for consequential actions. |

For every material control define both allowed behaviour and the denied/failed case, including
the absence of forbidden side effects. Select automated assertions, configuration inspection or
authorized manual review according to what can actually establish the property. Scanners alone
do not prove tenant isolation, business authorization or recovery correctness.

## Review completion

Deliver identified risks, selected controls, testable criteria, ownership and explicit residual
risks. Any deferred high-consequence risk needs a visible disposition and owner; do not label it
accepted without evidence of the responsible person's decision. Security testing is limited to
authorized environments. Keep results in the executing tools; record design and rationale here.
