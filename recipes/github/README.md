# GitHub integration

The hosted dashboard reads the selected source branch directly. Use
`forge launch --remote <dashboard-url>` or select a repository and branch in the UI.
No publishing recipe is required. See [dashboard setup](../../deploy/dashboard/README.md).

Optional project scripts may invoke GitHub CLI commands. GitHub owns workflow
execution and approvals; Forge has no remote-executor protocol.
