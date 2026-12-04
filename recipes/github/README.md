# GitHub integration

The current dashboard is local. Run `forge launch` in the selected project;
there is no remote launch option. Hosted dashboard and branch-viewer sources are
deferred under `future-updates/cloud-dashboard`. See
[dashboard setup](../../deploy/dashboard/README.md).

Optional project scripts may invoke GitHub CLI commands. GitHub owns workflow
execution and approvals; Forge has no remote-executor protocol.
