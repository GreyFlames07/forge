---
id: canonical_native_entrypoints
name: Direct native test and deployment entrypoints
statement: Project-owned canonical scripts are discoverable source interfaces for external
  agents and factories. Forge test/deploy provide a unified CLI by transparently replacing
  the process with an explicit native script, without runner state, credentials, result ingestion
  or implicit release authority.
applies_to:
- component:repository_release_tools
- component:model_engine
acceptance_criteria:
- id: canonical_direct_test
  description: The real test wrapper runs the authoritative native inventory from any working
    directory, lists checks without execution, rejects unknown IDs, and propagates failures
    without runner environment variables.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: canonical_direct_local_start
  description: The real local deployment wrapper starts or reuses only the loopback model
    viewer, returns URL/PID and whether it started the process, and creates no factory state
    or remote deployment.
  verification:
    required:
    - type: system.happy
      environment: live
- id: canonical_script_discovery
  description: Context discovery returns relevant script paths, exact argv, repository working
    directory, targets, prerequisites, arguments and effects from validated source annotations;
    reading context never executes a script.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: canonical_cli_handoff
  description: forge test/deploy --list reads canonical targets without execution; explicit
    safe targets run from the project root with literal native arguments, unchanged streams
    and exact exit status, without jobs, protocol variables or result storage.
  verification:
    required:
    - type: unit.happy
      environment: isolated
    - type: unit.negative
      environment: isolated
---
The external coding agent, CI or software factory owns invocation and native reports. Forge's model commands and viewer remain read-only; test/deploy are explicit native handoffs. Production targets in customer projects require explicit
native scripts; Forge's own local deployment entrypoint is only a local viewer startup.
