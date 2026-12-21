"""Local monitoring through configured project-owned observation scripts."""

import fcntl
import threading
import time
from pathlib import Path
from typing import Any

from .common import CliError, config, read_object, safe, write_private
from .monitoring import run_project


# @forge:code
# id: run_local_observations
# name: Run Local Observations
# description: Schedule configured environments and run observations through the CLI runner.
# component: component:cli_dashboard
# @forge:end
class ObservationService:
    """Serialize manual and scheduled checks while the local server is running."""

    def __init__(self, root: Path) -> None:
        self.root = root
        self.lock = threading.Lock()
        self.completed = 0.0
        self.error = ""
        self.stop_event = threading.Event()
        self.thread: threading.Thread | None = None

    def settings(self) -> dict[str, Any]:
        """Read the bounded, explicitly configured monitoring schedule."""
        path = safe(self.root, ".forge/settings.json")
        value = read_object(path).get("monitoring", {"interval_seconds": 60, "environments": []})
        if not isinstance(value, dict) or set(value) != {"interval_seconds", "environments"}:
            raise CliError("Invalid monitoring settings")
        interval, environments = value["interval_seconds"], value["environments"]
        if (
            type(interval) is not int
            or not 10 <= interval <= 86400
            or not isinstance(environments, list)
            or len(environments) > 20
            or any(
                not isinstance(env, str) or not env.strip() or len(env) > 128
                for env in environments
            )
            or len(set(environments)) != len(environments)
        ):
            raise CliError("Invalid monitoring settings")
        return {"interval_seconds": interval, "environments": environments}

    def update_settings(self, value: dict[str, Any]) -> dict[str, Any]:
        """Update only monitoring settings, preserving the rest of the project settings."""
        lock_path = safe(self.root, ".forge/local/project-binding.lock")
        lock_path.parent.mkdir(parents=True, exist_ok=True)
        with lock_path.open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            path = safe(self.root, ".forge/settings.json")
            original = read_object(path)
            # Validate before writing; only configured observation environments may be scheduled.
            interval, environments = value.get("interval_seconds"), value.get("environments")
            operations = config(self.root).get("operations", {})
            allowed = {
                v.get("environment")
                for k, v in operations.items()
                if (k == "observe" or k.startswith("observe/")) and isinstance(v, dict)
            }
            if (
                set(value) != {"interval_seconds", "environments"}
                or type(interval) is not int
                or not 10 <= interval <= 86400
                or not isinstance(environments, list)
                or len(environments) > 20
                or any(not isinstance(e, str) or e not in allowed for e in environments)
                or len(set(environments)) != len(environments)
            ):
                raise CliError(
                    "Choose configured environments and an interval from 10 to 86400 seconds"
                )
            original["monitoring"] = {"interval_seconds": interval, "environments": environments}
            write_private(path, original)
        return self.settings()

    def status(self) -> dict[str, Any]:
        """Return schedule and completion metadata, never scripts or credentials."""
        return {
            "running": self.lock.locked(),
            "completed_at": self.completed,
            "error": self.error,
            "settings": self.settings(),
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

    def start(self) -> None:
        """Start the scheduler once; it stops when the dashboard process exits."""
        if self.thread is not None:
            return

        def schedule() -> None:
            previous: tuple[int, tuple[str, ...]] | None = None
            due = 0.0
            while not self.stop_event.wait(1):
                try:
                    settings = self.settings()
                    current = (settings["interval_seconds"], tuple(settings["environments"]))
                    if current != previous:
                        previous, due = current, time.monotonic() + current[0]
                    if current[1] and time.monotonic() >= due:
                        for environment in current[1]:
                            if self.stop_event.is_set():
                                break
                            try:
                                self.check(environment)
                            except Exception:
                                self.error = "Observation failed; inspect the run history."
                        due = time.monotonic() + current[0]
                except (ValueError, OSError):
                    self.error = "Invalid monitoring settings; check .forge/settings.json."

        self.thread = threading.Thread(target=schedule, name="forge-monitoring", daemon=True)
        self.thread.start()

    def close(self) -> None:
        """Stop scheduling further checks."""
        self.stop_event.set()
