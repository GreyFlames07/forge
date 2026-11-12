"""Exercise the real loopback server and reject port/project confusion."""

import socket
import subprocess
import sys
import time
from pathlib import Path

import pytest

from forge_cli.common import CliError
from forge_cli.dashboard import launch
from forge_cli.services import request


def test_local_dashboard_identity_and_assets(root: Path) -> None:
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    process = subprocess.Popen(
        [sys.executable, "-m", "forge_cli.dashboard", str(root), str(port)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        for _ in range(100):
            try:
                health = request(f"http://127.0.0.1:{port}/api/health")
                break
            except CliError:
                time.sleep(0.05)
        else:
            pytest.fail("dashboard did not start")
        result = launch(root, port, True)
        assert result["repository_id"] == health["repository_id"]
        snapshot = request(f"http://127.0.0.1:{port}/forge-model.json")
        assert snapshot["model"]["project"]["repository_id"] == health["repository_id"]
        import json

        import yaml

        system_path = root / ".forge/system.yaml"
        system = yaml.safe_load(system_path.read_text())
        system["system"]["name"] = "Live working-file update"
        system_path.write_text(yaml.safe_dump(system))
        refreshed = request(f"http://127.0.0.1:{port}/forge-model.json")
        assert refreshed["model"]["system"]["name"] == "Live working-file update"
        import urllib.request

        from test_work import ticket

        from forge_cli.work import local_store

        store = local_store(root)
        store.save(ticket(), 0)
        store.launch("WORK-1", "codex", "activity-test", "local", "local")
        log = root / ".forge/local/agent-sessions/activity-test/session.jsonl"
        log.parent.mkdir(parents=True, exist_ok=True)
        log.write_text(
            json.dumps(
                {
                    "type": "item.completed",
                    "item": {
                        "id": "message",
                        "type": "agent_message",
                        "text": "Real HTTP activity",
                    },
                }
            )
            + "\n"
        )
        origin = f"http://127.0.0.1:{port}"
        req = urllib.request.Request(
            origin + "/api/forge/work",
            data=json.dumps({"action": "activity", "id": "activity-test"}).encode(),
            headers={"Origin": origin, "Content-Type": "application/json", "X-Forge-Observe": "1"},
        )
        with urllib.request.urlopen(req) as response:
            assert json.load(response)["events"][0]["text"] == "Real HTTP activity"
        path = root / ".forge/settings.json"
        cfg = json.loads(path.read_text())
        cfg["localId"] = "different_project"
        path.write_text(json.dumps(cfg))
        with pytest.raises(CliError, match="another service or project"):
            launch(root, port, True)
    finally:
        process.terminate()
        process.wait(timeout=5)


def test_launcher_starts_owned_local_process(root: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    from forge_cli import dashboard

    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    children = []
    original = subprocess.Popen

    def capture(*args: object, **kwargs: object) -> subprocess.Popen:
        process = original(*args, **kwargs)
        children.append(process)
        return process

    monkeypatch.setattr(dashboard.subprocess, "Popen", capture)
    opened = []
    monkeypatch.setattr(dashboard.webbrowser, "open", opened.append)
    try:
        result = launch(root, port, False)
        assert result["mode"] == "local" and opened == [result["url"]]
        import urllib.error
        import urllib.request

        with urllib.request.urlopen(result["url"]) as response:
            assert b"<html" in response.read()
            assert response.headers["X-Frame-Options"] == "DENY"
            assert response.headers["Content-Security-Policy"] == "frame-ancestors 'none'"
            assert response.headers["Referrer-Policy"] == "no-referrer"
        for path, expected in [("/missing.js", 404), ("/api/model", 404), ("/%2e%2e/secret", 403)]:
            with pytest.raises(urllib.error.HTTPError) as exc:
                urllib.request.urlopen(result["url"] + path)
            assert exc.value.code == expected
        request_bad_host = urllib.request.Request(result["url"], headers={"Host": "evil.example"})
        with pytest.raises(urllib.error.HTTPError) as exc:
            urllib.request.urlopen(request_bad_host)
        assert exc.value.code == 403
        request_bad_origin = urllib.request.Request(
            result["url"] + "/api/forge/test",
            data=b'{"environment":"local"}',
            headers={
                "Origin": "http://evil.example",
                "Content-Type": "application/json",
                "X-Forge-Observe": "1",
            },
        )
        with pytest.raises(urllib.error.HTTPError) as exc:
            urllib.request.urlopen(request_bad_origin)
        assert exc.value.code == 403
    finally:
        for process in children:
            process.terminate()
            process.wait(timeout=5)


# @forge:test_case
# id: suite_packages_cli_tests_test_dashboard_py
# name: test_dashboard verification
# description: 'Use isolated checkout and service fixtures to exercise CLI boundaries
#   and assert returned identity, state, errors or file effects; provider substitutes
#   do not prove live infrastructure. Authored cases: local dashboard identity and
#   assets; launcher starts owned local process; hosted launcher checks identity and
#   passes token.'
# component: component:cli_interface
# verifies: []
# @forge:end
