---
name: forge-operations
description: Compatibility entry point for existing Forge operations requests; use forge-devops for script execution, diagnosis and recovery.
---

# forge-operations

Read [forge-devops](../forge-devops/SKILL.md) and select its operate/recover mode. Follow its CLI and script references. This entry point preserves existing callers and owns no separate operational workflow. Reconcile uncertain external state before retrying mutations; cancellation does not imply rollback.
