# Customer project templates

Author initialization templates here for the customer `.forge/` workspace: project configuration, architectural model files, decisions, knowledge, outcomes and operations manifest. The template source directory is not copied wholesale; README files documenting the template machinery are not customer templates.

Operation scripts belong in customer `.forge/scripts/`, adapted from `recipes/` where applicable. `.forge/local/` holds ignored caches/logs/runtime state, not secrets. Agent discovery files and code-host workflows must be installed at each tool’s supported paths outside `.forge/` when required.

The CLI build bundles these templates with the model engine/schemas and canonical skill resources. Do not maintain duplicate hand-edited resource trees. No executable templates implemented yet.
