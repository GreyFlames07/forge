---
id: architecture_distribution
name: Ship only the architecture layer
category: constraint
statement: Native bundles, wheels and installed skills contain the maintained model tooling
  and viewer rather than factory workers and execution adapters.
acceptance_criteria:
- id: architecture_package_boundary
  description: Built distributions exclude retired factory modules, worker assets and execution
    templates; canonical model schemas and skills remain generated from their authoritative
    sources. Installed skill sets contain only forge, forge-setup, forge-architect, forge-hydrate,
    forge-model-maintain and forge-review.
  verification:
    required:
    - type: system.happy
      environment: live
---
