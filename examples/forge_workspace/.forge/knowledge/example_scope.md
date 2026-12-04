---
id: example_scope
name: Example scope
kind: guide
relates_to:
- system:forge_workspace
- container:application
- container:worker
---
# Scope and implementation map

The C1/C2 model describes a richer target product. The local code executes scoped
JSON files reads, independent request checks, document review transitions, context
selection and delivery-attempt policy. It does not run a web client, an API,
identity verification, a scheduler, native verification CLI, local artifact storage or a durable outbox.

From this example directory, use a Python environment with pytest installed and
run `python -m pytest tests -q`. Crawl the example to see actual annotations and unverified obligations.
Missing tests for target integrations are intentional gaps, never passing evidence.
