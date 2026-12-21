"""Native customer installation from the actual website and self-contained runtime."""

from __future__ import annotations

import base64
import copy
import csv
import fcntl
import hashlib
import importlib.util
import io
import json
import os
import shutil
import signal
import socket
import subprocess
import time
import urllib.request
import zipfile
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[3]
pytestmark = pytest.mark.skipif(
    os.environ.get("FORGE_INSTALL_E2E") != "1",
    reason="Run the configured customer-install-e2e check for real runtime/website installation",
)


def run(
    args: list[str],
    env: dict[str, str] | None = None,
    cwd: Path | None = None,
    success: bool = True,
) -> subprocess.CompletedProcess[str]:
    """Run a real process without an implicit shell, retaining bounded failure diagnostics."""
    result = subprocess.run(
        args, env=env, cwd=cwd or ROOT, capture_output=True, text=True, timeout=300, check=False
    )
    if success:
        assert result.returncode == 0, (args, result.stdout[-3000:], result.stderr[-3000:])
    return result


def patch_release(wheels: Path, output: Path) -> Path:
    """Build a controlled next-version wheel and real bundled runtime for upgrade acceptance."""
    model = next((ROOT / "packages/model/dist").glob("*.whl"))
    cli = next((ROOT / "packages/cli/dist").glob("*.whl"))
    for package in ["model", "cli"]:
        (wheels / f"packages/{package}/dist").mkdir(parents=True)
    shutil.copyfile(model, wheels / "packages/model/dist" / model.name)
    with zipfile.ZipFile(cli) as archive:
        from email.parser import BytesParser

        metadata_name = next(
            name
            for name in archive.namelist()
            if name.count("/") == 1 and name.endswith(".dist-info/METADATA")
        )
        version = str(BytesParser().parsebytes(archive.read(metadata_name))["Version"])
        major, minor, patch = map(int, version.split("."))
        updated = f"{major}.{minor}.{patch + 1}"
        filename = cli.name.replace(version, updated)
        rows = []
        with zipfile.ZipFile(wheels / "packages/cli/dist" / filename, "w") as rebuilt:
            for info in archive.infolist():
                if info.filename.endswith(".dist-info/RECORD"):
                    continue
                data = archive.read(info.filename)
                name = info.filename.replace(
                    f"forge_workbench_cli-{version}.dist-info/",
                    f"forge_workbench_cli-{updated}.dist-info/",
                )
                if name == "forge_cli/__init__.py":
                    data = data.replace(
                        f'__version__ = "{version}"'.encode(), f'__version__ = "{updated}"'.encode()
                    )
                if name.endswith(".dist-info/METADATA"):
                    data = data.replace(
                        f"Version: {version}\n".encode(), f"Version: {updated}\n".encode()
                    )
                metadata = copy.copy(info)
                metadata.filename = name
                rebuilt.writestr(metadata, data)
                digest = (
                    base64.urlsafe_b64encode(hashlib.sha256(data).digest()).rstrip(b"=").decode()
                )
                rows.append([name, "sha256=" + digest, str(len(data))])
            record = f"forge_workbench_cli-{updated}.dist-info/RECORD"
            rows.append([record, "", ""])
            stream = io.StringIO()
            csv.writer(stream, lineterminator="\n").writerows(rows)
            rebuilt.writestr(record, stream.getvalue())
    spec = importlib.util.spec_from_file_location(
        "customer_release_builder", ROOT / "scripts/build_customer_release.py"
    )
    assert spec and spec.loader
    builder = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(builder)
    builder.build(wheels, output)
    return next(output.glob("*.txt"))


