"""Customer-owned runtime installation, transactional upgrades and data-preserving removal."""

from __future__ import annotations

import argparse
import atexit
import contextlib
import fcntl
import hashlib
import json
import os
import re
import runpy
import shlex
import shutil
import subprocess
import sys
import tarfile
import tempfile
import urllib.request
from collections.abc import Iterator
from dataclasses import dataclass
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

PLATFORMS = {"darwin-arm64", "darwin-x86_64", "linux-arm64", "linux-x86_64"}
COMMAND_MODULES = {"forge": "forge_cli", "forge-model": "forge_model"}
PROFILE_NAMES = {".profile", ".bashrc", ".bash_profile", ".zshrc"}
BEGIN, END = "# >>> Forge managed PATH >>>", "# <<< Forge managed PATH <<<"
_runtime_lease: int | None = None


@dataclass(frozen=True)
class Release:
    """Validated release coordinates; manifest text is never executed as shell code."""

    version: str
    platform: str
    sha256: str

    def __post_init__(self) -> None:
        if len(self.version) > 64 or not re.fullmatch(r"\d+\.\d+\.\d+", self.version):
            raise ValueError("Invalid release version")
        if self.platform not in PLATFORMS or not re.fullmatch(r"[a-f0-9]{64}", self.sha256):
            raise ValueError("Invalid release platform or checksum")

    @property
    def filename(self) -> str:
        """Return the only archive basename permitted by these coordinates."""
        return f"forge-{self.version}-{self.platform}.tar.gz"

    @classmethod
    def parse(cls, text: str, target: str) -> Release:
        """Read the bounded three-line public manifest without accepting alternate paths."""
        lines = text.splitlines()
        if len(lines) != 3:
            raise ValueError("Invalid release manifest")
        release = cls(lines[0], target, lines[2])
        if lines[1] != release.filename:
            raise ValueError("Invalid release archive name")
        return release


def source_url(value: str) -> str:
    """Require HTTPS; plain HTTP is permitted only on explicit loopback test targets."""
    url = urlsplit(value)
    if (
        not url.hostname
        or url.username
        or url.password
        or url.query
        or url.fragment
        or (
            url.scheme != "https"
            and not (url.scheme == "http" and url.hostname in {"localhost", "127.0.0.1", "::1"})
        )
    ):
        raise ValueError("Release source must use HTTPS (or local loopback for verification)")
    return value.rstrip("/")


