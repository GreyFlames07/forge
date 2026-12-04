"""Install Forge's dedicated, folder-authorized macOS login launcher."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import plistlib
import re
import signal
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[1]
LABEL = "dev.forge.maintenance." + hashlib.sha256(str(ROOT).encode()).hexdigest()[:12]
PLIST = Path.home() / "Library/LaunchAgents" / (LABEL + ".plist")
APP = Path.home() / "Applications" / ("Forge Monitor " + LABEL.rsplit(".", 1)[1] + ".app")
SUPPORT = Path.home() / "Library/Application Support/ForgeMonitor" / LABEL
LOGS = Path.home() / "Library/Logs/Forge" / LABEL


def environment() -> dict[str, str]:
    """Forward native tool/login locations without exporting ambient provider secrets."""
    return {
        key: os.environ[key]
        for key in ["PATH", "HOME", "CODEX_HOME", "XDG_CONFIG_HOME", "XDG_CACHE_HOME"]
        if key in os.environ
    }


def private_json(path: Path, value: Any) -> None:
    """Publish user-private launcher configuration atomically."""
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    temporary = path.with_suffix(".tmp")
    temporary.write_text(json.dumps(value, indent=2) + "\n")
    temporary.chmod(0o600)
    temporary.replace(path)


def prepare() -> None:
    """Build an identifiable local app outside protected Documents; never modify privacy policy."""
    resources = APP / "Contents/Resources"
    binary = APP / "Contents/MacOS/ForgeMonitor"
    resources.mkdir(parents=True, exist_ok=True)
    binary.parent.mkdir(parents=True, exist_ok=True)
    SUPPORT.mkdir(parents=True, exist_ok=True, mode=0o700)
    for directory in [SUPPORT, LOGS]:
        directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    info = {
        "CFBundleIdentifier": LABEL,
        "CFBundleName": "Forge Monitor",
        "CFBundleDisplayName": "Forge Monitor",
        "CFBundleExecutable": "ForgeMonitor",
        "CFBundlePackageType": "APPL",
        "CFBundleVersion": "1",
        "CFBundleShortVersionString": "1.0",
        "LSUIElement": True,
        "NSDocumentsFolderUsageDescription": (
            "Forge Monitor needs access to your selected Forge checkout "
            "to check code and prepare fixes for review after login."
        ),
    }
    config = {"project": str(ROOT), "directory": str(SUPPORT), "environment": environment()}
    source = ROOT / "deploy/monitor/ForgeMonitor.swift"
    source_hash = hashlib.sha256(source.read_bytes()).hexdigest()
    stamp = SUPPORT / "build.json"
    previous = json.loads(stamp.read_text()) if stamp.exists() else {}
    # A local authorization applies to a stable binary. Avoid needless re-signing.
    if not binary.exists() or previous.get("source_sha256") != source_hash:
        (APP / "Contents/Info.plist").write_bytes(plistlib.dumps(info))
        private_json(resources / "configuration.json", config)
        subprocess.run(
            ["swiftc", str(source), "-o", str(binary), "-framework", "AppKit"], check=True
        )
        subprocess.run(
            ["codesign", "--force", "--sign", "-", "--identifier", LABEL, str(APP)], check=True
        )
        private_json(stamp, {"source_sha256": source_hash, "identifier": LABEL})
    else:
        installed = json.loads((resources / "configuration.json").read_text())
        if installed != config:
            private_json(resources / "configuration.json", config)
            subprocess.run(
                ["codesign", "--force", "--sign", "-", "--identifier", LABEL, str(APP)], check=True
            )
    private_json(
        ROOT / ".forge/local/maintenance/native-launcher.json",
        {"app": str(APP), "binary": str(binary), "support": str(SUPPORT), "label": LABEL},
    )


def launch_configuration(probe: bool = False) -> dict[str, Any]:
    """Bind launchd to the dedicated app identity and its retained folder grant."""
    value = {
        "Label": LABEL + (".probe" if probe else ""),
        "ProgramArguments": [
            str(APP / "Contents/MacOS/ForgeMonitor"),
            "--probe" if probe else "--run",
        ],
        "WorkingDirectory": str(Path.home()),
        "AssociatedBundleIdentifiers": [LABEL],
        "RunAtLoad": True,
        "KeepAlive": not probe,
        "ThrottleInterval": 60,
        "ProcessType": "Background",
        "StandardOutPath": str(LOGS / "service.stdout.log"),
        "StandardErrorPath": str(LOGS / "service.stderr.log"),
    }
    return value


def native_access_probe(domain: str) -> None:
    """Verify actual CLI access from launchd, not an access-privileged parent session."""
    if not (SUPPORT / "project.bookmark").is_file():
        raise ValueError(
            "Folder authorization required: open Forge Monitor and allow the Forge folder."
        )
    target = domain + "/" + LABEL + ".probe"
    subprocess.run(["launchctl", "bootout", target], capture_output=True, check=False)
    status = SUPPORT / "launcher-status.json"
    status.unlink(missing_ok=True)
    probe = SUPPORT / "probe.plist"
    probe.write_bytes(plistlib.dumps(launch_configuration(probe=True)))
    probe.chmod(0o600)
    try:
        subprocess.run(["launchctl", "bootstrap", domain, str(probe)], check=True)
        deadline = time.monotonic() + 30
        while time.monotonic() < deadline:
            if status.is_file():
                state = json.loads(status.read_text())
                if state["state"] == "access_verified":
                    return
                if state["state"] == "blocked":
                    raise ValueError("Launchd folder access failed: " + state["detail"])
            time.sleep(0.2)
        raise ValueError("Launchd could not verify folder access; inspect " + str(LOGS))
    finally:
        subprocess.run(["launchctl", "bootout", target], capture_output=True, check=False)
        probe.unlink(missing_ok=True)


def stop_session_runner() -> None:
    """Gracefully stop only the previously recorded, verified Forge session process."""
    path = ROOT / ".forge/local/maintenance/session-process.json"
    if not path.is_file():
        return
    record = json.loads(path.read_text())
    if record.get("launch_mode") != "authorized-session":
        return
    pid = record.get("pid")
    if type(pid) is not int or pid <= 1:
        raise ValueError("Invalid recorded session process")
    process = subprocess.run(
        ["ps", "-p", str(pid), "-o", "args="], capture_output=True, text=True, check=False
    )
    if process.returncode or str(ROOT / "packages/cli/.venv/bin/forge") not in process.stdout:
        return  # It exited or its PID was reused; never signal an unrelated process.
    if not re.search(r"maintenance\s+run(?:\s|$)", process.stdout):
        raise ValueError("Recorded process is not the maintenance runner")
    os.kill(pid, signal.SIGTERM)


# @forge:code
# id: manage_forge_monitor_service
# name: Manage Forge monitor service
# description: Build a dedicated native login app, verify retained folder access through launchd,
#   and install only the service identity derived from this checkout, with no broad shell grant.
# component: component:repository_release_tools
# @forge:end
def main() -> int:
    """Prepare, authorize, install or inspect the user-owned native login service."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "action", choices=["prepare", "authorize", "install", "status", "uninstall"]
    )
    args = parser.parse_args()
    if sys.platform != "darwin":
        parser.error("This installer requires macOS; use your native service manager elsewhere")
    domain = "gui/" + str(os.getuid())
    target = domain + "/" + LABEL
    if args.action == "status":
        if (SUPPORT / "launcher-status.json").exists():
            print((SUPPORT / "launcher-status.json").read_text())
        return subprocess.run(["launchctl", "print", target], check=False).returncode
    if args.action == "uninstall":
        from forge_cli.file_records import write

        config_path = ROOT / ".forge/maintenance.yaml"
        config = json.loads(config_path.read_text())
        config["enabled"] = False
        write(config_path, config)
        subprocess.run(["launchctl", "bootout", target], check=False)
        PLIST.unlink(missing_ok=True)
        return 0
    prepare()
    if args.action == "prepare":
        print(APP)
        return 0
    if args.action == "authorize":
        subprocess.run(["open", "-n", str(APP), "--args", "--authorize"], check=True)
        return 0
    native_access_probe(domain)
    # Permission and CLI probe must succeed before disturbing the working fallback.
    existing = subprocess.run(["launchctl", "print", target], capture_output=True, check=False)
    if existing.returncode == 0:
        print("Login service already installed: " + LABEL)
        return 0
    PLIST.parent.mkdir(parents=True, exist_ok=True)
    temporary = PLIST.with_suffix(".tmp")
    temporary.write_bytes(plistlib.dumps(launch_configuration()))
    temporary.chmod(0o600)
    temporary.replace(PLIST)
    stop_session_runner()
    subprocess.run(["launchctl", "bootstrap", domain, str(PLIST)], check=True)
    print("Enabled folder-authorized login startup and restart: " + LABEL)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
