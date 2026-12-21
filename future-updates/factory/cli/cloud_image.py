"""Package the installed Forge runtime, never the customer's working tree, for Docker."""

import hashlib
import importlib.metadata
import importlib.resources
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

import forge_model

from . import __version__
from .common import CliError, safe
from .project import resources


def worker_assets() -> Path:
    """Find canonical worker assets in a checkout or their generated wheel bundle."""
    checkout = Path(__file__).resolve().parents[4] / "deploy/worker"
    return checkout if (checkout / "Dockerfile").is_file() else resources() / "worker"


def copy_runtime(source: Path, destination: Path) -> None:
    """Copy distribution resources without following links or retaining interpreter caches."""
    for path in source.rglob("*"):
        if path.is_symlink():
            raise CliError(f"Worker packaging refuses symlinked runtime resource: {path.name}")
    shutil.copytree(
        source,
        destination,
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc", ".DS_Store"),
        dirs_exist_ok=True,
    )


# @forge:code
# id: package_cloud_worker_image
# name: Package Cloud Worker Image
# description: Build a Linux image from installed modules, canonical bundled resources
#   and native agents without adding customer source, Git history or credentials to its context.
# component: component:cli_cloud_launcher
# symbol: build_image
# @forge:end
def build_image(root: Path, platform: str) -> dict[str, Any]:
    """Build and identify the installed runtime for the requested Linux architecture."""
    if platform not in {"linux/amd64", "linux/arm64"}:
        raise CliError("Worker platform must be linux/amd64 or linux/arm64")
    if shutil.which("docker") is None:
        raise CliError("Docker is required to package a worker image")
    directory = safe(root, ".forge/local/cloud")
    directory.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.TemporaryDirectory(prefix="image-", dir=directory) as temporary:
        context = Path(temporary)
        runtime = context / "runtime"
        cli = Path(__file__).parent
        copy_runtime(cli, runtime / "forge_cli")
        model = Path(forge_model.__file__).parent
        copy_runtime(model, runtime / "forge_model")
        copy_runtime(
            Path(str(importlib.resources.files("forge_model.schemas"))),
            runtime / "forge_model/schemas",
        )
        checkout = Path(__file__).resolve().parents[4]
        bundled = runtime / "forge_cli/resources"
        for name, source in {
            "skills": checkout / "skills",
            "contracts": checkout / "contracts",
            "dashboard": checkout / "apps/dashboard/dist",
            "templates": checkout / "packages/cli/templates",
            "worker": worker_assets(),
        }.items():
            if not source.is_dir():
                source = resources() / name
            if not source.is_dir():
                raise CliError(f"Worker packaging is missing bundled {name}")
            copy_runtime(source, bundled / name)
        if not (bundled / "dashboard/index.html").is_file():
            raise CliError("Build the dashboard or install a complete Forge wheel first")
        dependencies = sorted(
            {
                requirement
                for package in ("forge-workbench-cli", "forge-product-model")
                for requirement in (importlib.metadata.requires(package) or [])
                if ";" not in requirement and not requirement.startswith("forge-product-model")
            }
        )
        (context / "requirements.txt").write_text("\n".join(dependencies) + "\n")
        shutil.copyfile(worker_assets() / "Dockerfile", context / "Dockerfile")
        fingerprint = hashlib.sha256(platform.encode())
        for path in sorted(context.rglob("*")):
            if path.is_file():
                fingerprint.update(path.relative_to(context).as_posix().encode())
                fingerprint.update(path.read_bytes())
        content = fingerprint.hexdigest()
        # Derived from the canonical inputs, excluding this generated marker itself.
        (context / "task-runtime-id").write_text(content + "\n")
        image = f"forge-worker:{content[:24]}"
        log_path = directory / "image-build.log"
        with log_path.open("wb") as log:
            log_path.chmod(0o600)
            try:
                result = subprocess.run(
                    [
                        "docker",
                        "build",
                        # BuildKit's per-build attestation index can change identity
                        # for identical cached bytes and retire a prior unused ID.
                        "--provenance=false",
                        "--platform",
                        platform,
                        "--tag",
                        image,
                        "--label",
                        f"com.forge.runtime={content}",
                        str(context),
                    ],
                    stdout=log,
                    stderr=subprocess.STDOUT,
                    timeout=1800,
                    check=False,
                )
            except (OSError, subprocess.TimeoutExpired) as error:
                raise CliError("Worker image build failed; inspect image-build.log") from error
        if result.returncode:
            raise CliError("Worker image build failed; inspect .forge/local/cloud/image-build.log")
        inspected = subprocess.run(
            ["docker", "image", "inspect", image, "--format", "{{.Id}}"],
            capture_output=True,
            text=True,
            timeout=30,
            check=False,
        )
        if inspected.returncode or not inspected.stdout.strip().startswith("sha256:"):
            raise CliError("Docker could not identify the built worker image")
        return {
            "reference": image,
            "id": inspected.stdout.strip(),
            "platform": platform,
            "runtime_digest": content,
            "forge_version": __version__,
        }
