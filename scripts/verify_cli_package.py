"""Install released wheels into a clean environment and test project onboarding."""

import json
import os
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
import venv
from pathlib import Path


def main() -> None:
    """Verify installed resources and public CLI without editable source imports."""
    repository = Path(__file__).resolve().parents[1]
    with tempfile.TemporaryDirectory() as temporary:
        root = Path(temporary)
        clean_env = {
            key: value
            for key, value in os.environ.items()
            if key not in {"PYTHONPATH", "PYTHONHOME"} and not key.startswith("FORGE_")
        }
        clean_env["FORGE_HOME"] = str(root / "private-forge")
        environment = root / "venv"
        venv.create(environment, with_pip=True)
        python = environment / "bin/python"
        wheels = []
        for package in ("model", "cli"):
            found = list((repository / f"packages/{package}/dist").glob("*.whl"))
            assert len(found) == 1, f"Build exactly one {package} wheel"
            wheels.append(found[0])
        subprocess.run(
            [str(python), "-m", "pip", "install", *map(str, wheels)],
            check=True,
            stdout=subprocess.DEVNULL,
            env=clean_env,
        )
        subprocess.run(
            [
                str(python),
                "-c",
                (
                    "import forge_cli, forge_model; from pathlib import Path; "
                    f"environment = Path({str(environment)!r}); "
                    "assert all(Path(module.__file__).resolve()"
                    ".is_relative_to(environment.resolve()) "
                    "for module in (forge_cli, forge_model))"
                ),
            ],
            cwd=root,
            env=clean_env,
            check=True,
        )
        project = root / "project"
        project.mkdir()
        command = [str(environment / "bin/forge"), "--project", str(project)]
        for arguments in (
            ["init", "--agent", "codex", "--agent", "claude"],
            ["doctor"],
            ["model", "export"],
            ["agent", "context"],
        ):
            result = subprocess.run(
                [*command, *arguments, "--json"],
                cwd=root,
                capture_output=True,
                text=True,
                check=True,
                env=clean_env,
            )
            json.loads(result.stdout)
        for skill in (repository / "skills").iterdir():
            if not (skill / "SKILL.md").is_file():
                continue
            for resource in skill.rglob("*"):
                if resource.is_file():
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
        for args in (
            ["init", "-b", "main"],
            ["remote", "add", "origin", "https://github.com/example/notes.git"],
        ):
            subprocess.run(
                ["git", *args],
                cwd=project,
                env=clean_env,
                check=True,
                capture_output=True,
            )
        hosted = subprocess.run(
            [
                *command,
                "launch",
                "--remote",
                "https://viewer.example",
                "--no-browser",
                "--json",
            ],
            cwd=project,
            capture_output=True,
            text=True,
            check=False,
            env=clean_env,
        )
        # With the optional cloud target, argparse can reject the URL as an invalid
        # target before reporting the retired flag. Both forms must remain rejected.
        assert hosted.returncode == 2
        assert "error:" in hosted.stderr
        assert not (project / ".forge/publishing.json").exists()
        smoke = (repository / "packages/cli/tests/smoke/operation.sh").read_text()
        for relative in ("health/dev.sh", "test/dev.sh", "deploy/staging.sh"):
            destination = project / ".forge/scripts" / relative
            destination.parent.mkdir(parents=True, exist_ok=True)
            destination.write_text(smoke)
        for arguments in (
            ["run", "health", "--dev"],
            ["test", "--dev"],
            ["deploy", "--staging", "--env", "staging"],
        ):
            result = subprocess.run(
                [*command, *arguments, "--json"],
                cwd=root,
                capture_output=True,
                text=True,
                check=True,
                timeout=15,
                env=clean_env,
            )
            run = json.loads(result.stdout)
            assert run["state"] == "succeeded", run
            inspected = subprocess.run(
                [*command, "runs", "inspect", run["id"], "--wait", "--json"],
                cwd=root,
                capture_output=True,
                text=True,
                check=True,
                timeout=15,
                env=clean_env,
            )
            assert json.loads(inspected.stdout)["state"] == "succeeded"
        malformed = subprocess.run(
            [*command, "test", "--dev", "--staging"],
            check=False,
            cwd=root,
            capture_output=True,
            text=True,
            timeout=15,
            env=clean_env,
        )
        assert malformed.returncode == 2 and "Traceback" not in malformed.stderr

        # Reinstall the distributed runtime without losing customer files or run history.
        authored = project / "application.py"
        authored.write_text('print("customer-owned source")\n')
        preserved = {
            path: path.read_bytes()
            for path in project.rglob("*")
            if path.is_file() and ".git" not in path.relative_to(project).parts
        }
        subprocess.run(
            [str(python), "-m", "pip", "uninstall", "-y", "forge-workbench-cli"],
            cwd=root,
            env=clean_env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        for path, content in preserved.items():
            assert path.read_bytes() == content, path.relative_to(project)
        subprocess.run(
            [str(python), "-m", "pip", "install", str(wheels[1])],
            cwd=root,
            env=clean_env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        subprocess.run(
            [*command, "init", "--agent", "codex", "--agent", "claude", "--json"],
            cwd=root,
            env=clean_env,
            check=True,
            stdout=subprocess.DEVNULL,
        )
        for path, content in preserved.items():
            assert path.read_bytes() == content, path.relative_to(project)
        history = subprocess.run(
            [*command, "runs", "list", "--json"],
            cwd=root,
            env=clean_env,
            check=True,
            capture_output=True,
            text=True,
        )
        assert len(json.loads(history.stdout)) == 3

        result = subprocess.run(
            [
                str(python),
                "-c",
                "from forge_cli.dashboard import assets; print(assets())",
            ],
            cwd=root,
            capture_output=True,
            text=True,
            check=True,
            env=clean_env,
        )
        assert "site-packages" in result.stdout
        subprocess.run(
            [
                str(python),
                "-c",
                (
                    "from forge_cli.cloud_image import worker_assets; "
                    "from forge_cli.project import resources; "
                    "assert (worker_assets() / 'Dockerfile').is_file(); "
                    "assert (resources() / "
                    "'contracts/execution/cloud-worker.schema.json').is_file()"
                ),
            ],
            cwd=root,
            check=True,
            env=clean_env,
        )
        # Exercise installed packages and the initialized customer script, with no source imports.
        subprocess.run(
            [
                str(python),
                "-c",
                """
import json, threading, sys
from pathlib import Path
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import yaml
from forge_cli.monitoring import run_project
from forge_cli.snapshot import export_snapshot

root = Path.cwd()
class Ready(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
server = ThreadingHTTPServer(("127.0.0.1", 0), Ready)
thread = threading.Thread(target=server.serve_forever, daemon=True)
thread.start()
try:
    path = root / ".forge/containers.yaml"
    path.write_text(yaml.safe_dump({"schema_version":"1.0.0", "containers":[{
        "id":"api", "name":"API", "system":"system:project", "kind":"application",
        "deployment":[{"environment":"dev",
            "endpoint":f"http://127.0.0.1:{server.server_port}",
            "monitoring":{"checks":[{"id":"ready", "kind":"http", "path":"/readyz",
                                     "stale_after_seconds":60}]}}]
    }], "flows":[]}))
    print("Checking packaged observation", file=sys.stderr, flush=True)
    assert run_project(root, "dev")
    print("Checking packaged snapshot", file=sys.stderr, flush=True)
    snapshot = export_snapshot(root)
    assert snapshot["deployment_evidence"]["records"][0]["checks"][0]["health"] == "healthy"
    assert "sources" in snapshot and "structure_previews" in snapshot
finally:
    server.shutdown()
    server.server_close()
    thread.join()
""",
            ],
            cwd=project,
            check=True,
            # The initialized observer itself has a 60-second runtime limit;
            # allow time for it to finish and for the snapshot check to run.
            timeout=90,
            env=clean_env,
        )
        # Serve the packaged UI and project model from the isolated installation.
        with socket.socket() as listener:
            listener.bind(("127.0.0.1", 0))
            port = listener.getsockname()[1]
        with (root / "dashboard.log").open("wb") as log:
            server = subprocess.Popen(
                [
                    str(python),
                    "-c",
                    (
                        "import faulthandler,runpy; "
                        "faulthandler.dump_traceback_later(15, repeat=True); "
                        "runpy.run_module('forge_cli.dashboard', run_name='__main__')"
                    ),
                    str(project),
                    str(port),
                ],
                cwd=root,
                env=clean_env,
                stdout=log,
                stderr=subprocess.STDOUT,
            )
            try:
                deadline = time.monotonic() + 120
                while True:
                    assert server.poll() is None, "Packaged dashboard exited"
                    try:
                        with urllib.request.urlopen(
                            f"http://127.0.0.1:{port}/api/health", timeout=1
                        ) as response:
                            assert json.load(response)["service"] == "forge-local"
                        break
                    except OSError:
                        assert time.monotonic() < deadline, (
                            "Packaged dashboard unavailable"
                        )
                        time.sleep(0.05)
                with urllib.request.urlopen(
                    f"http://127.0.0.1:{port}/", timeout=5
                ) as response:
                    assert b"<html" in response.read()
                with urllib.request.urlopen(
                    f"http://127.0.0.1:{port}/forge-model.json", timeout=30
                ) as response:
                    snapshot = json.load(response)
                    assert snapshot["model"]["project"]["system"] == "system:project"
            except Exception:
                print(
                    (root / "dashboard.log").read_text(errors="replace"),
                    file=sys.stderr,
                )
                raise
            finally:
                server.terminate()
                try:
                    server.wait(timeout=10)
                except subprocess.TimeoutExpired:
                    server.kill()
                    server.wait(timeout=5)
        print(
            "Clean wheel installation, both agent skill suites, real scripts, run history, "
            "uninstall/reinstall preservation, packaged dashboard and malformed commands passed"
        )


if __name__ == "__main__":
    main()

# @forge:code
# id: verify_cli_package
# name: Verify Cli Package
# description: Install released wheels into a clean environment and test project onboarding.
# component: component:repository_release_tools
# @forge:end
