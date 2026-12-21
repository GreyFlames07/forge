---
id: model_first_architecture
name: Forge architecture and model focus
applies_to:
- system:forge_model
requirements:
- requirement:architecture_product_boundary
- requirement:architecture_local_only
- requirement:architecture_distribution
- requirement:canonical_native_entrypoints
---
# Model-first Forge

Approved direction: Forge is the architecture/model layer, not a software factory. The user also
excluded runtime test/deployment evidence and results views. Authored test cases and their
requirement/criterion mappings describe verification design, not execution results.

The retirement inventory and implementation evidence are tracked in
[the scope plan](../knowledge/model-first-scope.md). Preserve customer `.forge` files, identities,
private state and historical work; do not delete runtime data or stop external services as part of
source retirement. Integration with stock OpenInspect is optional external usage, not a new core
Forge runtime responsibility.
