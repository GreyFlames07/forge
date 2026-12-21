"""Read the architecture model without execution or observation state."""

from pathlib import Path
from typing import Any

from forge_model.dashboard import export_snapshot as export_model


# @forge:code
# id: export_local_dashboard_snapshot
# name: Export local architecture model
# description: Read current model/source files without accessing run stores, deployment
#   evidence or execution services.
# component: component:cli_dashboard
# symbol: export_snapshot
# verification:
#   required: []
# @forge:end
def export_snapshot(root: Path) -> dict[str, Any]:
    """Return model records and bounded model-owned source previews."""
    return export_model(root)
