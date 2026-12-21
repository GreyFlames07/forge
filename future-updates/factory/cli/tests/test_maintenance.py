"""Real file/process incident rules, configuration isolation and acceptance failures."""

import subprocess
import sys
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
import yaml
from conftest import settings as operations

from forge_cli.checks import inventory, run_checks
from forge_cli.common import CliError, digest
from forge_cli.file_records import Records
from forge_cli.incidents import record_sample
from forge_cli.maintenance import Runner, status
from forge_cli.maintenance_config import set_mode, settings
from forge_cli.maintenance_workflow import verification_evidence

JOURNEYS = [
    {
        "id": "save",
        "flow": "flow:create_forge_ticket",
        "steps": ["request", "persist"],
        "services": ["app"],
        "readbacks": ["saved_forge_ticket"],
    }
]


def configured(root: Path) -> dict:
    """Bind observation and verification to distinct explicit environments."""
    operations(
        root,
        {
            "observe/prod": {"environment": "production"},
            "deploy/dev": {"environment": "dev"},
            "test/dev": {"environment": "dev"},
        },
    )
    value = {
        "version": 1,
        "enabled": False,
        "targets": {
            "app": {
                "observe": "observe/prod",
                "environment": "production",
                "component": "container:app",
                "verification": "dev",
                "consecutive_failures": 2,
                "recovery_samples": 2,
            }
        },
        "verification": {
            "dev": {
                "environment": "dev",
                "mode": "isolated",
                "checks": ["native"],
                "differences": [],
                "journeys": JOURNEYS,
                "operations": {
                    "deploy": "deploy/dev",
                    "regression": "test/dev",
                    "verify": "test/dev",
                },
            }
        },
    }
    (root / ".forge/maintenance.yaml").write_text(yaml.safe_dump(value))
    return value


def sample(healthy: bool, seconds: int = 0, **signals: float) -> dict:
    """Use recent, timezone-aware observations without fabricated deployment inference."""
    return {
        "healthy": healthy,
        "environment": "production",
        "component": "container:app",
        "observed_at": (datetime.now(UTC) - timedelta(seconds=seconds)).isoformat(),
        "revision": "a" * 40,
        "signals": signals,
    }


# @forge:test_case
# id: maintenance_incident_rules
# symbol: test_failure_episode_recovery_and_duplicate_samples
# name: Maintenance incident rules
# description: Feed failure, stale, duplicate, recovery and anomaly sequences through real
#   JSON persistence, then assert episode identity and business signals independent of uptime.
# verifies:
# - criterion: criterion:maintenance_detection_rules
#   description: Consecutive thresholds and measured anomaly windows are deterministic.
# - criterion: criterion:maintenance_incident_single_dispatch
#   description: Repeated observations retain one durable incident identity.
# - criterion: criterion:maintenance_business_health
#   description: Backlog and freshness limits detect stalled processing despite healthy HTTP.
# @forge:end
def test_failure_episode_recovery_and_duplicate_samples(root: Path) -> None:
    target = configured(root)["targets"]["app"]
    assert record_sample(root, "app", target, sample(False, 10))["state"] == "observing"
    first = record_sample(root, "app", target, sample(False, 9))
    assert first["state"] == "detected"
    assert record_sample(root, "app", target, sample(False, 8))["id"] == first["id"]
    assert record_sample(root, "app", target, sample(False, 15))["id"] == first["id"]
    record_sample(root, "app", target, sample(True, 7))
    recovered = record_sample(root, "app", target, sample(True, 6))
    assert recovered["state"] == "observed_recovered"
    record_sample(root, "app", target, sample(False, 5))
    assert record_sample(root, "app", target, sample(False, 4))["id"] != first["id"]


def test_stale_and_wrong_environment_samples_are_not_health(root: Path) -> None:
    target = configured(root)["targets"]["app"]
    with pytest.raises(CliError, match="stale"):
        record_sample(root, "app", target, sample(True, 1000))
    wrong = {**sample(True), "environment": "other"}
    with pytest.raises(CliError, match="another environment"):
        record_sample(root, "app", target, wrong)


def test_episode_reservation_survives_interrupted_publication(root: Path, monkeypatch) -> None:
    target = {**configured(root)["targets"]["app"], "consecutive_failures": 1}
    original = Records.put
    reserved = []

    def interrupt(self, identity, value):
        if self.directory.name == "incidents" and not reserved:
            reserved.append(identity)
            raise OSError("interrupted incident publication")
        return original(self, identity, value)

    monkeypatch.setattr(Records, "put", interrupt)
    observed = sample(False, 5)
    with pytest.raises(OSError, match="interrupted"):
        record_sample(root, "app", target, observed)
    assert record_sample(root, "app", target, observed)["id"] == reserved[0]
    assert len(Records(root / ".forge/local/maintenance/incidents").all()) == 1


