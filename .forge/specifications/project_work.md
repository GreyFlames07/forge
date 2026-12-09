---
id: project_work_contract
name: Project work
applies_to:
- container:workbench_cli
- container:dashboard_browser
requirements:
- id: unified_work_workspace
  name: Unified Work workspace
  statement: Present requested tickets and maintenance incidents in one Work page while retaining Deployments as a separate environment view.
  acceptance_criteria:
  - id: unified_work_attention
    description: Work combines tickets, incidents and retained proposals without duplicating an incident's proposal; attention, active work, review, recovery, backlog and completed filters preserve execution and verification distinctions.
  - id: unified_work_navigation
    description: Work replaces Project management and Maintenance in navigation; old page and proposal links resolve to Work, while Deployments stays separate and existing ticket editing, native agent controls and proposal evidence remain accessible.
  - id: unified_work_search
    description: Search filters the current Workspace, Board or List results. Escape clears a query while retaining search focus and restoring the current view and filter results. Clear search also restores those results.
- id: model_linked_tickets
  name: Model-linked tickets
  statement: Keep ticket intent and acceptance criteria separate from the architecture and execution evidence.
  acceptance_criteria:
  - id: ticket_edit_integrity
    description: Unsaved ticket edits require explicit discard before closing, reselecting or navigating,
      and warn before page unload. Saved edits survive refresh and reject conflicting versions; ready
      tickets have stable acceptance identifiers.
  - id: single_checkout_handoff
    description: Explicit requests are claimed once and existing agent harnesses execute under a shared
      checkout lock without automatically completing acceptance criteria.
  - id: portable_work_records
    description: Tickets, sessions and run records are atomic portable files; migration preserves prior records and databases, rejects active or conflicting cutovers, and archived requests cannot execute twice.
  - id: agent_activity_visibility
    description: Owned local sessions expose bounded native messages and command results with live refresh,
      explicit read failures and heartbeat loss; session completion never implies verified acceptance.
  - id: ticket_evidence_truth
    description: Unit and deployed E2E results remain distinct; stale, skipped, missing and source-unverified
      evidence cannot count as full passing verification. Board cards and ticket details distinguish declared
      workflow status, agent completion and acceptance checks; declared done with incomplete evidence
      remains visibly unverified.
---

The canonical ticket JSON schema is `contracts/work/ticket.schema.json`. Tickets and
launch history are runtime work state, not new core architecture record kinds.

Cloud dashboard connections are deferred in `future-updates/cloud-dashboard`.

GitHub checks and links are fetched on demand. The skill guides native unit
verification followed by actual isolated infrastructure journeys. Evidence metadata
is producer-reported, not an independent attestation of an environment.
