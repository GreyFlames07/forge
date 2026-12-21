---
id: cli_contract
name: Architecture CLI installation contract
applies_to:
- container:workbench_cli
- container:commercial_browser
- flow:install_open_source_forge
requirements:
- requirement:customer_installation
---

# Workbench CLI

Local Bash execution, model tooling and client integration are covered by CLI tests.
Commercial accounts and subscriptions are retired. Provider permissions and customer-owned cloud
control remain separate from Forge installation; fixtures do not prove hosted deployments exist.

The public context command is `forge context`, with the existing scope, task, mode, format,
limit, detail, required-flow and output options. The former `forge agent context` command is
retired. Fresh skill installations contain only `forge`, `forge-setup`, `forge-architect`,
`forge-hydrate`, `forge-model-maintain` and `forge-review`. Skill updates remove retired files
only when their recorded managed hashes match; edited and unmanaged customer files survive.