# @forge:test_case
# description: Serve the actual built static Pages website and a release-asset redirect fixture
#   on loopback, copy its command in Chromium and execute without Python or uv on PATH. Initialize
#   a durable project, open its packaged dashboard, upgrade a real runtime to a controlled
#   next-version
#   wheel, reject corrupt/mismatched releases and active-process removal, uninstall and reinstall
#   while retaining project skills, shell edits and user state.
# id: customer_install_connected_journey
# name: Customer Install Connected Journey
# verifies:
# - criterion: criterion:customer_install_lifecycle
#   description: Assert the stated acceptance behaviour through the implementation.
# - criterion: criterion:github_pages_installation
#   description: Assert the stated acceptance behaviour through the implementation.
# environment:
#   mode: live
#   profile: local_distribution
# execution:
#   target: install
# covers:
# - subject: code:commercial_site_main
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and the indicated
#     rejected, absent or failure conditions.
# - subject: flow:install_open_source_forge
#   types:
#   - system.happy
#   - system.negative
#   - system.persisted_outcome
#   - system.critical_path
#   - system.pairwise
#   - data.correctness
#   - security.allowed
#   - security.denied
#   - resilience.retry
#   - resilience.recovery
#   - operational.synthetic
#   - operational.canary
#   description: Use the actual website and native runtimes; test all manifest-coordinate/checksum
#     pairs in isolated cohorts, repeat rejected installs, recover, browser-probe a valid canary
#     before promoting the original user, and verify byte-preserved state across upgrade,
#     uninstall and reinstall.
# - subject: criterion:customer_install_lifecycle
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and the indicated
#     rejected, absent or failure conditions.
# - subject: criterion:github_pages_installation
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and the indicated
#     rejected, absent or failure conditions.
# - subject: code:build_customer_runtime
#   types:
#   - system.happy
#   description: The suite exercises this implementation with expected outcomes and the indicated
#     rejected, absent or failure conditions.
# - subject: flow:install_open_source_forge/step:website
#   types:
#   - system.happy
#   - system.negative
#   description: Exercise actual website 200/404 responses, valid/corrupt archive delivery and
#     activation, and the packaged browser/model endpoint with accepted reads and rejected
#     writes/foreign
#     hosts.
# - subject: flow:install_open_source_forge/step:download
#   types:
#   - system.happy
#   - system.negative
#   description: Exercise actual website 200/404 responses, valid/corrupt archive delivery and
#     activation, and the packaged browser/model endpoint with accepted reads and rejected
#     writes/foreign
#     hosts.
# - subject: flow:install_open_source_forge/step:install
#   types:
#   - system.happy
#   - system.negative
#   description: Exercise actual website 200/404 responses, valid/corrupt archive delivery and
#     activation, and the packaged browser/model endpoint with accepted reads and rejected
#     writes/foreign
#     hosts.
# - subject: flow:install_open_source_forge/step:dashboard
#   types:
#   - system.happy
#   - system.negative
#   description: Exercise actual website 200/404 responses, valid/corrupt archive delivery and
#     activation, and the packaged browser/model endpoint with accepted reads and rejected
#     writes/foreign
#     hosts.
# symbol: test_customer_installs_upgrades_and_uninstalls_from_the_website
# @forge:end
def test_customer_installs_upgrades_and_uninstalls_from_the_website(tmp_path: Path) -> None:
    artifacts = Path(os.environ["FORGE_INSTALL_ARTIFACTS"])
    artifacts.mkdir(parents=True, exist_ok=True)
    published = tmp_path / "published"
    shutil.copytree(Path(os.environ["FORGE_CUSTOMER_RELEASE_DIR"]), published)
    manifest = next(published.glob("*.txt"))
    target = manifest.stem
    version, filename, sha = manifest.read_text().splitlines()
    home = (tmp_path / "customer home 'quoted'").resolve()
    home.mkdir()
    tools = tmp_path / "system-tools"
    tools.mkdir()
    for name in [
        "bash",
        "sh",
        "curl",
        "tar",
        "gzip",
        "ldd",
        "uname",
        "mktemp",
        "sed",
        "grep",
        "wc",
        "tr",
        "rm",
        "mkdir",
        "shasum",
        "sha256sum",
        "git",
        "getconf",
    ]:
        executable = shutil.which(name)
        if executable:
            (tools / name).symlink_to(executable)
    env = {
        key: value
        for key, value in os.environ.items()
        if not key.startswith(("FORGE_", "PYTHON", "UV_", "GIT_"))
    }
    env.update(
        HOME=str(home),
        PATH=str(tools),
        SHELL="/bin/bash",
        FORGE_HOME=str(home / "user-state"),
        GIT_CONFIG_GLOBAL="/dev/null",
        GIT_CONFIG_NOSYSTEM="1",
    )
    assert (
        run(
            ["/bin/sh", "-c", "command -v python || command -v python3 || command -v uv"],
            env,
            success=False,
        ).returncode
        != 0
    )
    (home / ".bashrc").write_text("# customer shell configuration\n")
    user_state = home / "user-state"
    user_state.mkdir()
    (user_state / "customer.keep").write_bytes(b"credential and state preservation sentinel")
    site = subprocess.Popen(
        [
            str(ROOT / "apps/marketing/node_modules/.bin/tsx"),
            str(ROOT / "apps/marketing/e2e/fixtures/distribution-server.ts"),
            str(published),
        ],
        stdout=subprocess.PIPE,
        stderr=(artifacts / "website.log").open("w"),
        text=True,
    )
    dashboard_pid = None
    try:
        assert site.stdout
        origin = json.loads(site.stdout.readline())["origin"]
        run(
            [
                "node",
                "e2e/customer-install-driver.mjs",
                "website",
                origin + "/forge/get-started/",
                str(artifacts),
            ],
            cwd=ROOT / "apps/marketing",
        )
        command = (artifacts / "copied-install-command.txt").read_text()
        installed = run(["/bin/bash", "-c", command], env)
        (artifacts / "install.log").write_text(installed.stdout + installed.stderr)
        app = home / ".local/share/forge/app"
        forge = home / ".local/bin/forge"
        assert run([str(forge), "--version"], env).stdout.strip() == f"forge {version}"
        assert (app / "current/LICENSE").read_bytes() == (ROOT / "LICENSE").read_bytes()
        help_text = run([str(forge), "--help"], env).stdout
        assert "activate" not in help_text and "login" not in help_text
        assert not list((app / "current/runtime").rglob("forge_cli/services.py"))
        assert not list((app / "current/runtime").rglob("keyring-*.dist-info"))
        shell = run(
            [
                "/bin/bash",
                "--noprofile",
                "--norc",
                "-c",
                '. "$HOME/.bashrc"; command -v forge; forge --version',
            ],
            env,
        )
        assert str(forge) in shell.stdout
        assert f"forge {version}" in shell.stdout
        project = home / "customer-project"
        project.mkdir()
        run(["git", "-C", str(project), "init", "-b", "main"], env)
        run([str(forge), "--project", str(project), "init", "--agent", "codex", "--json"], env)
        sentinel = project / ".forge/customer.keep"
        sentinel.write_text("customer project data")
        skill = project / ".agents/skills/forge/SKILL.md"
        assert skill.is_file()
        skill_bytes = skill.read_bytes()
        model_command = home / ".local/bin/forge-model"
        assert "usage:" in run([str(model_command), "--help"], env).stdout
        model_process = subprocess.Popen(
            [str(model_command), str(project)],
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )
        stopped = False
        try:
            with (app / ".runtime.lock").open("r+") as runtime_lock:
                for _ in range(1000):
                    if model_process.poll() is not None:
                        raise AssertionError(
                            "Model command exited before its runtime lease was observed"
                        )
                    try:
                        fcntl.flock(runtime_lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                    except BlockingIOError:
                        os.kill(model_process.pid, signal.SIGSTOP)
                        stopped = True
                        break
                    else:
                        fcntl.flock(runtime_lock.fileno(), fcntl.LOCK_UN)
                    time.sleep(0.001)
            assert stopped
            assert run([str(forge), "uninstall", "--json"], env, success=False).returncode != 0
        finally:
            if stopped and model_process.poll() is None:
                os.kill(model_process.pid, signal.SIGCONT)
            model_stdout, model_stderr = model_process.communicate(timeout=30)
        assert model_process.returncode == 0, model_stderr
        assert json.loads(model_stdout)["schema_version"] == "1.1.0"
        run([str(forge), "--project", str(project), "doctor", "--json"], env)
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        launched = json.loads(
            run(
                [
                    str(forge),
                    "--project",
                    str(project),
                    "launch",
                    "--port",
                    str(port),
                    "--no-browser",
                    "--json",
                ],
                env,
            ).stdout
        )
        dashboard_pid = launched["pid"]
        run(
            [
                "node",
                "e2e/customer-install-driver.mjs",
                "dashboard",
                f"http://127.0.0.1:{port}",
                str(artifacts),
            ],
            cwd=ROOT / "apps/marketing",
        )
        blocked = run([str(forge), "uninstall", "--json"], env, success=False)
        assert blocked.returncode != 0 and "stop local runners" in blocked.stdout
        assert forge.exists()
        old_release = (app / "current").resolve()
        next_manifest = patch_release(tmp_path / "patch-wheels", tmp_path / "patch-release")
        newer, new_file, new_sha = next_manifest.read_text().splitlines()
        shutil.copyfile(next_manifest.parent / new_file, published / new_file)
        manifest.write_text(next_manifest.read_text())
        # A separate canary cohort validates the candidate before the original user upgrades.
        # All version/checksum pairs use actual archive downloads, extraction and runtime checks.
        for coordinate_ok in (False, True):
            for checksum_ok in (False, True):
                canary_home = (tmp_path / f"canary-{coordinate_ok}-{checksum_ok}").resolve()
                canary_home.mkdir()
                canary_env = dict(
                    env, HOME=str(canary_home), FORGE_HOME=str(canary_home / "user-state")
                )
                declared = (
                    newer
                    if coordinate_ok
                    else f"{newer.rsplit('.', 1)[0]}.{int(newer.rsplit('.', 1)[1]) + 1}"
                )
                archive_name = f"forge-{declared}-{target}.tar.gz"
                if not (published / archive_name).exists():
                    shutil.copyfile(published / new_file, published / archive_name)
                manifest.write_text(
                    f"{declared}\n{archive_name}\n{new_sha if checksum_ok else '0' * 64}\n"
                )
                attempt = run(["/bin/bash", "-c", command], canary_env, success=False)
                canary_forge = canary_home / ".local/bin/forge"
                if coordinate_ok and checksum_ok:
                    assert attempt.returncode == 0, attempt.stdout + attempt.stderr
                    assert (
                        run([str(canary_forge), "--version"], canary_env).stdout.strip()
                        == f"forge {newer}"
                    )
                    canary_project = canary_home / "project"
                    canary_project.mkdir()
                    run([str(canary_forge), "--project", str(canary_project), "init"], canary_env)
                    with socket.socket() as listener:
                        listener.bind(("127.0.0.1", 0))
                        canary_port = listener.getsockname()[1]
                    candidate = json.loads(
                        run(
                            [
                                str(canary_forge),
                                "--project",
                                str(canary_project),
                                "launch",
                                "--port",
                                str(canary_port),
                                "--no-browser",
                                "--json",
                            ],
                            canary_env,
                        ).stdout
                    )
                    try:
                        run(
                            [
                                "node",
                                "e2e/customer-install-driver.mjs",
                                "dashboard",
                                f"http://127.0.0.1:{canary_port}",
                                str(artifacts),
                            ],
                            cwd=ROOT / "apps/marketing",
                        )
                    finally:
                        os.kill(candidate["pid"], signal.SIGTERM)
                        for _ in range(100):
                            try:
                                urllib.request.urlopen(
                                    f"http://127.0.0.1:{canary_port}/api/health", timeout=0.1
                                ).close()
                            except OSError:
                                break
                            time.sleep(0.05)
                    run([str(canary_forge), "uninstall", "--json"], canary_env)
                else:
                    assert attempt.returncode != 0, attempt.stdout
                    assert not canary_forge.exists()
                    # Repeat failure, restore the manifest and recover the actual cohort.
                    assert (
                        run(["/bin/bash", "-c", command], canary_env, success=False).returncode != 0
                    )
                    manifest.write_text(next_manifest.read_text())
                    run(["/bin/bash", "-c", command], canary_env)
                    assert (
                        run([str(canary_forge), "--version"], canary_env).stdout.strip()
                        == f"forge {newer}"
                    )
                    run([str(canary_forge), "uninstall", "--json"], canary_env)
                assert run([str(forge), "--version"], env).stdout.strip() == f"forge {version}"
                assert sentinel.read_text() == "customer project data"
        manifest.write_text(next_manifest.read_text())
        run([str(forge), "upgrade", "--json"], env)
        assert run([str(forge), "--version"], env).stdout.strip() == f"forge {newer}"
        assert (app / "current").resolve() != old_release and old_release.exists()
        assert (home / ".bashrc").read_text().count("# >>> Forge managed PATH >>>") == 1
        with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health") as response:
            assert response.status == 200
        active = (app / "current").resolve()
        bad_version = f"{newer.rsplit('.', 1)[0]}.{int(newer.rsplit('.', 1)[1]) + 1}"
        bad_file = f"forge-{bad_version}-{target}.tar.gz"
        shutil.copyfile(published / new_file, published / bad_file)
        for expected_sha, reason in [("0" * 64, "checksum mismatch"), (new_sha, "runtime failed")]:
            manifest.write_text(f"{bad_version}\n{bad_file}\n{expected_sha}\n")
            failed = run([str(forge), "upgrade", "--json"], env, success=False)
            assert failed.returncode != 0 and reason in failed.stdout
            assert (app / "current").resolve() == active
        manifest.write_text(next_manifest.read_text())
        os.kill(dashboard_pid, signal.SIGTERM)
        for _ in range(100):
            try:
                with urllib.request.urlopen(f"http://127.0.0.1:{port}/api/health", timeout=0.1):
                    pass
            except OSError:
                break
            time.sleep(0.05)
        dashboard_pid = None
        with (home / ".bashrc").open("a") as stream:
            stream.write("# customer edit after installation\n")
        run([str(forge), "uninstall", "--json"], env)
        assert not app.exists() and not forge.exists()
        assert sentinel.read_text() == "customer project data"
        assert skill.read_bytes() == skill_bytes
        assert (
            user_state / "customer.keep"
        ).read_bytes() == b"credential and state preservation sentinel"
        assert (
            home / ".bashrc"
        ).read_text() == "# customer shell configuration\n# customer edit after installation\n"
        run(["/bin/bash", "-c", command], env)
        assert run([str(forge), "--version"], env).stdout.strip() == f"forge {newer}"
        run([str(forge), "uninstall", "--json"], env)
        assert sentinel.read_text() == "customer project data"
        (artifacts / "readback.json").write_text(
            json.dumps(
                {
                    "platform": target,
                    "installed": version,
                    "upgraded": newer,
                    "client_python_on_path": False,
                    "real_website": origin,
                    "active_process_uninstall": "rejected",
                    "model_command_and_runtime_lease": "passed",
                    "corrupt_and_wrong_runtime": "rejected without switching",
                    "project_and_state": "preserved",
                    "reinstall": "passed",
                    "upgrade_artifact": (
                        "controlled next-version wheel built from the same application"
                    ),
                },
                indent=2,
            )
            + "\n"
        )
    finally:
        if dashboard_pid:
            try:
                os.kill(dashboard_pid, signal.SIGTERM)
            except ProcessLookupError:
                pass
        site.terminate()
        site.wait(timeout=10)
