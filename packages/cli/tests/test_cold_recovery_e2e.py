"""Connected Desktop cold recovery; opt in through the native check inventory."""

import hashlib
import json
import os
import secrets
import subprocess
import sys
import time
import urllib.request
import uuid
from pathlib import Path
from typing import Any

import pytest
from forge_model.project_settings import project_record
from forge_model.source import Repository

pytestmark = pytest.mark.skipif(
    os.environ.get("FORGE_COLD_RECOVERY_E2E") != "1",
    reason="Use the cloud-cold-recovery native check for real Docker/SSH/browser recovery",
)
ROOT = Path(__file__).resolve().parents[3]


def native(args: list[str], env: dict[str, str] | None = None, timeout: int = 180) -> str:
    """Run an owned native operation, retaining bounded failure context without ambient secrets."""
    result = subprocess.run(
        args, env=env, capture_output=True, text=True, timeout=timeout, check=False
    )
    assert result.returncode == 0, (args, result.stdout[-2000:], result.stderr[-2000:])
    return result.stdout.strip()


def http(url: str, body: dict[str, Any] | None = None) -> dict[str, Any]:
    """Use the public loopback endpoint and its normal same-origin request protections."""
    from urllib.parse import urlsplit

    origin = urlsplit(url)
    request = urllib.request.Request(
        url,
        data=json.dumps(body).encode() if body else None,
        headers={
            "Content-Type": "application/json",
            "Origin": f"{origin.scheme}://{origin.netloc}",
            "X-Forge-Observe": "1",
        },
    )
    with urllib.request.urlopen(request, timeout=30) as response:
        return dict(json.load(response))


