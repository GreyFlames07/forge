"""Reference deployment authority for an explicitly configured Docker context."""

import json
import re
import subprocess
import sys
import time
import urllib.parse
from typing import Any

from .common import CliError, redact


def docker(scope: str, *arguments: str) -> str:
    """Run the selected native Docker authority without shell evaluation."""
    result = subprocess.run(
        ["docker", "--context", scope, *arguments],
        capture_output=True,
        text=True,
        timeout=120,
        check=False,
    )
    if result.returncode:
        raise CliError("Docker authority failed: " + redact(result.stderr[-1000:]))
    return result.stdout.strip()


def lookup(scope: str, name: str, packet: dict[str, Any]) -> dict[str, Any] | None:
    """Distinguish confirmed absence from daemon/network failure and foreign ownership."""
    result = docker(
        scope,
        "container",
        "ls",
        "--all",
        "--no-trunc",
        "--filter",
        f"name=^/{name}$",
        "--format",
        "{{.ID}}",
    )
    if not result:
        return None
    rows = json.loads(docker(scope, "container", "inspect", result))
    if len(rows) != 1:
        raise CliError("Docker authority returned ambiguous worker identity")
    container = rows[0]
    labels = container["Config"].get("Labels") or {}
    if (labels.get("com.forge.worker"), labels.get("com.forge.repository")) != (
        packet["worker_id"],
        packet["repository_id"],
    ):
        raise CliError("Docker resource name is occupied by another owner; refusing adoption")
    if not any(
        m.get("Destination") == "/var/lib/forge" and m.get("Type") == "volume"
        for m in container.get("Mounts", [])
    ):
        raise CliError("Worker has no persistent data volume")
    return container


def observation(
    scope: str, packet: dict[str, Any], container: dict[str, Any] | None
) -> dict[str, Any]:
    """Return native immutable identity and a host key from the actual owned container."""
    value = {
        "schema_version": "1.0.0",
        "worker_id": packet["worker_id"],
        "repository_id": packet["repository_id"],
        "state": "absent",
    }
    if container is None:
        return value
    value["resource_id"] = container["Id"]
    state = container["State"]
    if state.get("Restarting"):
        value["state"] = "pending"
        return value
    if not state.get("Running"):
        value["state"] = "stopped"
        return value
    contexts = json.loads(docker(scope, "context", "inspect", scope))
    endpoint = urllib.parse.urlsplit(contexts[0]["Endpoints"]["docker"]["Host"])
    host = "127.0.0.1" if endpoint.scheme in {"unix", "npipe"} else endpoint.hostname
    mappings = container["NetworkSettings"]["Ports"].get("2222/tcp") or []
    if not host or len(mappings) != 1:
        raise CliError("Docker authority needs one reachable SSH port mapping")
    try:
        host_key = docker(
            scope, "exec", container["Id"], "cat", "/var/lib/forge/ssh/host_ed25519.pub"
        )
    except CliError:
        value["state"] = "pending"
        return value
    value.update(
        state="running",
        ssh={"host": host, "port": int(mappings[0]["HostPort"]), "host_key": host_key},
    )
    return value


def load_image(scope: str, image: dict[str, str]) -> None:
    """Transport the local image through Docker's native save/load stream when necessary."""
    available = docker(scope, "image", "ls", "--no-trunc", "--quiet").splitlines()
    if image["id"] in available:
        return
    producer = subprocess.Popen(
        ["docker", "image", "save", image["id"]], stdout=subprocess.PIPE, stderr=sys.stderr
    )
    try:
        result = subprocess.run(
            ["docker", "--context", scope, "image", "load"],
            stdin=producer.stdout,
            stdout=sys.stderr,
            stderr=sys.stderr,
            timeout=600,
            check=False,
        )
        if producer.stdout:
            producer.stdout.close()
        if result.returncode or producer.wait(timeout=10):
            raise CliError("Worker image transfer failed")
    finally:
        if producer.poll() is None:
            producer.kill()
            producer.wait()


