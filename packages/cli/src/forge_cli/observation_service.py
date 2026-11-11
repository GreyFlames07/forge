"""Explicit local monitoring script invocation; no background scheduler."""

import threading
import time
from pathlib import Path
from typing import Any

from .common import CliError
from .monitoring import run_project


# @forge:code
# id: run_local_observations
# name: Run Local Observations
# description: Run an explicitly selected monitoring script and expose completion status.
# component: component:cli_dashboard
# @forge:end
class ObservationService:
    """Run one explicitly requested environment check at a time."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.lock = threading.Lock()
        self.completed = 0.0
        self.error = ""

    def status(self) -> dict[str, Any]:
        """Return completion metadata, never scripts or credentials."""
        return {
            "running": self.lock.locked(),
            "completed_at": self.completed,
            "error": self.error,
        }

    def check(self, environment: str) -> bool:
        """Invoke the configured script through the generic local runner."""
        if not self.lock.acquire(blocking=False):
            raise CliError("A check is already running")
        try:
            self.error = ""
            return run_project(self.root, environment)
        except (ValueError, OSError):
            self.error = "Observation failed; inspect the configured script and run history."
            raise
        finally:
            self.completed = time.time()
            self.lock.release()
