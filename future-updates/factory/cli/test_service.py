"""Explicit local test execution through the shared CLI runner."""

import re
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .common import CliError, config
from .discovery import resolve
from .execution import inspect, submit
from .main import parser
from .store import Store


# @forge:code
# id: run_dashboard_tests
# name: Run dashboard tests
# description: Resolve a configured local test environment and submit the CLI operation
#   with durable evidence.
# component: component:cli_dashboard
# @forge:end
class TestService:
    """Run one explicit test request at a time without blocking HTTP polling."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.lock = threading.Lock()
        self.running = False
        self.result: dict[str, Any] | None = None

    def status(self) -> dict[str, Any]:
        """Return capability and an allowlisted completion summary."""
        environments = sorted(
            {
                settings["environment"]
                for key, settings in config(self.root).get("operations", {}).items()
                if (key == "test" or key.startswith("test/"))
                and isinstance(settings.get("environment"), str)
            }
        )
        store = Store(self.root)
        latest = next((run for run in store.list() if run.get("operation") == "test"), None)
        if latest and latest["state"] == "running":
            latest = inspect(self.root, latest["id"])
        with self.lock:
            running = self.running or bool(latest and latest["state"] in {"queued", "running"})
            result = self.result
            if latest and not running:
                tests = (latest.get("result") or {}).get("tests", [])
                native = {
                    test["id"].split("#test_case:")[0]: test
                    for test in tests
                    if not test["id"].startswith("suite:")
                }
                counts = {
                    status: sum(test["status"] == status for test in native.values())
                    for status in ("passed", "failed", "error", "skipped")
                }
                result = {
                    "run_id": latest["id"],
                    "state": latest["state"],
                    "counts": counts,
                    "completed_at": latest.get("updated_at"),
                    "duration_seconds": max(
                        0,
                        int(
                            (
                                datetime.fromisoformat(latest["updated_at"])
                                - datetime.fromisoformat(latest["created_at"])
                            ).total_seconds()
                        ),
                    ),
                }
            active = None
            if latest and running and latest["state"] in {"queued", "running"}:
                # Expose only stage markers, never arbitrary script output or credentials.
                stage = None
                log = self.root / ".forge/local/runs" / latest["id"] / "output.log"
                try:
                    with log.open("rb") as stream:
                        stream.seek(0, 2)
                        stream.seek(max(0, stream.tell() - 8192))
                        markers = re.findall(
                            r"^Running ([A-Za-z0-9 _-]{1,80})$",
                            stream.read().decode("utf-8", errors="replace"),
                            re.MULTILINE,
                        )
                        stage = markers[-1] if markers else None
                except OSError:
                    pass
                elapsed = (
                    datetime.now(timezone.utc) - datetime.fromisoformat(latest["created_at"])
                ).total_seconds()
                active = {
                    "run_id": latest["id"],
                    "stage": stage,
                    "elapsed_seconds": max(0, int(elapsed)),
                }
            return {
                "environments": environments,
                "running": running,
                "result": result,
                "active": active,
            }

    def start(self, environment: str) -> None:
        """Validate before dispatch; never accept script paths or commands from the browser."""
        if self.status()["running"]:
            raise CliError("Tests are already running")
        matches = [
            key
            for key, settings in config(self.root).get("operations", {}).items()
            if (key == "test" or key.startswith("test/"))
            and settings.get("environment") == environment
        ]
        if len(matches) != 1:
            raise CliError("Configure exactly one test operation for this environment")
        args = parser().parse_args(["run", "test"])
        args.selectors = matches[0].split("/")[1:]
        args.script_args = []
        plan = resolve(self.root, args)
        with self.lock:
            if self.running:
                raise CliError("Tests are already running")
            self.running = True
            self.result = None

        def execute() -> None:
            try:
                run = submit(self.root, plan, args)
                result = {"run_id": run["id"], "state": run["state"]}
            except Exception:
                result = {
                    "state": "failed",
                    "error": "Test execution failed; inspect CLI run history.",
                }
            with self.lock:
                self.result = result
                self.running = False

        threading.Thread(target=execute, daemon=False).start()
