"""Run the actual static-site build/browser harness with no network interception."""

import subprocess
from pathlib import Path


def test_static_site_native_journey() -> None:
    root = Path(__file__).resolve().parents[1]
    completed = subprocess.run(
        ["node", "scripts/check-static-site.mjs"],
        cwd=root / "apps/marketing",
        capture_output=True,
        text=True,
        check=False,
        timeout=600,
    )
    assert completed.returncode == 0, (
        completed.stdout[-4000:] + completed.stderr[-4000:]
    )


# @forge:test_case
# id: coverage_tests_test_distribution_system_test_static_site_native_journey
# name: test_distribution_system.py verification
# description: Exercise the actual implementation and assert its observable outputs,
#   rejected inputs or missing-state behaviour.
# verifies: []
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: static_system
# covers:
# - subject: code:check_static_website
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# symbol: test_static_site_native_journey
# @forge:end