def test_business_signal_and_insufficient_anomaly_baseline(root: Path) -> None:
    target = {
        **configured(root)["targets"]["app"],
        "consecutive_failures": 1,
        "signal_limits": {"backlog_age_seconds": 30},
        "anomaly": {"signal": "duration_ms", "samples": 3, "factor": 2},
    }
    assert (
        record_sample(root, "app", target, sample(True, 10, backlog_age_seconds=1, duration_ms=10))[
            "baseline"
        ]
        == "insufficient"
    )
    record_sample(root, "app", target, sample(True, 9, backlog_age_seconds=1, duration_ms=10))
    record_sample(root, "app", target, sample(True, 8, backlog_age_seconds=1, duration_ms=10))
    incident = record_sample(
        root, "app", target, sample(True, 7, backlog_age_seconds=40, duration_ms=50)
    )
    assert incident["baseline"] == "established"
    assert set(incident["reasons"]) == {"signal_limit:backlog_age_seconds", "anomaly:duration_ms"}


def test_sustained_anomalies_do_not_train_the_healthy_baseline(root: Path) -> None:
    target = {
        **configured(root)["targets"]["app"],
        "consecutive_failures": 3,
        "anomaly": {"signal": "duration_ms", "samples": 3, "factor": 2},
    }
    for seconds in (10, 9, 8):
        record_sample(root, "app", target, sample(True, seconds, duration_ms=10))
    for seconds in (7, 6, 5):
        result = record_sample(root, "app", target, sample(True, seconds, duration_ms=50))
    assert result["state"] == "detected"
    assert result["reasons"] == ["anomaly:duration_ms"]


# @forge:test_case
# id: maintenance_configuration_boundaries
# symbol: test_toggle_and_production_target_rejection
# name: Maintenance configuration boundaries
# description: Toggle real persisted configuration with compare-and-swap, reject production
#   verification and stale updates, and preserve disabled fresh-project behavior.
# verifies:
# - criterion: criterion:maintenance_environment_mode
#   description: Target modes are explicit, persisted and guarded against concurrent edits.
# - criterion: criterion:maintenance_no_automatic_production_mutation
#   description: Production cannot be configured as an automatic verification target.
# @forge:end
def test_toggle_and_production_target_rejection(root: Path) -> None:
    value = configured(root)
    result = set_mode(root, "dev", "shared", digest(value))
    assert result["settings"]["verification"]["dev"]["mode"] == "shared"
    with pytest.raises(CliError, match="changed"):
        set_mode(root, "dev", "isolated", digest(value))
    value["verification"]["dev"]["environment"] = "production"
    (root / ".forge/maintenance.yaml").write_text(yaml.safe_dump(value))
    with pytest.raises(CliError):
        settings(root)


def test_unconfigured_runner_is_disabled(root: Path) -> None:
    assert Runner(root).once() == {"state": "disabled"}
    assert status(root)["incidents"] == []


@pytest.mark.parametrize("role", ["regression", "verify"])
def test_acceptance_requires_forge_test_scripts(root: Path, role: str) -> None:
    value = configured(root)
    value["verification"]["dev"]["operations"][role] = "deploy/dev"
    (root / ".forge/maintenance.yaml").write_text(yaml.safe_dump(value))
    with pytest.raises(CliError, match="forge test scripts"):
        settings(root)


def test_context_exposes_unmodeled_changes_and_installed_guidance(root: Path) -> None:
    import json

    from forge_cli.views import context

    subprocess.run(["git", "init", "-q", str(root)], check=True)
    (root / "build-policy.txt").write_text("project-owned build policy")
    guidance = root / ".agents/skills/forge-test/SKILL.md"
    guidance.write_text(guidance.read_text() + "\nProject-specific change\n")
    configured(root)
    payload, invalid = context(root, ["build-policy.txt"], "Inspect build policy", "build", "json")
    assert invalid
    assert json.loads(payload)["blockers"][0]["code"] == "scope_unmapped"
    maintenance = json.loads(payload)["maintenance"]
    assert {"path": "build-policy.txt", "classification": "unmapped"} in maintenance[
        "changed_paths"
    ]
    assert any("forge-test" in message for message in maintenance["guidance_findings"])
    assert maintenance["environment_policy"]["verification"]["dev"]["journeys"] == JOURNEYS


