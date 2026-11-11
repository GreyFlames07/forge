"""Real filesystem concurrency tests for idempotency and independent dispatch."""

from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from threading import Barrier

from forge_cli.store import Store


def test_simultaneous_same_request_creates_one_run(root: Path) -> None:
    barrier = Barrier(4)

    def reserve(index: int) -> str:
        store = Store(root)
        barrier.wait(timeout=10)
        result = store.reserve(
            {"id": f"run-{index}", "mutating": True, "environment": "dev", "state": "queued"},
            "same",
            "same",
        )
        store.close()
        return result["id"]

    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(reserve, range(4)))
    assert len(set(results)) == 1
    assert len(Store(root).list()) == 1


def test_simultaneous_distinct_requests_are_not_environment_locked(root: Path) -> None:
    """Distinct scripts may share an environment; Forge does not govern its mutations."""
    barrier = Barrier(4)

    def reserve(index: int) -> str:
        store = Store(root)
        barrier.wait(timeout=10)
        try:
            return store.reserve(
                {"id": f"run-{index}", "environment": "dev", "state": "queued"},
                str(index),
                str(index),
            )["id"]
        finally:
            store.close()

    with ThreadPoolExecutor(max_workers=4) as pool:
        assert len(set(pool.map(reserve, range(4)))) == 4
    assert len(Store(root).list()) == 4