class _Redirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(
        self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> Any:
        source_url(urlsplit(newurl)._replace(query="").geturl())
        if urlsplit(req.full_url).scheme == "https" and urlsplit(newurl).scheme != "https":
            raise ValueError("Refusing an insecure release redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _fetch(url: str, destination: Path, limit: int) -> None:
    source_url(url)
    with (
        urllib.request.build_opener(_Redirect()).open(url, timeout=60) as response,
        destination.open("wb") as output,
    ):
        total = 0
        while block := response.read(1024 * 1024):
            total += len(block)
            if total > limit:
                raise ValueError("Release download exceeds its size limit")
            output.write(block)


def _atomic(path: Path, content: str, mode: int = 0o600) -> None:
    if path.is_symlink():
        raise ValueError(f"Refusing symlinked managed file: {path}")
    with tempfile.NamedTemporaryFile(mode="w", dir=path.parent, delete=False) as output:
        temporary = Path(output.name)
        output.write(content)
    try:
        temporary.chmod(mode)
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def _metadata(root: Path) -> dict[str, Any]:
    marker = root / "installation.json"
    if root.is_symlink() or marker.is_symlink() or not marker.is_file():
        raise ValueError("This directory is not a managed Forge installation")
    if marker.stat().st_size > 65536:
        raise ValueError("Invalid managed installation metadata")
    value = json.loads(marker.read_text())
    if not isinstance(value, dict) or value.get("format") != 1 or value.get("root") != str(root):
        raise ValueError("Managed installation identity does not match its directory")
    for field in ["root", "bin", "home", "source", "version", "platform", "sha256"]:
        if not isinstance(value.get(field), str) or not value[field]:
            raise ValueError("Invalid managed installation metadata")
    if not isinstance(value.get("profiles"), list) or any(
        name not in PROFILE_NAMES for name in value["profiles"]
    ):
        raise ValueError("Invalid managed shell profiles")
    if value.get("commands", ["forge"]) not in (["forge"], list(COMMAND_MODULES)):
        raise ValueError("Invalid managed commands")
    if not Path(value["bin"]).is_absolute() or not Path(value["home"]).is_absolute():
        raise ValueError("Managed installation locations must be absolute")
    Release(value["version"], value["platform"], value["sha256"])
    source_url(value["source"])
    return dict(value)


@contextlib.contextmanager
def _lock(root: Path) -> Iterator[None]:
    if root.is_symlink() or root in {Path("/"), Path.home()}:
        raise ValueError("Refusing unsafe application directory")
    root.parent.mkdir(parents=True, exist_ok=True)
    # Keep the lock outside the deletable application directory; never unlink a live lock.
    lock = root.parent / ("." + root.name + ".install.lock")
    descriptor = os.open(lock, os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        try:
            fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise ValueError("Another Forge install, upgrade or uninstall is running") from error
        yield
    finally:
        os.close(descriptor)


def _launcher(root: Path, module: str = "forge_cli") -> str:
    executable = shlex.quote(str(root / "current/runtime/bin/python3"))
    command = (
        "-m forge_cli"
        if module == "forge_cli"
        else "-c " + shlex.quote("from forge_cli.installation import run_model; run_model()")
    )
    return f'#!/bin/sh\n# Forge managed launcher v1\nexec {executable} -I {command} "$@"\n'


# @forge:code
# id: launch_managed_model
# name: Launch Managed Model CLI
# description: Expose the bundled model CLI through the managed Python interpreter
#   and retain the same runtime lease as Forge so uninstall cannot remove files from
#   an active model scan.
# component: component:cli_interface
# symbol: run_model
# verification:
#   required: []
# @forge:end
def run_model() -> None:
    """Run the model CLI while this managed process holds the shared runtime lease."""
    acquire_runtime_lease()
    runpy.run_module("forge_model", run_name="__main__", alter_sys=True)


def _profile_target(home: Path, name: str) -> Path:
    if name not in PROFILE_NAMES:
        raise ValueError("Invalid managed shell profile")
    path = (home / name).resolve()
    if not path.is_relative_to(home) or (path.exists() and not path.is_file()):
        raise ValueError("Shell profile must be a regular file inside the customer home")
    return path


def _path_block(bins: Path) -> str:
    quoted = shlex.quote(str(bins))
    pattern = shlex.quote(":" + str(bins) + ":")
    return (
        f'{BEGIN}\ncase ":$PATH:" in *{pattern}*) ;; '
        f'*) export PATH={quoted}:"$PATH" ;; esac\n{END}\n'
    )


def _check_runtime(payload: Path, release: Release) -> None:
    python = payload / "runtime/bin/python3"
    result = subprocess.run(
        [str(python), "-I", "-m", "forge_cli", "--version"],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if result.returncode or result.stdout.strip() != f"forge {release.version}":
        raise ValueError(
            "Downloaded Forge runtime failed its version check; current install preserved"
        )
    model = subprocess.run(
        [
            str(python),
            "-I",
            "-c",
            "from forge_cli.installation import run_model; run_model()",
            "--help",
        ],
        capture_output=True,
        text=True,
        timeout=30,
        check=False,
    )
    if model.returncode:
        raise ValueError("Downloaded model runtime failed its check; current install preserved")


# @forge:code
# id: manage_customer_installation
# name: Manage Customer Installation
# description: Verify owned runtime releases before atomic activation, reject foreign
#   launchers, serialize upgrades and remove only the application and exact managed
#   PATH blocks.
# component: component:cli_interface
# symbol: install_payload
# verification:
#   required: []
# @forge:end
def install_payload(
    payload: Path, root: Path, bins: Path, home: Path, source: str, release: Release
) -> dict[str, Any]:
    """Install a verified extracted payload; preserve the current release on staging failure."""
    root, bins, home = Path(os.path.abspath(root)), Path(os.path.abspath(bins)), home.resolve()
    if root.is_symlink():
        raise ValueError("Refusing symlinked application directory")
    root, bins = root.parent.resolve() / root.name, bins.resolve()
    if root == home or home.is_relative_to(root):
        raise ValueError("The managed application must not contain the customer home")
    if bins.is_relative_to(root):
        raise ValueError("The command directory must be outside the managed application")
    source = source_url(source)
    with _lock(root):
        prior = _metadata(root) if (root / "installation.json").exists() else None
        for name in COMMAND_MODULES:
            existing_command = shutil.which(name)
            if not prior and existing_command:
                raise ValueError(
                    f"An existing {name} command at {existing_command} was preserved. "
                    "Remove it with its original installer before installing Forge here."
                )
        if root.exists() and not prior and any(root.iterdir()):
            raise ValueError("Refusing existing non-Forge application directory")
        if prior and (
            prior["bin"] != str(bins) or prior["home"] != str(home) or prior["source"] != source
        ):
            raise ValueError("Existing installation uses a different location or release source")
        if prior and (root / "current").is_symlink():
            previous_version = tuple(map(int, prior["version"].split(".")))
            if tuple(map(int, release.version.split("."))) < previous_version:
                raise ValueError("Refusing a release-channel downgrade; current install preserved")
            if release.version == prior["version"] and release.sha256 != prior["sha256"]:
                raise ValueError(
                    "Published release version was replaced; current install preserved"
                )
        launcher = bins / "forge"
        launchers = {
            bins / name: _launcher(root, module) for name, module in COMMAND_MODULES.items()
        }
        for path, expected in launchers.items():
            if path.is_symlink() or (path.exists() and (not prior or path.read_text() != expected)):
                raise ValueError(f"Refusing to overwrite an existing or edited {path.name} command")
        saved_launchers = {
            path: (path.read_text(), path.stat().st_mode & 0o777) if path.exists() else None
            for path in launchers
        }
        shell = Path(os.environ.get("SHELL", "/bin/sh")).name
        profiles = set(prior.get("profiles", [])) if prior else set()
        profiles.update(
            [".zshrc"]
            if shell == "zsh"
            else [".bashrc", ".bash_profile"]
            if shell == "bash"
            else [".profile"]
        )
        block = _path_block(bins)
        planned: list[tuple[Path, str, str]] = []
        for name in sorted(profiles):
            target = _profile_target(home, name)
            content = target.read_text() if target.exists() else ""
            if BEGIN in content and block not in content:
                raise ValueError(
                    "Managed PATH block was edited; preserve it and resolve the conflict first"
                )
            if block not in content:
                planned.append(
                    (
                        target,
                        content,
                        content + ("\n" if content and not content.endswith("\n") else "") + block,
                    )
                )
        root.mkdir(mode=0o700, exist_ok=True)
        releases = root / "releases"
        if releases.is_symlink():
            raise ValueError("Refusing symlinked releases directory")
        releases.mkdir(exist_ok=True)
        if prior is None:
            _atomic(
                root / "installation.json",
                json.dumps(
                    {
                        "format": 1,
                        "root": str(root),
                        "bin": str(bins),
                        "home": str(home),
                        "source": source,
                        "version": release.version,
                        "platform": release.platform,
                        "sha256": release.sha256,
                        "profiles": [],
                        "commands": list(COMMAND_MODULES),
                    }
                )
                + "\n",
            )
        key = f"{release.version}-{release.platform}-{release.sha256[:16]}"
        destination = releases / key
        with tempfile.TemporaryDirectory(prefix=".stage-", dir=root) as temporary:
            staged = Path(temporary) / "payload"
            shutil.copytree(payload, staged, symlinks=True)
            _check_runtime(staged, release)
            if destination.exists():
                if not prior or (destination / "release.sha256").read_text() != release.sha256:
                    raise ValueError("Refusing existing unmanaged release directory")
                _check_runtime(destination, release)
            else:
                (staged / "release.sha256").write_text(release.sha256)
                staged.rename(destination)
            # Verify relocation too, before changing the active pointer or shell files.
            _check_runtime(destination, release)
        bins.mkdir(parents=True, exist_ok=True)
        changed: list[tuple[Path, str, str]] = []
        previous_link = os.readlink(root / "current") if (root / "current").is_symlink() else None
        previous_metadata = (root / "installation.json").read_text()
        try:
            for target, old, new in planned:
                if (target.read_text() if target.exists() else "") != old:
                    raise ValueError("Shell profile changed during installation; retry")
                mode = target.stat().st_mode & 0o777 if target.exists() else 0o644
                _atomic(target, new, mode)
                changed.append((target, old, new))
            for path, expected in launchers.items():
                current_text = path.read_text() if path.exists() else None
                saved_command = saved_launchers[path]
                if path.is_symlink() or current_text != (
                    saved_command[0] if saved_command else None
                ):
                    raise ValueError("Managed command changed during installation; retry")
                _atomic(path, expected, 0o755)
            current = root / "current"
            if current.exists() and not current.is_symlink():
                raise ValueError("Refusing unmanaged active runtime")
            next_link = root / ".next"
            next_link.unlink(missing_ok=True)
            next_link.symlink_to(Path("releases") / key)
            next_link.replace(current)
            metadata = {
                "format": 1,
                "root": str(root),
                "bin": str(bins),
                "home": str(home),
                "source": source,
                "version": release.version,
                "platform": release.platform,
                "sha256": release.sha256,
                "profiles": sorted(profiles),
                "commands": list(COMMAND_MODULES),
            }
            _atomic(root / "installation.json", json.dumps(metadata, indent=2) + "\n")
        except BaseException:
            current = root / "current"
            if current.is_symlink() and os.readlink(current) == str(Path("releases") / key):
                current.unlink()
                if previous_link is not None:
                    current.symlink_to(previous_link)
            _atomic(root / "installation.json", previous_metadata)
            for path, expected in launchers.items():
                if not path.is_symlink() and path.exists() and path.read_text() == expected:
                    saved_command = saved_launchers[path]
                    if saved_command is None:
                        path.unlink()
                    else:
                        _atomic(path, saved_command[0], saved_command[1])
            for target, old, new in reversed(changed):
                if target.read_text() == new:
                    _atomic(target, old, target.stat().st_mode & 0o777)
            raise
        return {
            "installed": True,
            "version": release.version,
            "command": str(launcher),
            "model_command": str(bins / "forge-model"),
            "message": "Forge is installed. Open a new terminal to use forge, "
            "or use the command path now.",
        }


def managed_root() -> Path:
    """Locate management metadata from this runtime, never from a customer repository."""
    runtime = Path(sys.prefix).resolve()
    if (
        runtime.parent.parent.name != "releases"
        or not (runtime.parent / "release.sha256").is_file()
    ):
        raise ValueError(
            "This Forge was not installed by the website installer; "
            "use its original package manager"
        )
    root = runtime.parent.parent.parent
    _metadata(root)
    return root


def _release_runtime_lease() -> None:
    global _runtime_lease
    if _runtime_lease is not None:
        os.close(_runtime_lease)
        _runtime_lease = None


# @forge:code
# id: lease_customer_runtime
# name: Lease Customer Runtime
# description: Hold a shared process lease for website-managed CLI and daemon processes,
#   preventing uninstall from deleting an interpreter that is still in use.
# component: component:cli_interface
# symbol: acquire_runtime_lease
# verification:
#   required: []
# @forge:end
def acquire_runtime_lease() -> None:
    """Lease only a verified website installation; ordinary package imports have no effects."""
    global _runtime_lease
    runtime = Path(sys.prefix).resolve()
    if (
        runtime.parent.parent.name != "releases"
        or not (runtime.parent / "release.sha256").is_file()
    ):
        return
    root = managed_root()
    descriptor = os.open(root / ".runtime.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600)
    try:
        fcntl.flock(descriptor, fcntl.LOCK_SH | fcntl.LOCK_NB)
    except BlockingIOError as error:
        os.close(descriptor)
        raise ValueError(
            "Forge is being uninstalled; retry after installation completes"
        ) from error
    _runtime_lease = descriptor
    atexit.register(_release_runtime_lease)


def upgrade(root: Path | None = None) -> dict[str, Any]:
    """Verify and stage the current platform's published stable release before switching."""
    root = root or managed_root()
    metadata = _metadata(root)
    source = source_url(metadata["source"])
    with tempfile.TemporaryDirectory(prefix="forge-upgrade-") as temporary:
        work = Path(temporary)
        manifest = work / "release.txt"
        _fetch(f"{source}/{metadata['platform']}.txt", manifest, 4096)
        release = Release.parse(manifest.read_text(), metadata["platform"])
        archive = work / release.filename
        _fetch(f"{source}/{release.filename}", archive, 1024 * 1024 * 1024)
        with archive.open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != release.sha256:
                raise ValueError("Release checksum mismatch; current install preserved")
        payload = work / "payload"
        payload.mkdir()
        try:
            with tarfile.open(archive) as bundle:
                bundle.extractall(payload, filter="data")
        except tarfile.TarError as error:
            raise ValueError(
                "Unsafe or invalid release archive; current install preserved"
            ) from error
        return install_payload(
            payload, root, Path(metadata["bin"]), Path(metadata["home"]), source, release
        )


def uninstall(root: Path | None = None) -> dict[str, Any]:
    """Remove owned application files and exact PATH blocks, preserving all customer data."""
    root = root or managed_root()
    with _lock(root), contextlib.ExitStack() as cleanup:
        metadata = _metadata(root)
        _release_runtime_lease()
        runtime_lock = os.open(
            root / ".runtime.lock", os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW, 0o600
        )
        cleanup.callback(os.close, runtime_lock)
        try:
            fcntl.flock(runtime_lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError as error:
            raise ValueError(
                "Close local Forge dashboards and stop local runners before uninstalling; "
                "no files removed"
            ) from error
        launchers = {
            Path(metadata["bin"]) / name: _launcher(root, COMMAND_MODULES[name])
            for name in metadata.get("commands", ["forge"])
        }
        for path, expected in launchers.items():
            if path.is_symlink() or (path.exists() and path.read_text() != expected):
                raise ValueError(f"The {path.name} command was edited; refusing to remove it")
        if any(
            path.name not in {"installation.json", "current", "releases", ".runtime.lock"}
            for path in root.iterdir()
        ):
            raise ValueError("Unexpected files in application directory; preserving them")
        block = _path_block(Path(metadata["bin"]))
        for name in metadata["profiles"]:
            path = _profile_target(Path(metadata["home"]), name)
            if path.exists():
                content = path.read_text()
                if block in content:
                    _atomic(path, content.replace(block, ""), path.stat().st_mode & 0o777)
        for path in launchers:
            path.unlink(missing_ok=True)
        shutil.rmtree(root)
    return {
        "uninstalled": True,
        "message": "Forge application removed. Projects, agent skills, credentials, "
        "remote workers are preserved.",
    }


def main() -> None:
    """Complete bootstrap using the downloaded bundled interpreter, without host Python."""
    parser = argparse.ArgumentParser()
    parser.add_argument("--payload", type=Path, required=True)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--bin", type=Path, required=True)
    parser.add_argument("--home", type=Path, required=True)
    parser.add_argument("--source", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--platform", required=True)
    parser.add_argument("--sha256", required=True)
    args = parser.parse_args()
    try:
        result = install_payload(
            args.payload,
            args.root,
            args.bin,
            args.home,
            args.source,
            Release(args.version, args.platform, args.sha256),
        )
    except (ValueError, OSError, subprocess.SubprocessError) as error:
        parser.exit(1, f"Forge install: {error}\n")
    print(result["message"])
    print(result["command"])


if __name__ == "__main__":
    main()
