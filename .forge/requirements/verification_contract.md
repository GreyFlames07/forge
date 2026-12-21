---
id: verification_contract
name: Deterministic verification design
statement: Enforce extensible verification obligations on model subjects, map them to actual
  tests and canonical entrypoints, and distinguish declared live infrastructure from isolated
  substitutes without introducing a factory execution runtime.
acceptance_criteria:
- id: conditional_verification_live_gate
  description: Real CLI processes and the actual loopback viewer expose missing full-conditional
    cases, reject isolated/mocked substitutes and unsafe logic, and recover after restoring
    authored mappings. Explicit native execution requires the selected live environment and
    actual HTTP preflight; stopping infrastructure blocks handoff and restart restores it
    without mutating authored model files or introducing a results store.
  verification:
    required:
    - type: system.happy
      environment: live
    - type: system.negative
      environment: live
    - type: resilience.recovery
      environment: live
    - type: data.correctness
      environment: live
- id: flow_verification_dimensions
  description: Every flow requires live happy, negative, persistence, critical-path, pairwise,
    data, security, load/soak, recovery/retry and operational coverage or an explicit owned
    applicability exception. Steps require direct happy and failure mappings; conditional
    and fan-out transitions need stable branch identities and direct branch coverage. Every
    conditional transition requires all feasible predicate truth combinations, including
    not-taken outcomes, or owned case-specific infeasibility rationale.
    Performance obligations need numeric workload and threshold design even when inherited.
  verification:
    required:
    - type: unit.negative
      environment: isolated
- id: verification_baseline_enforcement
  description: Enabled policies and strict audits reject missing declarations, baseline or
    additional coverage, unknown subjects/types and invalid exceptions; component and container
    summaries expose child gaps without substituting for direct coverage.
  verification:
    required:
    - type: unit.negative
      environment: isolated
- id: verification_environment_fidelity
  description: Live obligations reject isolated tests and non-real flow participants; source/target
    anchors and performance workload/threshold structure are validated.
  verification:
    required:
    - type: unit.negative
      environment: isolated
- id: verification_live_preflight
  description: Explicit live test invocations require a matching named environment and successful
    native preflight before handoff; unreachable infrastructure blocks the test while static
    checks and listings execute no project scripts.
  verification:
    required:
    - type: system.happy
      environment: live
- id: representative_viewer_capacity
  description: For the initial local acceptance workload of four concurrent readers and 120
    modeled containers over three seconds, snapshots remain consistent and error-free with
    p95 model refresh latency at most five seconds and no authored-file mutation.
  verification:
    required:
    - type: system.happy
      environment: live
---

The policy establishes declared verification completeness within the modeled scope.
It cannot prove test assertion adequacy, detect undeclared architectural dependencies,
or establish passing execution. Native tools retain test output and run history.
