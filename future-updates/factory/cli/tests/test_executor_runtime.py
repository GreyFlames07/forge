"""Recoverable runtime replacement preserves every task-writable directory."""

from pathlib import Path

import pytest

from forge_cli import cloud_executor


def assets(path: Path, revision: str) -> None:
    """Create a small immutable image-runtime fixture, never customer credentials."""
    (path / "usr").mkdir(parents=True)
    (path / "usr/version").write_text(revision)
    (path / ".runtime-id").write_text(revision * 64)
    (path / "tmp").mkdir()


# @forge:test_case
# id: isolated_runtime_refresh_recovery
# name: Isolated Runtime Refresh Recovery
# description: Replace real filesystem runtime fixtures and interrupt a directory swap to verify
#   replay-safe recovery while source, task temp files and native login fixtures remain intact.
# verifies:
# - criterion: criterion:cloud_worker_recovery
#   description: Refresh executable assets while preserving task data and native credentials.
# @forge:end
def test_runtime_refresh_preserves_task_state_and_recovers_interrupted_swap(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data = tmp_path / "data"
    data.mkdir()
    jail = data / "executor"
    source = tmp_path / "image"
    assets(source, "a")
    monkeypatch.setattr(cloud_executor, "DATA", data)
    monkeypatch.setattr(cloud_executor, "JAIL", jail)
    cloud_executor.refresh_runtime(source)
    for folder in ("work", "home", "tmp"):
        (jail / folder).mkdir(exist_ok=True)
        (jail / folder / "retained").write_text(folder)
    (source / "usr/version").write_text("b")
    (source / ".runtime-id").write_text("b" * 64)
    original = Path.rename
    interrupted = False

    def rename(path: Path, target: Path) -> Path:
        nonlocal interrupted
        result = original(path, target)
        if path == jail and not interrupted:
            interrupted = True
            raise OSError("Simulated power loss after retaining the previous runtime")
        return result

    monkeypatch.setattr(Path, "rename", rename)
    with pytest.raises(OSError, match="power loss"):
        cloud_executor.refresh_runtime(source)
    monkeypatch.setattr(Path, "rename", original)
    cloud_executor.refresh_runtime(source)
    assert (jail / "usr/version").read_text() == "b"
    for folder in ("work", "home", "tmp"):
        assert (jail / folder / "retained").read_text() == folder
    assert not (data / "executor-refresh.json").exists()
    cloud_executor.refresh_runtime(source)
    assert (jail / "home/retained").read_text() == "home"
