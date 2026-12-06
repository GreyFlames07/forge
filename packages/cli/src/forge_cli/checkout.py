"""Cooperate on checkout mutations across the main repository and agent worktrees."""

import fcntl
import subprocess
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path

from .common import safe


# @forge:code
# id: protect_worker_checkout
# name: Protect Worker Checkout
# description: Share the main repository mutation lease across linked task worktrees,
#   retaining the descriptor in native agent children so synchronization cannot overwrite work.
# component: component:cli_cloud_launcher
# symbol: checkout_guard
# @forge:end
@contextmanager
def checkout_guard(root: Path, blocking: bool = False) -> Iterator[int]:
    """Hold the main checkout's mutation lease, inherited by native agent children."""
    result = subprocess.run(
        ["git", "-C", str(root), "rev-parse", "--path-format=absolute", "--git-common-dir"],
        capture_output=True,
        text=True,
        check=False,
        timeout=10,
    )
    owner = Path(result.stdout.strip()).parent if result.returncode == 0 else root
    path = safe(owner, ".forge/local/agent-checkout.lock")
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with path.open("a") as stream:
        fcntl.flock(stream, fcntl.LOCK_EX | (0 if blocking else fcntl.LOCK_NB))
        try:
            yield stream.fileno()
        finally:
            fcntl.flock(stream, fcntl.LOCK_UN)
