# Customer integration recipes

Optional, versioned and tested templates for CLI-based customer operations. Skills adapt selected recipes into the customer's `.forge/scripts/` and register them in `.forge/operations.yaml`. These are not built-in provider connectors.

- `github/`: GitHub branch-viewing integration notes.
- `gitlab/`: `glab` execution scripts and GitLab pipeline examples.
- `cloud/`: deployment-authority wrapper for a client-owned Docker worker context.
- `deployment/`: deployment/testing/health/cleanup examples for provider CLIs.

Declare prerequisites, supported CLI versions, inputs, results and recovery limits. Scripts must satisfy `contracts/execution/`. GitHub model publishing is implemented in the CLI; other provider recipes are not yet implemented.