# @forge:test_case
# id: cold_recovery_connected_journey
# name: Cold Recovery Connected Journey
# symbol: test_cold_restore_reconnects_without_old_worker_or_client_binding
# description: Deploy a real isolated Docker worker, save Work state, encrypt a backup, retire its
#   original container and private client state, interrupt SSH during activation, resume safely and
#   prove private-home data, guarded sync and both browser layouts through restored SSH.
# verifies:
# - criterion: criterion:cloud_worker_recovery
#   description: Recover and resume without duplicate workers or activation of old jobs.
# - criterion: criterion:cloud_worker_private_access
#   description: Restored Work uses pinned native SSH and publishes only SSH from its container.
# @forge:end
def test_cold_restore_reconnects_without_old_worker_or_client_binding(tmp_path: Path) -> None:
    scope = native(["docker", "context", "show"])
    worker = "cold-" + uuid.uuid4().hex[:14]
    container = "forge-" + worker
    retired = container + "-before-recovery"
    git_service = container + "-git"
    project = tmp_path / "project"
    project.mkdir()
    first_client, new_client = tmp_path / "first-client", tmp_path / "cold-client"
    cli = str(Path(sys.executable).parent / "forge")
    env = {
        k: v
        for k, v in os.environ.items()
        if k
        not in {
            "FORGE_INPUT",
            "FORGE_OUTPUT_DIR",
            "FORGE_RESULT",
            "FORGE_RUN_ID",
            "FORGE_ENVIRONMENT",
        }
    }
    first_env = {**env, "FORGE_HOME": str(first_client)}
    cold_env = {**env, "FORGE_HOME": str(new_client)}
    artifact = ROOT / ".forge/local/cold-recovery/connected"
    artifact.mkdir(parents=True, exist_ok=True)
    repository = ""
    tunnels: list[int] = []

    def docker(*args: str) -> str:
        return native(["docker", "--context", scope, *args])

    def command(*args: str, client: dict[str, str] = first_env) -> dict[str, Any]:
        return json.loads(native([cli, "--project", str(project), *args, "--json"], client, 300))

    try:
        command("init", "--offline")
        repository = project_record(Repository(project))["repository_id"]
        architecture = native(["docker", "info", "--format", "{{.Architecture}}"])
        platform = "linux/arm64" if architecture in {"arm64", "aarch64"} else "linux/amd64"
        script = project / ".forge/scripts/cloud/worker.sh"
        script.parent.mkdir(parents=True)
        script.write_text((ROOT / "recipes/cloud/docker-worker.sh").read_text())
        (project / ".forge/cloud.yaml").write_text(
            json.dumps(
                {
                    "version": 1,
                    "worker": worker,
                    "scope": scope,
                    "platform": platform,
                    "authority": ".forge/scripts/cloud/worker.sh",
                    "branch": "main",
                }
            )
        )
        (project / ".gitignore").write_text(".forge/local/\n")
        (project / "README.md").write_text("Cold recovery baseline\n")
        for args in [
            ["init", "-b", "main"],
            ["config", "user.name", "Cold recovery fixture"],
            ["config", "user.email", "cold@example.invalid"],
            ["add", "."],
            ["commit", "-m", "test: cold recovery source"],
        ]:
            native(["git", "-C", str(project), *args])
        baseline = native(["git", "-C", str(project), "rev-parse", "HEAD"])
        original = command("launch", "cloud", "--no-browser")
        tunnels.append(original["tunnel_pid"])
        image = original["image"]["id"]
        remote = tmp_path / "remote"
        remote.mkdir()
        native(["git", "clone", "--bare", str(project), str(remote / "project.git")])
        docker(
            "run",
            "--detach",
            "--name",
            git_service,
            "--label",
            "com.forge.test=" + worker,
            "--mount",
            f"type=bind,src={remote},dst=/srv,readonly",
            "--entrypoint",
            "git",
            image,
            "-c",
            "safe.directory=*",
            "daemon",
            "--export-all",
            "--base-path=/srv",
            "--listen=0.0.0.0",
            "/srv",
        )
        ip = json.loads(docker("inspect", git_service))[0]["NetworkSettings"]["Networks"]["bridge"][
            "IPAddress"
        ]
        docker(
            "exec",
            "--user",
            "forge",
            container,
            "git",
            "-C",
            "/var/lib/forge/work/project",
            "remote",
            "add",
            "origin",
            f"git://{ip}/project.git",
        )
        ticket = {
            "version": 1,
            "id": "WORK-COLD",
            "title": "Retained recovery ticket",
            "type": "bug",
            "status": "draft",
            "priority": "normal",
            "description": "Persisted through encrypted cold-host recovery",
            "model_refs": [],
            "acceptance": [{"id": "AC1", "description": "Survives cold recovery"}],
            "verification": {},
            "delivery": {"base_branch": "main"},
        }
        base = original["url"].split("/?")[0]
        http(base + "/api/forge/work", {"action": "save", "ticket": ticket, "revision": 0})
        sentinel = secrets.token_hex(32)
        expected_secret = hashlib.sha256(sentinel.encode()).hexdigest()
        docker(
            "exec",
            "--user",
            "forge",
            container,
            "python",
            "-I",
            "-c",
            "from pathlib import Path;p=Path('/var/lib/forge/home/.recovery-sentinel');"
            f"p.write_text({sentinel!r});p.chmod(0o600)",
        )
        key = tmp_path / "external-recovery.key"
        key.write_bytes(secrets.token_bytes(32))
        key.chmod(0o600)
        backup = tmp_path / "worker.enc"
        docker("stop", container)
        command("cloud", "backup", "--output", str(backup), "--key-file", str(key))
        old_volume = json.loads(docker("inspect", container))[0]["Mounts"][0]["Name"]
        docker("rename", container, retired)
        assert not new_client.exists()
        fake_bin = tmp_path / "unavailable-ssh"
        fake_bin.mkdir()
        ssh = fake_bin / "ssh"
        ssh.write_text('#!/bin/sh\necho "Controlled SSH interruption" >&2\nexit 255\n')
        ssh.chmod(0o700)
        restore_args = [
            cli,
            "--project",
            str(project),
            "cloud",
            "restore",
            str(backup),
            "--key-file",
            str(key),
            "--activate",
            "--image",
            "current",
            "--json",
        ]
        interrupted = subprocess.run(
            restore_args,
            env={**cold_env, "PATH": str(fake_bin) + os.pathsep + env["PATH"]},
            capture_output=True,
            text=True,
            timeout=180,
        )
        assert interrupted.returncode != 0 and "Controlled SSH interruption" in interrupted.stdout
        receipt_path = next((new_client / "cloud").glob("*/recovery-operation.json"))
        pending = json.loads(receipt_path.read_text())
        assert pending["phase"] == "activating"
        new_id = pending["resource_id"]
        assert new_id != original["resource_id"]
        assert pending["volume"] != old_volume
        processes = docker("exec", container, "ps", "-eo", "args")
        assert "forge_cli.cloud_sync" not in processes and "maintenance run" not in processes
        assert (
            docker(
                "exec",
                "--user",
                "forge",
                container,
                "git",
                "-C",
                "/var/lib/forge/work/project",
                "rev-parse",
                "HEAD",
            )
            == baseline
        )
        (project / "README.md").write_text("Published during recovery hold\n")
        native(["git", "-C", str(project), "add", "README.md"])
        native(["git", "-C", str(project), "commit", "-m", "test: publish during recovery hold"])
        native(["git", "-C", str(project), "push", str(remote / "project.git"), "main"])
        expected = native(["git", "-C", str(project), "rev-parse", "HEAD"])
        recovered = json.loads(native(restore_args, cold_env, 180))
        assert recovered["activated"] and recovered["resource_id"] == new_id
        assert not receipt_path.exists()
        binding = json.loads(next((new_client / "cloud").glob("*/worker.json")).read_text())
        tunnels.append(binding["tunnel_pid"])
        assert binding["phase"] == "ready" and binding["resource_id"] == new_id
        docker("exec", container, "test", "!", "-e", "/var/lib/forge/maintenance.json")
        observed_secret = docker(
            "exec",
            "--user",
            "forge",
            container,
            "python",
            "-I",
            "-c",
            "import hashlib;from pathlib import Path;"
            "p=Path('/var/lib/forge/home/.recovery-sentinel');"
            "print(hashlib.sha256(p.read_bytes()).hexdigest())",
        )
        assert observed_secret == expected_secret
        deadline = time.monotonic() + 80
        while time.monotonic() < deadline:
            work = http(recovered["url"].split("/?")[0] + "/api/forge/work")
            if work["checkout"]["commit"] == expected and work["checkout"]["state"] == "synced":
                break
            time.sleep(1)
        else:
            pytest.fail("Recovered worker did not resume guarded source synchronization")
        assert any(x["ticket"]["id"] == "WORK-COLD" for x in work["tickets"])
        inspection = json.loads(docker("inspect", container))[0]
        assert list(inspection["NetworkSettings"]["Ports"]) == ["2222/tcp"]
        assert inspection["Mounts"][0]["Name"] == pending["volume"]
        unchanged = docker(
            "run",
            "--rm",
            "--network",
            "none",
            "--mount",
            f"type=volume,src={old_volume},dst=/var/lib/forge,readonly",
            "--entrypoint",
            "runuser",
            image,
            "-u",
            "forge",
            "--",
            "git",
            "-C",
            "/var/lib/forge/work/project",
            "rev-parse",
            "HEAD",
        )
        assert unchanged == baseline
        refused = subprocess.run(
            restore_args, env=cold_env, capture_output=True, text=True, timeout=60
        )
        assert refused.returncode != 0 and "occupied" in refused.stdout
        assert json.loads(docker("inspect", container))[0]["Id"] == new_id
        browser_program = """
const {createRequire}=require('node:module');const {join}=require('node:path');
const req=createRequire(join(process.cwd(),'apps/dashboard/package.json'));
const {chromium,expect}=req('@playwright/test');
(async()=>{
 const browser=await chromium.launch();
 try {
  const page=await browser.newPage();
  for(const [name,width,height] of [['desktop',1438,974],['narrow',900,800]]) {
   await page.setViewportSize({width,height});await page.goto(process.argv[1]);
   await expect(page.getByRole('heading',{name:'Work',exact:true})).toBeVisible();
   await expect(page.getByRole('region',{name:'Work queue'}))
    .toContainText('Retained recovery ticket');
   await page.getByRole('button',{name:'GitHub connection',exact:true}).click();
   await expect(page.getByRole('region',{name:'Checkout status'}))
    .toContainText(process.argv[2]);
   await page.screenshot({path:join(process.argv[3],name+'.png'),fullPage:true});
   await page.keyboard.press('Escape');
  }
 } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exit(1)});
"""
        native(
            ["node", "-e", browser_program, recovered["url"], expected[:8], str(artifact)], env, 90
        )
        (artifact / "result.json").write_text(
            json.dumps(
                {
                    "status": "passed",
                    "worker": worker,
                    "source_revision": expected,
                    "restored_volume": pending["volume"],
                    "original_volume_preserved": old_volume,
                    "same_resource_resumed": new_id,
                    "fresh_client_binding": True,
                    "private_home_sentinel_preserved": True,
                    "startup_hold_verified": True,
                    "browser_layouts": ["desktop", "narrow"],
                    "target": "Docker Desktop/local authority",
                    "fault_injection": "SSH unavailable on first attempt; retry used real SSH. "
                    "Private-home sentinel substitutes for provider credentials; no coding calls.",
                },
                indent=2,
            )
        )
    finally:
        for pid in tunnels:
            try:
                os.kill(pid, 15)
            except ProcessLookupError:
                pass
        for name in [container, retired, git_service]:
            result = subprocess.run(
                ["docker", "--context", scope, "inspect", name], capture_output=True, text=True
            )
            if result.returncode == 0:
                info = json.loads(result.stdout)[0]
                labels = info["Config"].get("Labels") or {}
                if (
                    labels.get("com.forge.worker") == worker
                    or labels.get("com.forge.test") == worker
                ):
                    subprocess.run(
                        ["docker", "--context", scope, "rm", "--force", name], capture_output=True
                    )
        volumes = subprocess.run(
            [
                "docker",
                "--context",
                scope,
                "volume",
                "ls",
                "--filter",
                "label=com.forge.worker=" + worker,
                "--format",
                "{{.Name}}",
            ],
            capture_output=True,
            text=True,
        )
        for name in volumes.stdout.splitlines():
            info = json.loads(docker("volume", "inspect", name))[0]
            if (
                info["Labels"].get("com.forge.worker") == worker
                and info["Labels"].get("com.forge.repository") == repository
            ):
                docker("volume", "rm", name)
