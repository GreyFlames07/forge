---
id: project_work_contract
name: Project work and incremental cloud model
applies_to:
- container:workbench_cli
- container:dashboard_backend
- container:dashboard_browser
requirements:
- id: model_linked_tickets
  name: Model-linked tickets
  statement: Keep ticket intent and acceptance criteria separate from the architecture and execution evidence.
  acceptance_criteria:
  - id: ticket_edit_integrity
    description: Unsaved ticket edits require explicit discard before closing, reselecting or navigating, and warn before page unload. Saved edits survive refresh and reject conflicting versions; ready tickets have stable acceptance identifiers.
  - id: single_checkout_handoff
    description: Explicit requests are claimed once and existing agent harnesses execute under a shared checkout lock without automatically completing acceptance criteria.
  - id: portable_work_records
    description: Tickets, sessions and run records are atomic portable files; cloud tickets use the selected GitHub branch with conflict detection; migration preserves prior records and databases, rejects active or conflicting cutovers, and archived requests cannot execute twice.
  - id: agent_activity_visibility
    description: Owned local sessions expose bounded native messages and command results with live refresh, explicit read failures and heartbeat loss; cloud logs remain on the executing machine and session completion never implies verified acceptance.
  - id: ticket_evidence_truth
    description: Unit and deployed E2E results remain distinct; stale, skipped, missing and source-unverified evidence cannot count as full passing verification. Board cards and ticket details distinguish declared workflow status, agent completion and acceptance checks; declared done with incomplete evidence remains visibly unverified.
- id: incremental_branch_model
  name: Incremental branch model
  statement: Authorize each branch read and atomically replace one current model using unchanged file and annotation caches.
  acceptance_criteria:
  - id: incremental_model_integrity
    description: Unchanged heads reuse the model, changed files alone are downloaded, removals are reflected and failed updates preserve the previous model.
---

The canonical ticket JSON schema is `contracts/work/ticket.schema.json`. Tickets and
launch history are runtime work state, not new core architecture record kinds.

A cloud connector is explicitly started against a matching local GitHub origin.
It receives account-scoped tickets through outbound authenticated requests and
hands them to the installed agent. Forge does not implement reasoning loops,
production approval, merge authority or a generic remote command endpoint.

GitHub checks and links are fetched on demand. The skill guides native unit
verification followed by actual isolated infrastructure journeys. Evidence metadata
is producer-reported, not an independent attestation of an environment.
