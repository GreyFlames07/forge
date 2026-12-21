"""Read bounded local deployment evidence separately from the documentation model."""

import hashlib
import json
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from jsonschema import Draft202012Validator, FormatChecker

from .project import resources

CHECKOUT = Path(__file__).resolve().parents[4] / "contracts/execution/deployment-record.schema.json"
SCHEMA = (
    CHECKOUT
    if CHECKOUT.is_file()
    else resources() / "contracts/execution/deployment-record.schema.json"
)
VALIDATOR = Draft202012Validator(json.loads(SCHEMA.read_text()), format_checker=FormatChecker())


# @forge:code
# id: read_deployment_evidence
# name: Read Deployment Evidence
# description: Validate bounded private deployment records and expose allowlisted observations
#   without logs, credentials or executing probes during page loads.
# component: component:cli_dashboard
# symbol: deployment_evidence
# @forge:end
def deployment_evidence(root: Path) -> dict[str, Any]:
    """Read recent runtime records; ignore unsafe files and report rejected records."""
    directory = root
    for part in (".forge", "local", "deployments"):
        directory /= part
        if directory.is_symlink():
            return {"records": [], "unavailable": True, "rejected": 0}
    if not directory.exists():
        return {"records": [], "unavailable": False, "rejected": 0}
    records = []
    rejected = 0
    try:
        paths = sorted(
            directory.glob("*.json"),
            key=lambda path: path.lstat().st_mtime,
            reverse=True,
        )[:100]
        for path in paths:
            try:
                if path.is_symlink() or not path.is_file() or path.stat().st_size > 32_768:
                    raise ValueError("Unsafe record")
                record = json.loads(path.read_text())
                if list(VALIDATOR.iter_errors(record)):
                    raise ValueError("Invalid record")
                for check in record["checks"]:
                    if "configuration" in check:
                        if len(check.get("containers", [])) != 1:
                            raise ValueError(
                                "Configured checks must identify exactly one container"
                            )
                        expected = hashlib.sha256(
                            json.dumps(
                                [
                                    check["containers"][0],
                                    record["environment"],
                                    check["url"],
                                    check["configuration"],
                                ],
                                sort_keys=True,
                                separators=(",", ":"),
                            ).encode()
                        ).hexdigest()
                        if (
                            check.get("fingerprint") != expected
                            or check.get("id") != check["configuration"]["id"]
                        ):
                            raise ValueError("Invalid check fingerprint")
                    url = urlsplit(check["url"])
                    if (
                        url.scheme not in ("http", "https")
                        or url.username
                        or url.password
                        or url.query
                        or url.fragment
                    ):
                        raise ValueError("Unsafe endpoint")
                # Private logs, PIDs and free-form messages never enter browser snapshots.
                records.append(
                    {key: value for key, value in record.items() if key not in ("pid", "message")}
                )
            except (OSError, ValueError, UnicodeError):
                rejected += 1
    except OSError:
        return {"records": [], "unavailable": True, "rejected": rejected}
    records.sort(
        key=lambda record: record.get("completed_at", record["started_at"]),
        reverse=True,
    )
    return {"records": records, "unavailable": False, "rejected": rejected}
