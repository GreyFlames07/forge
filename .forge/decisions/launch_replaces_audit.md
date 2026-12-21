---
id: launch_replaces_audit
from: container:workbench_cli
to: component:cli_dashboard
---
Expose local dashboard launch and model export for portable snapshots. Do not retain an audit command in the public CLI; local repository identity must match before reusing a port.