def test_review_artifacts_reject_tampering_and_unregistered_paths(root: Path) -> None:
    import hashlib

    from forge_cli.file_records import write
    from forge_cli.maintenance import review_artifact

    job = root / ".forge/local/maintenance/candidates/INC-test"
    candidate = job / "candidate"
    report = candidate / ".forge/local/runs/run-test/report.txt"
    report.parent.mkdir(parents=True)
    report.write_text("native evidence")
    write(
        job / "review.json",
        {
            "runs": [
                {
                    "stage": "verify",
                    "tree": "candidate",
                    "id": "run-test",
                    "artifacts": ["report.txt"],
                }
            ]
        },
    )
    Records(candidate / ".forge/local/runs", "run").put(
        "run-test",
        {
            "run": {
                "id": "run-test",
                "result": {
                    "artifact_sha256": {
                        "report.txt": hashlib.sha256(report.read_bytes()).hexdigest()
                    }
                },
            }
        },
    )
    assert review_artifact(root, "INC-test", "verify", "report.txt") == report
    with pytest.raises(CliError, match="Unknown maintenance artifact"):
        review_artifact(root, "INC-test", "verify", "../secret")
    report.write_text("tampered")
    with pytest.raises(ValueError, match="changed after collection"):
        review_artifact(root, "INC-test", "verify", "report.txt")


def test_interrupted_dispatch_is_never_replayed(root: Path) -> None:
    value = configured(root)
    value.update(enabled=True, targets={})
    (root / ".forge/maintenance.yaml").write_text(yaml.safe_dump(value))
    records = Records(root / ".forge/local/maintenance/incidents")
    records.put(
        "INC-test",
        {
            "id": "INC-test",
            "dispatch": "running",
            "state": "investigating",
            "updated_at": datetime.now(UTC).isoformat(),
        },
    )
    Runner(root).once()
    assert records.get("INC-test")["dispatch"] == "unknown"


def test_dispatch_reservation_blocks_replay_after_partial_write(root: Path, monkeypatch) -> None:
    from forge_cli import maintenance

    value = configured(root)
    value["enabled"] = True
    value["targets"]["app"]["consecutive_failures"] = 1
    (root / ".forge/maintenance.yaml").write_text(yaml.safe_dump(value))
    observed = sample(False, 5)
    incident = record_sample(root, "app", value["targets"]["app"], observed)
    Records(root / ".forge/local/maintenance/dispatches").put(
        incident["id"], {"id": incident["id"], "reserved_at": observed["observed_at"]}
    )
    monkeypatch.setattr(
        maintenance,
        "operation",
        lambda *args: {"state": "succeeded", "result": {"maintenance_observation": observed}},
    )

    def forbidden(*args):
        pytest.fail("A reserved dispatch must never run again")

    monkeypatch.setattr(maintenance, "prepare_fix", forbidden)
    result = Runner(root).once()
    assert result["incidents"][0]["dispatch"] == "unknown"


# @forge:test_case
# id: maintenance_acceptance_checks
# symbol: test_inventory_runs_native_failures_and_import_rules
# name: Maintenance acceptance checks
# description: Run real Python check processes, retain logs, reject source mutations and
#   forbidden imports, and reject verification claims lacking real deployment identity.
# verifies:
# - criterion: criterion:maintenance_acceptance_gate
#   description: Native failures and altered source cannot pass the acceptance inventory.
# - criterion: criterion:maintenance_dependency_enforcement
#   description: Actual Python imports are checked against configured boundaries.
# - criterion: criterion:maintenance_real_environment_evidence
#   description: Mismatched or substituted deployment evidence cannot count as real verification.
# @forge:end
def test_inventory_runs_native_failures_and_import_rules(root: Path) -> None:
    (root / "source.py").write_text("import forbidden.module\n")
    subprocess.run(["git", "init", "-q", str(root)], check=True)
    policy = {
        "version": 1,
        "checks": {
            "native": {"kind": "native", "command": [sys.executable, "-c", "print('real check')"]}
        },
        "dependencies": [{"paths": ["*.py"], "forbid": ["forbidden.*"]}],
    }
    (root / ".forge/checks.yaml").write_text(yaml.safe_dump(policy))
    result = run_checks(root)
    assert result["state"] == "failed"
    assert result["dependencies"][0]["code"] == "forbidden_import"
    assert result["checks"][0]["state"] == "passed"
    policy["dependencies"] = []
    policy["checks"]["native"]["command"] = [sys.executable, "-c", "raise SystemExit(7)"]
    assert run_checks(root, policy)["checks"][0]["exit_code"] == 7


