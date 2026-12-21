"""Verify the architecture product from clean wheels, without editable imports."""

import json
import os
import subprocess
import tempfile
import urllib.error
import urllib.request
import venv
import zipfile
from pathlib import Path


def main() -> None:
    """Check installed model tools, immutable customer files and the real read-only viewer."""
    repository = Path(__file__).resolve().parents[1]
    wheels = []
    for package in ("model", "cli"):
        found = list((repository / f"packages/{package}/dist").glob("*.whl"))
        assert len(found) == 1, f"Build exactly one {package} wheel"
        wheels.append(found[0])
    allowed = {
        "__init__",
        "__main__",
        "common",
        "dashboard",
        "http",
        "installation",
        "main",
        "native",
        "project",
        "snapshot",
        "views",
    }
    with zipfile.ZipFile(wheels[1]) as archive:
        for name in archive.namelist():
            if (
                name.startswith("forge_cli/")
                and name.count("/") == 1
                and name.endswith(".py")
            ):
                assert Path(name).stem in allowed, name
            assert not any(
                part in name.split("/") for part in ("worker", "contracts", "templates")
            ), name
            assert not name.endswith("forge-model.json"), name
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)
        env = {
            k: v
            for k, v in os.environ.items()
            if k not in {"PYTHONPATH", "PYTHONHOME"} and not k.startswith("FORGE_")
        }
        env["FORGE_HOME"] = str(root / "private-forge")
        environment = root / "venv"
        venv.create(environment, with_pip=True)
        python = environment / "bin/python"
        subprocess.run(
            [str(python), "-m", "pip", "install", *map(str, wheels)],
            env=env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                str(python),
                "-c",
                (
                    "import forge_cli,forge_model; from pathlib import Path; "
                    f"assert all(Path(m.__file__).resolve().is_relative_to(Path({str(environment)!r}).resolve()) "
                    "for m in (forge_cli,forge_model))"
                ),
            ],
            cwd=root,
            env=env,
            check=True,
        )
        project = root / "project"
        project.mkdir()
        subprocess.run(
            ["git", "init", "-b", "main"],
            cwd=project,
            check=True,
            capture_output=True,
            env=env,
        )
        command = [str(environment / "bin/forge"), "--project", str(project)]
        for args in (
            ["init", "--agent", "codex", "--agent", "claude"],
            ["doctor"],
            ["check"],
            ["model", "export"],
            ["context"],
        ):
            result = subprocess.run(
                [*command, *args, "--json"],
                cwd=root,
                env=env,
                capture_output=True,
                text=True,
                check=True,
            )
            json.loads(result.stdout)
        # Prove new authoring/discovery APIs are present in the installed wheels.
        (project / ".forge/specifications/local.md").write_text(
            "---\nid: local_design\nname: Local design\napplies_to: [system:project]\n"
            "requirements:\n- id: local_reads\n  name: Local model reads\n"
            "  statement: Read architecture locally.\n  acceptance_criteria: []\n---\n"
            "Shared design explanation.\n"
        )
        (project / ".forge/decisions.yaml").write_text(
            "schema_version: 1.0.0\ndecisions:\n- id: local_choice\n"
            "  from: requirement:local_reads\n  to: system:project\n"
            "  description: Keep model reads local.\n"
        )
        plan = json.loads(
            subprocess.check_output(
                [*command, "model", "migrate-layout", "--json"],
                cwd=root,
                env=env,
                text=True,
            )
        )
        subprocess.run(
            [
                *command,
                "model",
                "migrate-layout",
                "--write",
                "--expected-digest",
                plan["expected_digest"],
                "--json",
            ],
            cwd=root,
            env=env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        index = json.loads(
            subprocess.check_output(
                [
                    *command,
                    "context",
                    "--task",
                    "local reads",
                    "--limit",
                    "2",
                    "--json",
                ],
                cwd=root,
                env=env,
                text=True,
            )
        )
        assert index["format_version"] == "3.0.0" and "records" not in index
        assert index["selection"]["returned"] <= 2
        detail = json.loads(
            subprocess.check_output(
                [*command, "model", "show", "requirement:local_reads", "--json"],
                cwd=root,
                env=env,
                text=True,
            )
        )
        assert detail["location"]["file"] == ".forge/requirements/local_reads.md"
        expected_skills = {
            "forge",
            "forge-setup",
            "forge-architect",
            "forge-hydrate",
            "forge-model-maintain",
            "forge-review",
        }
        for agent in (".agents", ".claude"):
            assert {
                p.parent.name for p in (project / agent / "skills").glob("*/SKILL.md")
            } == expected_skills
        assert not (project / ".forge/scripts").exists()
        assert not (project / ".forge/operations.yaml").exists()
        for skill in (repository / "skills").iterdir():
            if not (skill / "SKILL.md").is_file():
                continue
            for resource in skill.rglob("*"):
                if resource.is_file() and "__pycache__" not in resource.parts:
                    for agent in (".agents", ".claude"):
                        installed = (
                            project
                            / agent
                            / "skills"
                            / resource.relative_to(repository / "skills")
                        )
                        assert installed.read_bytes() == resource.read_bytes(), (
                            installed
                        )
        # Existing factory state is preserved as opaque customer data, never loaded.
        old = project / ".forge/local/runs.sqlite3"
        old.write_bytes(b"preserve existing customer history")
        operation = project / ".forge/operations.yaml"
        operation.write_text("customer-owned legacy configuration\n")
        authored = project / "application.py"
        authored.write_text('print("customer-owned source")\n')
        preserved = {
            p: p.read_bytes()
            for p in project.rglob("*")
            if p.is_file() and ".git" not in p.relative_to(project).parts
        }
        for args in (
            ["uninstall", "-y", "forge-workbench-cli"],
            ["install", str(wheels[1])],
        ):
            subprocess.run(
                [str(python), "-m", "pip", *args],
                cwd=root,
                env=env,
                check=True,
                stdout=subprocess.DEVNULL,
            )
            assert all(p.read_bytes() == data for p, data in preserved.items())
        subprocess.run(
            [*command, "init", "--agent", "codex", "--agent", "claude", "--json"],
            cwd=root,
            env=env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        assert all(p.read_bytes() == data for p, data in preserved.items())
        script = project / ".forge/scripts/test/dev.sh"
        script.parent.mkdir(parents=True)
        script.write_text("#!/bin/bash\nprintf 'native-output\\n'\nexit 7\n")
        forwarded = subprocess.run(
            [*command, "test", "dev"],
            cwd=root,
            env=env,
            text=True,
            capture_output=True,
            check=False,
        )
        assert forwarded.returncode == 7 and forwarded.stdout == "native-output\n"
        listing = json.loads(
            subprocess.check_output(
                [*command, "test", "--list", "--json"], cwd=root, env=env, text=True
            )
        )
        assert listing["targets"][0]["target"] == "dev"
        for name in ("run", "work", "runs", "cloud", "maintenance"):
            result = subprocess.run(
                [*command, name],
                cwd=root,
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            assert result.returncode == 2 and "Traceback" not in result.stderr, name
        process = subprocess.Popen(
            [
                str(python),
                "-m",
                "forge_cli.dashboard",
                str(project),
                "0",
                "--parent-stdin",
            ],
            cwd=root,
            env=env,
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        try:
            assert process.stdout is not None
            port = json.loads(process.stdout.readline())["port"]
            origin = f"http://127.0.0.1:{port}"
            with urllib.request.urlopen(origin + "/api/health", timeout=10) as response:
                health = json.load(response)
                assert (
                    health["service"] == "forge-model-viewer"
                    and health["mode"] == "read-only"
                )
            with urllib.request.urlopen(origin + "/", timeout=10) as response:
                assert b"<html" in response.read()
            with urllib.request.urlopen(
                origin + "/forge-model.json", timeout=30
            ) as response:
                snapshot = json.load(response)
                assert snapshot["model"]["system"]["id"] == "project"
                assert (
                    "test_evidence" not in snapshot
                    and "deployment_evidence" not in snapshot
                )
            for path, method, status in [
                ("/api/forge/work", "GET", 404),
                ("/api/forge/test", "POST", 405),
            ]:
                try:
                    urllib.request.urlopen(
                        urllib.request.Request(origin + path, method=method), timeout=10
                    )
                    raise AssertionError(f"Retired endpoint accepted: {path}")
                except urllib.error.HTTPError as error:
                    assert error.code == status
        finally:
            process.terminate()
            try:
                process.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                process.kill()
                process.communicate(timeout=5)
        assert all(p.read_bytes() == data for p, data in preserved.items())
        # Installed defaults must enforce the new verification contract, not just parse flags.
        for relative in (
            "forge/references/verification.md",
            "forge-architect/references/security-design.md",
            "forge-architect/references/verification-design.md",
        ):
            assert (project / ".agents/skills" / relative).is_file()
        (project / ".forge/containers/unverified.yaml").write_text(
            "schema_version: 1.0.0\ncontainer:\n  id: unverified\n"
            "  name: Unverified application\n  system: system:project\n"
            "  kind: application\n  responsibilities: [Serve requests]\n  source_roots: []\n"
        )
        audit = subprocess.run(
            [*command, "check", "--verification", "--json"],
            cwd=root,
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        assert audit.returncode == 1, audit.stdout + audit.stderr
        assert any(
            finding["ref"] == "container:unverified"
            and finding["code"] == "verification_declaration_missing"
            for finding in json.loads(audit.stdout)["findings"]
        )
        print(
            "Clean wheels: model CLI, both skill suites, customer-data preservation, "
            "verification enforcement, packaged read-only viewer and retired-command rejection passed"
        )


if __name__ == "__main__":
    main()
# @forge:code
# id: verify_cli_package
# symbol: main
# name: Verify architecture CLI package
# description: Install clean wheels and verify model tools, read-only assets and preserved
#   customer files.
# component: component:repository_release_tools
# verification:
#   required: []
#   additional:
#   - type: system.happy
#     environment: live
#   exceptions:
#   - type: unit.happy
#     reason: This record is a native verification harness. Its positive contract
#       is executed against actual build artifacts and services; unit-level reimplementations
#       would not establish that contract.
#     owner: Forge maintainers
#     review_condition: Reusable production logic is extracted from the verification
#       harness.
#   - type: unit.negative
#     reason: This record is a native verification harness. Its positive contract
#       is executed against actual build artifacts and services; unit-level reimplementations
#       would not establish that contract.
#     owner: Forge maintainers
#     review_condition: Reusable production logic is extracted from the verification
#       harness.
# @forge:end
# @forge:test_case
# component: component:repository_release_tools
# description: Install released wheels in isolation and verify package contents and
#   local viewer assets.
# id: architecture_clean_wheel_acceptance
# name: Architecture clean-wheel acceptance
# symbol: main
# verifies:
# - criterion: criterion:architecture_package_boundary
#   description: Reject factory modules and resources and compare both installed skill
#     suites.
# environment:
#   mode: live
#   profile: local_process
# execution:
#   target: package_system
# covers:
# - subject: code:verify_cli_package
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# - subject: criterion:architecture_package_boundary
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and
#     the indicated rejected, absent or failure conditions.
# @forge:end
