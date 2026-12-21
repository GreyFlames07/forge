---
id: model_first_scope
name: Model-first Forge retirement scope
kind: explanation
relates_to:
- system:forge_model
- specification:model_first_architecture
---
# Model-first Forge

Approved 20 December 2026: architecture, requirements and design are the product. Runtime evidence
and results views are excluded. The product is local-only: no hosted backend, remote-source
connector, account or worker; the viewer binds only to loopback. Factory source is preserved as an inactive historical proposal;
customer data and already installed runtimes are not deleted or remotely modified.

## Keep

- Canonical model schemas and static extraction/validation in `packages/model`.
- Requirements/criteria, C1-C4, authored verification mappings, data, flows, decisions and knowledge.
- CLI model initialization, validation, queries, export and scoped context for external agents.
- A local, read-only model viewer; installation and data-preserving application lifecycle utilities.
- Architecture, hydration, model-maintenance and model-review skills; external coding tools own work.
- Project-owned canonical native test/deployment wrappers, invoked by external agents/CI through transparent forge test/deploy commands;
  descriptive source metadata lets context discovery return their real native interface.

## Retire from the maintained product

- Ticket management, agent dispatch, jobs, generic script execution and cancellation.
- Cloud workers, cloud lifecycle, provider-account pairing and coordinator identities.
- Test/deploy runners, monitoring, incident/self-healing controllers and runtime evidence ingestion.
- Work, deployment history and test-results UI, execution controls and background service startup.
- Worker assets, execution templates and factory skill instructions in shipped resources.

## Implementation boundaries

1. Replace the public CLI, project lifecycle and context export with model-only interfaces. Preserve
   existing project descriptors and files. Preserve installation utilities independently of workers.
2. Replace the dashboard bridge with a read-only fixed-repository model server and retain the actual
   graph/inspector components. Remove runtime result fields and automatic execution services.
3. Move superseded factory source/tests to `future-updates/factory`, outside maintained products;
   do not import them back into the runtime. Keep the canonical model engine unchanged.
4. Maintain six canonical skills: forge, setup, architect, hydrate, model-maintain and review.
   Fold product/security/verification into architecture and review, implementation into forge, and
   migration into model maintenance. Retire separate compatibility skills; preserve edited and
   unmanaged installed files. Expose scoped context as `forge context`.
5. Update distribution resources, native checks and the self-model. Prove the model-only CLI/viewer
   on an isolated repository and verify that retired commands/endpoints cannot execute anything.

Status: implemented on `codex/model-first-forge`. Maintained packages and the local viewer follow
this boundary. Retired source remains historical; installed customer releases and private files
are unchanged. This development refactor has not been published.

Native scripts do not reverse the factory retirement: the project check inventory stays authoritative,
local deployment starts only the model viewer, and there is no operation manifest or runner/result
protocol. Superseded Forge-repository adapters/configs are preserved in
`future-updates/factory/project-scripts`; customer private runtime data remains untouched.

The unified CLI is retained for explicit native handoff: forge test/deploy replace their process
with the chosen canonical script. This does not restore a generic runner, scheduler, results
store, worker or execution UI. Context discovery and model reads remain passive.
