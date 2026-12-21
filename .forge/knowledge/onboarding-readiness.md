---
id: onboarding_readiness
name: Architecture product acceptance
kind: explanation
relates_to:
- specification:model_first_architecture
- code:initialize_cli_project
---
# Architecture product acceptance

Forge maintains architecture, requirements and design. Native CLI journeys on an isolated
repository and the real local viewer establish the product boundary. Clean-wheel checks verify
bundled schemas, model-focused skills and viewer assets. Retired commands and mutation endpoints
must fail without executing customer code. Existing customer files remain untouched.

Authored test mappings describe verification design. They do not establish runtime test results,
deployment readiness or self-healing. Coding agents, CI and external factories own those outcomes.
The current native verification inventory is `.forge/checks.yaml`; it is repository tooling,
owned by the repository script. The unified CLI forwards explicit test/deploy targets without
interpreting this inventory or maintaining execution state.

Build targets clean their owned versioned wheel/archive outputs before rebuilding, so a
version bump cannot leave stale packages in the release set. Public release acceptance
requires native installation, upgrade and uninstall on all four
macOS/Linux architecture targets. Publication consumes only the exact platform artifacts,
then validates the eight-file asset set, stable tag, bounded manifests and archive checksums.
The website is rebuilt from the complete published release after its environment approval.

Loopback viewer startup must not depend on reverse DNS. Its numeric bind preserves OS
port-conflict rejection and announces readiness before native clients use the service.
