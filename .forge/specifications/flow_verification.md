---
id: flow_verification
name: Flow verification contracts
applies_to:
- system:forge_model
requirements:
- requirement:flow_compile_documentation_01
- requirement:flow_compile_model_pipeline_02
- requirement:flow_inspect_system_context_03
- requirement:flow_inspect_system_context_04
---

# Flow verification charter

Cover every declared container and component flow with individually identified native tests.
Use the existing flow contracts as the oracle. Check invalid anchors, denied authorization,
replayed requests, corrupt snapshots, revoked membership and malformed local evidence.

Real local boundaries include the model CLI, filesystem, Git, Chromium, API and disposable
Postgres. GitHub, Stripe and hosted identity responses are substituted where stated.
These mappings describe test obligations; they are not execution results or evidence of
live hosted-provider acceptance. Provider consent, payment collection and delivery are
contract-tested only. Native reports remain the authority for pass, fail and skip results.