def test_unattended_checks_receive_only_explicit_environment(root: Path, monkeypatch) -> None:
    subprocess.run(["git", "init", "-q", str(root)], check=True)
    monkeypatch.setenv("FORGE_TEST_PRIVATE_TOKEN", "must-not-reach-candidate")
    monkeypatch.setenv("FORGE_TEST_ALLOWED", "configured")
    policy = {
        "version": 1,
        "checks": {
            "native": {
                "kind": "native",
                "command": [
                    sys.executable,
                    "-c",
                    "import os; assert 'FORGE_TEST_PRIVATE_TOKEN' not in os.environ; "
                    "assert os.environ['FORGE_TEST_ALLOWED'] == 'configured'",
                ],
            }
        },
    }
    result = run_checks(root, policy, env_names=["FORGE_TEST_ALLOWED"])
    assert result["checks"][0]["state"] == "passed"


def test_gate_rejects_source_mutation(root: Path) -> None:
    subprocess.run(["git", "init", "-q", str(root)], check=True)
    policy = {
        "version": 1,
        "checks": {
            "native": {
                "kind": "native",
                "command": [sys.executable, "-c", "open('source.py','w').write('changed')"],
            }
        },
    }
    # Git has no commit, so source identity must still report source comparison unavailable.
    (root / ".forge/checks.yaml").write_text(yaml.safe_dump(policy))
    assert inventory(root) == policy
    from test_execution_integrity import commit

    commit(root)
    result = run_checks(root)
    assert result["state"] == "failed" and result["source_unchanged"] is False


def test_verification_rejects_substitutes_and_missing_identity() -> None:
    identity = {"incident": "INC-test", "stage": "verify", "deployment": "deployed"}
    result = {
        "verification": {
            **identity,
            "revision": "a" * 40,
            "dependencies_real": False,
            "material_differences": False,
            "differences": [],
            "journeys": [{**JOURNEYS[0], "test_ids": ["native"], "artifacts": ["report"]}],
            "services": {"app": {"mode": "real", "target": "configured-dev", "revision": "a" * 40}},
        },
        "tests": [{"id": "native", "status": "passed"}],
        "artifact_sha256": {"report": "hash"},
    }
    with pytest.raises(CliError, match="Real-environment"):
        verification_evidence({"result": result}, identity, "a" * 40, JOURNEYS)
    result["verification"]["dependencies_real"] = True
    assert verification_evidence({"result": result}, identity, "a" * 40, JOURNEYS)
    with pytest.raises(CliError, match="identity"):
        verification_evidence(
            {"result": result}, {**identity, "deployment": "different"}, "a" * 40, JOURNEYS
        )


# @forge:test_case
# id: maintenance_connected_evidence_gate
# symbol: test_split_or_incomplete_tests_cannot_claim_connected_e2e
# name: Connected journey evidence gate
# description: Reject successful native tests that omit the connected infrastructure journey.
# verifies:
# - criterion: criterion:maintenance_connected_journey
#   description: Split or incomplete evidence cannot establish full user flow acceptance.
# @forge:end
@pytest.mark.parametrize(
    "missing", ["journeys", "services", "steps", "readbacks", "artifacts", "split_cases"]
)
def test_split_or_incomplete_tests_cannot_claim_connected_e2e(missing: str) -> None:
    identity = {"incident": "INC-test", "stage": "verify", "deployment": "deployed"}
    observed = {
        **identity,
        "revision": "a" * 40,
        "dependencies_real": True,
        "material_differences": False,
        "differences": [],
        "journeys": [{**JOURNEYS[0], "test_ids": ["browser"], "artifacts": ["trace"]}],
        "services": {"app": {"mode": "real", "target": "dev", "revision": "a" * 40}},
    }
    if missing == "split_cases":
        observed["journeys"][0]["test_ids"] = ["browser", "database"]
    elif missing in {"journeys", "services"}:
        observed.pop(missing)
    else:
        observed["journeys"][0].pop(missing)
    run = {
        "result": {
            "verification": observed,
            "tests": [{"id": case, "status": "passed"} for case in ("browser", "database")],
            "artifact_sha256": {"trace": "hash"},
        }
    }
    with pytest.raises(CliError):
        verification_evidence(run, identity, "a" * 40, JOURNEYS)
