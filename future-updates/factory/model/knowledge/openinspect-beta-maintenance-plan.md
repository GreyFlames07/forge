---
id: openinspect_beta_maintenance_plan
name: OpenInspect fork and Forge model-backed beta maintenance plan
kind: explanation
relates_to:
- system:forge_model
- specification:model_backed_beta_maintenance
- code:shared_agent_context
- document:openinspect_beta_maintenance_engineering
---
# Forge beta self-healing plan

**Current direction: use stock OpenInspect and integrate Forge through its CLI and skills inside
the sandbox. Work from the original Forge repository.**

On 20 December 2026, the ForgeFactory fork/UI experiment was archived at the user's request.
Its last implementation commit is `fd98b8f` on `codex/forge-loop-editor`, preserved in
[the archived repository](https://github.com/GreyFlames07/ForgeFactory/tree/fd98b8f).
The local checkout is preserved at
`/Users/williamdefina/Documents/2026 - Business/Archive/dev-tools/forgefactory`.
The local preview is stopped; its private state was backed up inside the archived checkout.

## Five-layer ownership

| Layer | Foundation | Forge integration |
| --- | --- | --- |
| 1. Intake and control | Stock OpenInspect sessions, integrations and automation triggers | Repository model, affected scope and acceptance criteria |
| 2. Orchestration and sandboxes | Stock OpenInspect workers, sandboxes and native lifecycle hooks | Install the Forge CLI through repository setup; keep provisioning repeatable |
| 3. Coding and reasoning | Native coding-agent harnesses and explicitly configured accounts | Repository instructions and Forge skills retrieve context and maintain the model |
| 4. Verification and delivery | Project tests, native PR delivery, CI and deployment controls | Validate model changes and associate genuine evidence with the candidate revision |
| 5. Observation and repair intake | Sentry cloud Free and supported native automation intake | Repository/environment/release attribution and relevant Forge context |

## Next work in Forge

1. Inspect existing CLI context, model maintenance and evidence interfaces. Reuse them rather than
   inventing another execution contract or scheduler.
2. Build a small optional stock-OpenInspect integration recipe: install Forge in the sandbox and
   connect repository instructions and canonical skills to its existing commands.
3. Prove that a real native coding session retrieves scoped model context, changes code and model
   together, and produces native test evidence. CLI installation alone does not prove agent usage.
4. Configure the selected account authentication, native automation intake and Sentry mapping,
   then verify a controlled isolated repair through PR, CI, review and nonproduction recovery.
5. Use Ostire as final customer acceptance after the isolated connected journey passes.

Forge's own model UI remains available independently. A unified OpenInspect sidebar is optional,
not a prerequisite for model-guided execution. No new OpenInspect UI fork, custom LOOP editor or
workflow runtime is planned. Stock sandbox integration, skill changes and beta self-healing remain
unimplemented until their respective journeys are verified.

The [engineering appendix](openinspect-beta-maintenance-engineering.md) retains superseded designs
for reference. Its fork/UI, LoopForge and custom durable-stage sections are not implementation
instructions. [The requirements](../specifications/model_backed_beta_maintenance.md) retain stable
identities while reflecting the stock-factory boundary.
