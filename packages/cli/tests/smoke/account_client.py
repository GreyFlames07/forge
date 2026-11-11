"""Cross-language smoke client; receives disposable fixture credentials on stdin."""

import json
import sys
from pathlib import Path

from forge_cli import services
from forge_cli.binding import bind_project
from forge_cli.common import CliError
from forge_cli.project import initialize

values: dict[str, str] = {}


def fixture_credential(name: str, value: str | None = None, delete: bool = False) -> str | None:
    """Keep fixture secrets in memory; production continues to use the OS keychain."""
    if delete:
        values.pop(name, None)
    elif value is not None:
        values[name] = value
    else:
        return values.get(name)
    return None


services.credential = fixture_credential
services.configure_server(sys.argv[1])
services.save_session(json.load(sys.stdin))
identity = services.api("/cli/me")
workspace = services.api("/workspaces")["workspaces"][0]
root = Path(sys.argv[2])
initialize(root, ["codex"], None, False)
first = bind_project(root, workspace["id"], None, "Smoke project")
assert bind_project(root, workspace["id"], None, None)["projectId"] == first["projectId"]
assert services.activation("activate", workspace["id"])["activated"]
assert services.activation("refresh")["activated"]
assert not services.activation("deactivate")["activated"]
services.logout()
try:
    services.api("/cli/me")
except CliError:
    pass
else:
    raise AssertionError("Logout must remove usable CLI credentials")
print(json.dumps({"projectId": first["projectId"], "userId": identity["id"], "verified": True}))
