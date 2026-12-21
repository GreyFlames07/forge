---
id: architecture_product_boundary
name: Model and architecture tools without factory authority
category: constraint
statement: Forge authors, extracts, validates, queries and presents architecture, requirements,
  data, flows, decisions and design documentation; external tools own coding execution, scheduling,
  testing, delivery and operations.
acceptance_criteria:
- id: architecture_cli_no_execution
  description: Model/context/viewer commands never execute project code. Explicit forge test/deploy
    targets transparently hand off to canonical native scripts; work, run, runs, cloud and
    maintenance commands remain absent, with no factory jobs, workers or results ingestion.
  verification:
    required:
    - type: unit.happy
      environment: isolated
    - type: unit.negative
      environment: isolated
- id: architecture_viewer_read_only
  description: Opening the viewer reads the selected repository model without starting workers,
    agents, monitoring, tests or maintenance loops; factory mutation endpoints are absent
    and refused.
  verification:
    required:
    - type: security.denied
      environment: live
- id: architecture_model_navigation
  description: The viewer opens on Architecture and retains architecture, containers/components,
    data, decisions, documents and requirements/verification design; Work, Deployments and
    Test results are absent from navigation and loaded application modules.
  verification:
    required:
    - type: unit.happy
      environment: isolated
- id: architecture_context_only
  description: The top-level forge context command exports requirements, criteria, design
    flows, source locations and freshness without reading factory configuration, credential
    state, jobs or execution results, or granting dispatch/release authority.
  verification:
    required:
    - type: unit.happy
      environment: isolated
    - type: unit.negative
      environment: isolated
- id: architecture_initialization_preserves_data
  description: New projects receive only model files and model-focused skills, with no generated
    tickets, operation manifests, scripts or worker configuration. Existing customer files
    and runtime data remain untouched.
  verification:
    required:
    - type: unit.happy
      environment: isolated
---
