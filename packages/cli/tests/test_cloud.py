"""Cloud launch contract boundaries; native Docker/SSH acceptance lives separately."""

import json
import stat
from pathlib import Path
from typing import Any

import pytest

from forge_cli import cloud
from forge_cli.common import CliError
from forge_cli.dashboard import allowed_host
from forge_cli.main import main, parser


@pytest.fixture
def configured(root: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Configure a disposable authority and private client identity outside the project."""
    monkeypatch.setenv("FORGE_HOME", str(root.parent / (root.name + "-client")))
    authority = root / ".forge/scripts/cloud/worker.sh"
    authority.parent.mkdir(parents=True)
    authority.write_text("#!/bin/bash\nexit 1\n")
    (root / ".forge/cloud.yaml").write_text(
        json.dumps(
            {
                "version": 1,
                "worker": "test-worker",
                "scope": "test-context",
                "authority": ".forge/scripts/cloud/worker.sh",
                "platform": "linux/arm64",
            }
        )
    )
    return root


def worker(packet: dict[str, Any], state: str = "running", resource: str = "resource-1") -> dict:
    """Return an explicit authority observation, not real cloud acceptance evidence."""
    result = {
        "schema_version": "1.0.0",
        "worker_id": packet["worker_id"],
        "repository_id": packet["repository_id"],
        "state": state,
    }
    if state != "absent":
        result["resource_id"] = resource
    if state == "running":
        result["ssh"] = {
            "host": "127.0.0.1",
            "port": 2222,
            "host_key": "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAITest",
        }
    return result


def ready(monkeypatch: pytest.MonkeyPatch) -> None:
    """Replace external boundaries only for lifecycle unit tests."""
    monkeypatch.setattr(cloud, "onboard", lambda *args: None)
    monkeypatch.setattr(cloud, "healthy", lambda *args: True)
    monkeypatch.setattr(cloud, "clean_revision", lambda *args: "1" * 40)
    monkeypatch.setattr(cloud.webbrowser, "open", lambda *args: True)


# @forge:test_case
# id: cloud_worker_lifecycle_boundaries
# name: Cloud Worker Lifecycle Boundaries
# description: Exercise provision intent, restart/reuse, uncertain outcomes, ownership/configuration
#   conflicts and loopback/host-key boundaries with explicit substituted authority and SSH effects.
# verifies:
# - criterion: criterion:cloud_worker_reuse
#   description: Preserve immutable resource ownership and reserve creation before external effects.
# - criterion: criterion:cloud_worker_private_access
#   description: Pin SSH host keys, reject foreign browser hosts and conflicting options.
# @forge:end
def test_cloud_parser_preserves_local_and_adds_portable_image_surface(root: Path) -> None:
    assert parser().parse_args(["launch"]).target is None
    args = parser().parse_args(["launch", "cloud", "--build-only", "--platform", "linux/arm64"])
    assert args.target == "cloud" and args.build_only
    assert main(["--project", str(root), "launch", "--build-only"]) == 2
    assert main(["--project", str(root), "launch", "cloud", "--local"]) == 2


def test_reuses_running_worker_without_building_or_provisioning(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ready(monkeypatch)
    actions = []

    def authority(root: Path, cfg: dict, packet: dict, directory: Path) -> dict:
        actions.append(packet["action"])
        return worker(packet)

    monkeypatch.setattr(cloud, "call_authority", authority)
    monkeypatch.setattr(cloud, "build_image", lambda *args: pytest.fail("must not build on reuse"))
    result = cloud.launch_cloud(configured, 4176, True)
    assert result["resource_id"] == "resource-1" and result["mode"] == "cloud"
    assert result["url"] == "http://127.0.0.1:4176/?page=Work"
    assert actions == ["inspect"]


def test_reserves_creation_and_restarts_same_stopped_resource(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ready(monkeypatch)
    actions = []
    monkeypatch.setattr(cloud, "build_image", lambda *args: {"id": "sha256:image"})

    def authority(root: Path, cfg: dict, packet: dict, directory: Path) -> dict:
        actions.append(packet["action"])
        if packet["action"] == "inspect":
            return worker(packet, "absent")
        if packet["action"] == "provision":
            state = json.loads((directory / "worker.json").read_text())
            assert state["phase"] == "provisioning"
            assert state["request_id"] == packet["request_id"]
            return worker(packet, "stopped")
        assert packet["resource_id"] == "resource-1"
        return worker(packet)

    monkeypatch.setattr(cloud, "call_authority", authority)
    assert cloud.launch_cloud(configured, 4176, True)["state"] == "ready"
    assert actions == ["inspect", "provision", "start"]


def test_uncertain_provision_does_not_replay_after_absent_observation(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ready(monkeypatch)
    actions = []
    monkeypatch.setattr(cloud, "build_image", lambda *args: {"id": "sha256:image"})

    def authority(root: Path, cfg: dict, packet: dict, directory: Path) -> dict:
        actions.append(packet["action"])
        if packet["action"] == "provision":
            raise CliError("reply lost")
        return worker(packet, "absent")

    monkeypatch.setattr(cloud, "call_authority", authority)
    with pytest.raises(CliError, match="reply lost"):
        cloud.launch_cloud(configured, 4176, True)
    with pytest.raises(CliError, match="uncertain"):
        cloud.launch_cloud(configured, 4176, True)
    assert actions == ["inspect", "provision", "inspect"]


@pytest.mark.parametrize("state", ["unknown", "pending"])
def test_unknown_or_pending_never_provisions(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
    state: str,
) -> None:
    ready(monkeypatch)
    monkeypatch.setattr(cloud, "call_authority", lambda r, c, p, d: worker(p, state))
    monkeypatch.setattr(cloud, "build_image", lambda *args: pytest.fail("must not provision"))
    with pytest.raises(CliError, match="pending or unknown"):
        cloud.launch_cloud(configured, 4176, True)


def test_bound_worker_cannot_silently_disappear_or_change_identity(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ready(monkeypatch)
    monkeypatch.setattr(cloud, "call_authority", lambda r, c, p, d: worker(p))
    cloud.launch_cloud(configured, 4176, True)
    monkeypatch.setattr(
        cloud, "call_authority", lambda r, c, p, d: worker(p, resource="replacement")
    )
    with pytest.raises(CliError, match="changed identity"):
        cloud.launch_cloud(configured, 4176, True)
    monkeypatch.setattr(cloud, "call_authority", lambda r, c, p, d: worker(p, "absent"))
    with pytest.raises(CliError, match="disappeared"):
        cloud.launch_cloud(configured, 4176, True)


def test_ssh_pins_host_key_and_never_forwards_agent(tmp_path: Path) -> None:
    value = worker({"worker_id": "test-worker", "repository_id": "test"})
    args = cloud.ssh_arguments(tmp_path, value)
    assert "StrictHostKeyChecking=yes" in args
    assert "ForwardAgent=no" in args and "IdentitiesOnly=yes" in args
    assert value["ssh"]["host_key"] in (tmp_path / "known_hosts").read_text()
    assert stat.S_IMODE((tmp_path / "known_hosts").stat().st_mode) == 0o600


def test_forwarded_host_ports_are_allowed_only_for_cloud_loopback(
    root: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    assert not allowed_host(root, 4174, "127.0.0.1:54174")
    monkeypatch.setenv("FORGE_CLOUD_WORKER_ID", "test-worker")
    assert allowed_host(root, 4174, "127.0.0.1:54174")
    for host in [
        "evil.example:54174",
        "127.0.0.1.evil:54174",
        "user@localhost:54174",
        "localhost:0",
        "localhost:99999",
    ]:
        assert not allowed_host(root, 4174, host)


def test_foreign_port_is_rejected_before_any_authority_effect(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    import socket

    monkeypatch.setattr(cloud, "healthy", lambda *args: False)
    monkeypatch.setattr(
        cloud, "call_authority", lambda *args: pytest.fail("must not call authority")
    )
    with socket.socket() as occupied:
        occupied.bind(("127.0.0.1", 0))
        with pytest.raises(CliError, match="occupied"):
            cloud.launch_cloud(configured, occupied.getsockname()[1], True)


def test_changed_authority_intent_requires_reconciliation(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    ready(monkeypatch)
    monkeypatch.setattr(cloud, "call_authority", lambda r, c, p, d: worker(p))
    cloud.launch_cloud(configured, 4176, True)
    script = configured / ".forge/scripts/cloud/worker.sh"
    script.write_text(script.read_text() + "# changed target policy\n")
    with pytest.raises(CliError, match="configuration changed"):
        cloud.launch_cloud(configured, 4176, True)


def test_rejected_authority_identity_never_reaches_ssh(configured: Path) -> None:
    import shlex

    authority = configured / ".forge/scripts/cloud/worker.sh"
    program = (
        "import json,sys; p=json.load(sys.stdin); "
        "print(json.dumps(dict(schema_version='1.0.0', worker_id='other-worker', "
        "repository_id=p['repository_id'],state='absent')))"
    )
    authority.write_text('exec "$FORGE_PYTHON" -c ' + shlex.quote(program) + "\n")
    with pytest.raises(CliError, match="another worker"):
        cloud.launch_cloud(configured, None, True)


def test_public_native_process_failure_has_structured_error(
    configured: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    import subprocess

    def fail(*args: Any, **kwargs: Any) -> None:
        raise subprocess.TimeoutExpired("ssh", 10)

    monkeypatch.setattr(cloud, "launch_cloud", fail)
    assert main(["--project", str(configured), "launch", "cloud", "--json"]) == 2
    assert "timed out" in json.loads(capsys.readouterr().out)["error"]


def test_interrupted_tunnel_cleans_up_its_owned_process(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    class Process:
        terminated = False
        waited = False

        def poll(self) -> None:
            return None

        def terminate(self) -> None:
            self.terminated = True

        def wait(self, timeout: int) -> int:
            self.waited = True
            return 0

    process = Process()
    monkeypatch.setattr(cloud, "ssh_arguments", lambda *args: [])
    monkeypatch.setattr(cloud.subprocess, "Popen", lambda *args, **kwargs: process)

    def interrupt(*args: Any) -> bool:
        raise KeyboardInterrupt

    monkeypatch.setattr(cloud, "healthy", interrupt)
    with pytest.raises(KeyboardInterrupt):
        cloud.tunnel(
            tmp_path,
            {"worker_id": "worker", "repository_id": "repo", "ssh": {"host": "localhost"}},
            4176,
        )
    assert process.terminated and process.waited
