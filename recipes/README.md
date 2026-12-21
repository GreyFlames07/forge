# Native integration guidance

Optional project-owned scripts may live under `.forge/scripts/test/<target>.sh` and
`.forge/scripts/deploy/<target>.sh`. External agents, CI and software factories invoke them directly.
Keep provider/CI configuration at native locations. There is no `.forge/operations.yaml` runtime
or execution/result protocol. Use the [canonical direct-script guide](../skills/forge/references/native-scripts.md).

- `github/`: native GitHub CLI/workflow guidance.
- `gitlab/`: native GitLab CLI/workflow guidance.
- `deployment/`: deployment-script design guidance.

The former Docker worker recipe is historical under `future-updates/factory`.
