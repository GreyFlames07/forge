---
id: publication_workflow
name: Publication workflow
applies_to:
- system:team_notes
requirements:
- id: independent_review
  name: Independent review
  statement: Only an authorized reviewer distinct from the author may approve a submitted revision.
  category: security
  applies_to:
  - component:publication_policy
  acceptance_criteria:
  - id: reject_self_review
    description: Reject an author approving their own submitted note.
  - id: allow_independent_review
    description: Allow a different reviewer in the same organization to approve.
- id: publication_states
  name: Publication lifecycle
  statement: Require valid lifecycle order and preserve organization scope.
  category: functional
  applies_to:
  - component:publication_policy
  acceptance_criteria:
  - id: require_approval
    description: Reject publication from draft or submitted state.
  - id: publication_scope
    description: Reject every transition across organizations.
  - id: publication_round_trip
    description: Allow draft, submit, approve, publish and archive in order.
  - id: review_changes
    description: Allow a reviewer to return submitted content to draft.
- id: optimistic_revisions
  name: Optimistic revisions
  statement: Reject changes submitted against a superseded revision.
  category: functional
  applies_to:
  - component:publication_policy
  acceptance_criteria:
  - id: stale_revision
    description: A stale expected revision is rejected without changing the original record.
- id: atomic_delivery_intent
  name: Atomic delivery intent
  statement: Publishing and durable job creation must commit atomically in the target application.
  category: quality
  applies_to:
  - container:application
  - container:database
  acceptance_criteria:
  - id: atomic_outbox
    description: A simulated commit failure leaves neither a newly published revision nor a partial delivery
      job.
---
# Publication workflow

These are target product obligations. Local pure-policy tests cover transitions,
independent review, scope and revision checks. Browser/API integration and durable
transactions remain unimplemented. Passing helper tests is not end-to-end evidence.