# @forge:code
# id: docker_worker_authority
# name: Docker Worker Deployment Authority
# description: Deploy the worker on an explicit Docker context with atomic naming,
#   ownership labels and a persistent volume; expose only SSH and never the dashboard port.
# component: component:cli_cloud_launcher
# symbol: deploy
# @forge:end
def deploy(packet: dict[str, Any]) -> dict[str, Any]:
    """Implement the reference authority contract using native Docker commands."""
    scope = packet["scope"]
    worker = packet["worker_id"]
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_.-]{0,127}", scope):
        raise CliError("Docker scope must be an explicit Docker context name")
    if not re.fullmatch(r"[a-z][a-z0-9-]{0,62}", worker):
        raise CliError("Invalid worker identity")
    name = "forge-" + worker
    container = lookup(scope, name, packet)
    if packet["action"] == "inspect":
        return observation(scope, packet, container)
    if packet["action"] == "provision" and container is None:
        image = packet["image"]
        if not isinstance(image, dict) or not re.fullmatch(r"sha256:[0-9a-f]{64}", image["id"]):
            raise CliError("Provisioning requires the packaged image identity")
        load_image(scope, image)
        volume = packet.get("data_volume", name + "-data")
        if not isinstance(volume, str) or not re.fullmatch(
            r"[A-Za-z0-9][A-Za-z0-9_.-]{0,159}", volume
        ):
            raise CliError("Invalid persistent worker volume identity")
        labels = [
            "--label",
            f"com.forge.worker={worker}",
            "--label",
            f"com.forge.repository={packet['repository_id']}",
        ]
        volumes = docker(
            scope, "volume", "ls", "--filter", f"name=^{volume}$", "--format", "{{.Name}}"
        ).splitlines()
        if not volumes:
            docker(scope, "volume", "create", *labels, volume)
        info = json.loads(docker(scope, "volume", "inspect", volume))[0]
        existing = info.get("Labels") or {}
        if (existing.get("com.forge.worker"), existing.get("com.forge.repository")) != (
            worker,
            packet["repository_id"],
        ):
            raise CliError("Persistent volume is owned by another project")
        contexts = json.loads(docker(scope, "context", "inspect", scope))
        endpoint = contexts[0]["Endpoints"]["docker"]["Host"]
        bind = "127.0.0.1" if endpoint.startswith(("unix:", "npipe:")) else "0.0.0.0"
        try:
            docker(
                scope,
                "run",
                "--detach",
                "--name",
                name,
                "--restart",
                "unless-stopped",
                "--cpus",
                "2",
                "--memory",
                "4g",
                "--pids-limit",
                "512",
                *labels,
                "--mount",
                f"type=volume,src={volume},dst=/var/lib/forge",
                "--publish",
                f"{bind}::2222",
                "--env",
                f"FORGE_WORKER_ID={worker}",
                "--env",
                f"FORGE_REPOSITORY_ID={packet['repository_id']}",
                "--env",
                f"FORGE_SSH_PUBLIC_KEY={packet['ssh_public_key']}",
                image["id"],
            )
        except CliError:
            # A concurrent launcher may have won Docker's atomic name reservation.
            if lookup(scope, name, packet) is None:
                raise
    elif packet["action"] == "start":
        if container is None or container["Id"] != packet.get("resource_id"):
            raise CliError("Cannot start a missing or changed worker")
        docker(scope, "start", container["Id"])
    elif packet["action"] != "provision":
        raise CliError("Unknown deployment authority operation")
    for _ in range(60):
        result = observation(scope, packet, lookup(scope, name, packet))
        if result["state"] in {"running", "stopped"}:
            return result
        time.sleep(0.5)
    return result


def main() -> None:
    """Read one authority request and return JSON without leaking native output into it."""
    try:
        packet = json.loads(sys.stdin.buffer.read(65537))
        if packet.get("schema_version") != "1.0.0":
            raise CliError("Unsupported deployment authority request")
        print(json.dumps(deploy(packet)))
    except (ValueError, KeyError, OSError, subprocess.SubprocessError) as error:
        print(redact(str(error)), file=sys.stderr)
        raise SystemExit(1) from error


if __name__ == "__main__":
    main()
