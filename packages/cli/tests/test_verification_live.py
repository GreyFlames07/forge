"""Connected enforcement through real CLI processes, native scripts and the loopback viewer."""

import copy
import json
import os
import selectors
import shlex
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

import yaml

from forge_cli.project import initialize


def test_live_conditional_verification_roundtrip(tmp_path: Path) -> None:
    """Observe fail-closed gates over real process/HTTP boundaries after model mutations."""
    root = tmp_path / "live project"
    initialize(root, ["codex"])
    system_path = root / ".forge/system.yaml"
    system = yaml.safe_load(system_path.read_text())
    system["system"]["verification_policy"]["environments"] = {
        "local": {
            "mode": "live",
            "preflight": "ready",
            "dependencies": {"container:local_cli": "real"},
        },
        "isolated": {"mode": "isolated", "dependencies": {}},
    }
    system_path.write_text(yaml.safe_dump(system, sort_keys=False))
    (root / ".forge/containers/local_cli.yaml").write_text(
        yaml.safe_dump(
            {
                "schema_version": "1.0.0",
                "container": {
                    "id": "local_cli",
                    "name": "Local Forge processes",
                    "system": "system:project",
                    "kind": "application",
                    "responsibilities": ["Evaluate modeled condition cases"],
                    "source_roots": [],
                    "verification": {"required": []},
                },
            }
        )
    )
    flow_path = root / ".forge/flows/evaluate.yaml"
    edge = {
        "id": "both",
        "step": "done",
        "condition": "Both predicates hold",
        "condition_design": {
            "predicates": [
                {"id": "first", "description": "First modeled Boolean value"},
                {"id": "second", "description": "Second modeled Boolean value"},
            ],
            "expression": "first and second",
        },
        "verification": {"required": []},
    }
    flow = {
        "schema_version": "1.0.0",
        "flow": {
            "id": "evaluate",
            "name": "Evaluate modeled condition cases",
            "level": "container",
            "scope": "system:project",
            "description": "Exercise the real Forge conditional evaluator",
            "trigger": {"description": "Read a modeled condition case"},
            "inputs": [],
            "outcomes": ["Every predicate vector has the correct expected transition result"],
            "steps": [
                {
                    "id": identity,
                    "name": identity,
                    "description": "Read the modeled condition result",
                    "performs": "container:local_cli",
                    "inputs": [],
                    "outputs": [],
                    "code": [],
                    "next": [edge] if identity == "read" else [],
                    "verification": {"required": []},
                }
                for identity in ["read", "done"]
            ],
            "verification": {"required": []},
        },
    }
    flow_path.write_text(yaml.safe_dump(flow, sort_keys=False))
    branch = "flow:evaluate/step:read/branch:both"
    source = root / "tests/test_cases.py"
    source.parent.mkdir()
    # This native test actually runs: it reads the real viewer and checks every case
    # through the actual CLI. These fixture records do not claim broader flow readiness.
    source.write_text("""import json, os, subprocess, sys, urllib.request

def test_live_vectors():
    url = os.environ["CASE_VIEWER"] + "/forge-model.json"
    with urllib.request.urlopen(url, timeout=10) as response:
        snapshot = json.load(response)
    assert snapshot["model"]["system"]["id"] == "project"
    vectors = [("f_f", False, False), ("f_t", False, True),
               ("t_f", True, False), ("t_t", True, True)]
    for case, first, second in vectors:
        ref = "flow:evaluate/step:read/branch:both/case:" + case
        command = [sys.executable, "-m", "forge_cli", "model", "show", ref, "--json"]
        run = subprocess.run(command, capture_output=True, text=True, timeout=15)
        assert run.returncode == 0, run.stdout + run.stderr
        record = json.loads(run.stdout)["record"]
        assert record["values"] == {"first": first, "second": second}
        assert record["expected_taken"] is (first and second)
""")
    mapping = {
        "id": "live_vectors",
        "name": "Real viewer and CLI condition vectors",
        "description": "Read all Boolean vectors through actual HTTP and CLI interfaces",
        "symbol": "test_live_vectors",
        "verifies": [],
        "environment": {"mode": "live", "profile": "local"},
        "execution": {"target": "vectors"},
        "covers": [
            {
                "subject": branch + "/case:" + case,
                "types": ["system.condition"],
                "description": "Read actual values and assert the expected transition outcome",
            }
            for case in ["f_f", "f_t", "t_f", "t_t"]
        ],
    }
    body = source.read_text()

    def write_mapping(value: dict[str, Any]) -> None:
        source.write_text(
            body
            + "\n# @forge:test_case\n"
            + "\n".join("# " + line for line in yaml.safe_dump(value, sort_keys=False).splitlines())
            + "\n# @forge:end\n"
        )

    write_mapping(mapping)
    scripts = root / ".forge/scripts/test"
    scripts.mkdir(parents=True, exist_ok=True)
    (scripts / "vectors.sh").write_text(
        "set -eu\n"
        + shlex.quote(sys.executable)
        + " -m pytest tests/test_cases.py -q\n"
        + "printf 'native-vector-test-passed\\n'\n"
    )
    process: subprocess.Popen[str] | None = None

    def start() -> str:
        nonlocal process
        process = subprocess.Popen(
            [sys.executable, "-m", "forge_cli.dashboard", str(root), "0", "--parent-stdin"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        try:
            assert process.stdout
            with selectors.DefaultSelector() as selector:
                selector.register(process.stdout, selectors.EVENT_READ)
                assert selector.select(15), "Viewer did not announce readiness"
            line = process.stdout.readline()
            assert line, "Viewer exited before announcing readiness"
            port = json.loads(line)["port"]
            return f"http://127.0.0.1:{port}"
        except Exception as error:
            if process.poll() is None:
                process.terminate()
            try:
                output, diagnostic = process.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                output, diagnostic = process.communicate(timeout=5)
            raise AssertionError(f"{error}\n{output}\n{diagnostic}") from error

    def invoke(*args: str) -> subprocess.CompletedProcess[str]:
        return subprocess.run(
            [sys.executable, "-m", "forge_cli", "--project", str(root), *args],
            cwd=root,
            env={**os.environ, "CASE_VIEWER": origin},
            capture_output=True,
            text=True,
            timeout=45,
            check=False,
        )

    def read_snapshot() -> dict[str, Any]:
        with urllib.request.urlopen(origin + "/forge-model.json", timeout=15) as response:
            assert response.status == 200
            return json.load(response)

    def condition_errors(snapshot: dict[str, Any]) -> list[dict[str, Any]]:
        return [
            finding
            for finding in snapshot["findings"]
            if finding["severity"] == "error"
            and ("/case:" in finding["ref"] or finding["code"] == "verification_condition_design")
        ]

    def set_preflight() -> None:
        probe = (
            "import urllib.request; "
            f"r=urllib.request.urlopen({origin + '/api/health'!r}, timeout=2); "
            "assert r.status == 200; "
            "from pathlib import Path; Path('preflight-ran').touch(); print('real-viewer-ready')"
        )
        (scripts / "ready.sh").write_text(
            "set -eu\n" + shlex.quote(sys.executable) + " -c " + shlex.quote(probe) + "\n"
        )

    origin = start()
    try:
        set_preflight()
        initial = read_snapshot()
        assert not condition_errors(initial)
        # Broad flow design is deliberately incomplete fixture input, never waived or
        # represented as globally ready. Check the specific mutation's added failure.
        assert any(f["code"] == "verification_uncovered" for f in initial["findings"])
        missing = copy.deepcopy(mapping)
        missing["covers"] = [
            row for row in missing["covers"] if row["subject"] != branch + "/case:f_t"
        ]
        write_mapping(missing)
        for strict_args in [
            ("check", "--json"),
            ("check", "--verification", "--json"),
            ("model", "validate", "--verification", "--json"),
        ]:
            run = invoke(*strict_args)
            assert run.returncode != 0
            assert any(
                f["ref"] == branch + "/case:f_t" for f in condition_errors(json.loads(run.stdout))
            )
        doctor = invoke("doctor", "--verification", "--json")
        assert doctor.returncode != 0 and json.loads(doctor.stdout)["ok"] is False
        assert any(f["ref"] == branch + "/case:f_t" for f in condition_errors(read_snapshot()))
        write_mapping(mapping)
        assert not condition_errors(read_snapshot())
        context = invoke("context", "--scope", branch + "/case:f_t", "--json")
        assert context.returncode in {0, 1}, context.stdout + context.stderr
        payload = json.loads(context.stdout)
        assert not payload["missing_scopes"]
        assert any(
            row["ref"] == branch + "/case:f_t" and row["location"]["file"]
            for rows in payload["index"].values()
            for row in rows
        )
        # Static reads must not execute a preflight or native test.
        assert "real-viewer-ready" not in context.stdout
        assert not (root / "preflight-ran").exists()
        refused = invoke("test", "vectors")
        assert refused.returncode != 0 and "native-vector-test-passed" not in refused.stdout
        run = invoke("test", "--environment", "local", "vectors")
        assert run.returncode == 0, run.stdout + run.stderr
        assert "real-viewer-ready" in run.stdout and "native-vector-test-passed" in run.stdout
        assert (root / "preflight-ran").is_file()
        isolated = copy.deepcopy(mapping)
        isolated["environment"] = {"mode": "isolated", "profile": "isolated"}
        write_mapping(isolated)
        snapshot = read_snapshot()
        assert len(condition_errors(snapshot)) == 4
        assert any(f["code"] == "verification_test_environment" for f in snapshot["findings"])
        write_mapping(mapping)
        for path in [scripts / "vectors.sh", scripts / "ready.sh"]:
            content = path.read_text()
            path.unlink()
            snapshot = read_snapshot()
            assert any(f["code"] == "verification_test_source" for f in snapshot["findings"])
            assert len(condition_errors(snapshot)) == 4
            path.write_text(content)
        infeasible = [
            {
                "case": case,
                "reason": "Not reachable",
                "owner": "Fixture owner",
                "review_condition": "Invariant changes",
            }
            for case in ["f_f", "f_t", "t_f", "t_t"]
        ]
        edge["condition_design"]["infeasible"] = infeasible
        flow_path.write_text(yaml.safe_dump(flow, sort_keys=False))
        assert any(
            f["code"] == "verification_condition_design" for f in condition_errors(read_snapshot())
        )
        edge["condition_design"].pop("infeasible")
        flow_path.write_text(yaml.safe_dump(flow, sort_keys=False))
        for substitution in ["mock", "stub"]:
            system["system"]["verification_policy"]["environments"]["local"]["dependencies"][
                "container:local_cli"
            ] = substitution
            system_path.write_text(yaml.safe_dump(system, sort_keys=False))
            assert len(condition_errors(read_snapshot())) == 4
        system["system"]["verification_policy"]["environments"]["local"]["dependencies"][
            "container:local_cli"
        ] = "real"
        system_path.write_text(yaml.safe_dump(system, sort_keys=False))
        # Unsafe design is rejected without executing a Python expression.
        edge["condition_design"]["expression"] = "__import__('pathlib').Path('executed').touch()"
        flow_path.write_text(yaml.safe_dump(flow, sort_keys=False))
        assert any(
            f["code"] == "verification_condition_design" for f in condition_errors(read_snapshot())
        )
        assert not (root / "executed").exists()
        edge["condition_design"]["expression"] = "first and second"
        flow_path.write_text(yaml.safe_dump(flow, sort_keys=False))
        before = {p: p.read_bytes() for p in [source, flow_path, system_path]}
        assert process
        process.terminate()
        process.communicate(timeout=10)
        (root / "preflight-ran").unlink()
        unavailable = invoke("test", "--environment", "local", "vectors")
        assert unavailable.returncode != 0
        assert "native-vector-test-passed" not in unavailable.stdout
        assert not (root / "preflight-ran").exists()
        try:
            urllib.request.urlopen(origin + "/api/health", timeout=2)
        except (urllib.error.URLError, TimeoutError):
            pass
        else:
            raise AssertionError("Stopped infrastructure unexpectedly remained available")
        origin = start()
        set_preflight()
        assert not condition_errors(read_snapshot())
        recovered = invoke("test", "--environment", "local", "vectors")
        assert recovered.returncode == 0, recovered.stdout + recovered.stderr
        assert all(p.read_bytes() == value for p, value in before.items())
        assert not (root / ".forge/local/runs.sqlite3").exists()
    finally:
        if process and process.poll() is None:
            process.terminate()
            process.communicate(timeout=10)


# @forge:test_case
# id: live_conditional_enforcement
# name: Live conditional verification enforcement and recovery
# description: Real CLI, HTTP viewer, filesystem, pytest and Bash test missing false
#   vectors, rejected substitutions and unsafe logic; loss of the real viewer blocks
#   native execution and restart recovers without changing authored inputs.
# symbol: test_live_conditional_verification_roundtrip
# verifies:
# - criterion: criterion:conditional_verification_live_gate
#   description: Exercise actual CLI and HTTP boundaries plus real preflight failure/recovery.
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: local_system
# covers:
# - subject: criterion:conditional_verification_live_gate
#   types: [system.happy, system.negative, resilience.recovery, data.correctness]
#   description: Observe missing mappings via CLI/HTTP; refuse unavailable infrastructure,
#     recover after restart and preserve authored model bytes.
# - subject: code:enumerate_condition_cases
#   types: [system.happy, system.negative]
#   description: Actual processes and HTTP report correct vectors and reject unsafe expressions.
# @forge:end
