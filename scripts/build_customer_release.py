"""Build a relocatable customer runtime; uv is a release-builder dependency only."""

import argparse
import hashlib
import json
import os
import platform
import shutil
import subprocess
import tarfile
import tempfile
import zipfile
from pathlib import Path


def build(root: Path, output: Path, python_version: str = "3.12") -> dict[str, str]:
    """Bundle the managed interpreter and matched wheels on the native target platform."""
    from forge_cli.installation import Release

    system = {"Darwin": "darwin", "Linux": "linux"}.get(platform.system())
    architecture = {"arm64": "arm64", "aarch64": "arm64", "x86_64": "x86_64"}.get(
        platform.machine()
    )
    if not system or not architecture:
        raise ValueError("Build customer releases on a supported native macOS/Linux architecture")
    target = f"{system}-{architecture}"
    wheels = []
    for package in ("model", "cli"):
        found = list((root / f"packages/{package}/dist").glob("*.whl"))
        if len(found) != 1:
            raise ValueError(f"Build exactly one {package} wheel first")
        with zipfile.ZipFile(found[0]) as archive:
            if any(
                name.endswith("forge-model.json") or "/.env" in name for name in archive.namelist()
            ):
                raise ValueError("Release contains a repository snapshot or environment file")
        wheels.append(found[0])
    output.mkdir(parents=True, exist_ok=True)
    if (output / f"{target}.txt").exists():
        raise ValueError("Refusing to overwrite an existing platform release")
    with tempfile.TemporaryDirectory(prefix="forge-release-") as temporary:
        work = Path(temporary)
        # Keep an owned pristine SDK cache; dependencies are installed only into its copy.
        managed = Path(__file__).resolve().parents[1] / ".forge/local/release-python"
        env = {
            key: value
            for key, value in os.environ.items()
            if not key.startswith(("PYTHON", "UV_", "FORGE_"))
        }
        env["UV_PYTHON_INSTALL_DIR"] = str(managed)
        subprocess.run(
            ["uv", "python", "install", "--no-bin", "--no-config", python_version],
            env=env,
            check=True,
        )
        python = Path(
            subprocess.check_output(
                [
                    "uv",
                    "python",
                    "find",
                    "--managed-python",
                    "--no-project",
                    "--no-config",
                    python_version,
                ],
                env=env,
                text=True,
            ).strip()
        )
        prefix = Path(
            subprocess.check_output(
                [str(python), "-I", "-c", "import sys; print(sys.prefix)"],
                env=env,
                text=True,
            ).strip()
        )
        payload = work / "payload"
        runtime = payload / "runtime"
        shutil.copytree(prefix, runtime, symlinks=True)
        licence = root / "LICENSE"
        if not licence.is_file():
            # Controlled next-version acceptance uses the same approved licence.
            licence = Path(__file__).resolve().parents[1] / "LICENSE"
        shutil.copyfile(licence, payload / "LICENSE")
        python = runtime / "bin/python3"
        subprocess.run(
            [
                "uv",
                "pip",
                "install",
                "--no-config",
                "--python",
                str(python),
                "--break-system-packages",
                "--only-binary",
                ":all:",
                *map(str, wheels),
            ],
            env=env,
            check=True,
        )
        version = subprocess.check_output(
            [str(python), "-I", "-c", "import forge_cli; print(forge_cli.__version__)"],
            env=env,
            text=True,
        ).strip()
        release = Release(version, target, "0" * 64)
        archive = output / release.filename
        if archive.exists():
            raise ValueError("Refusing to overwrite an existing runtime archive")
        # Relocation must not retain links into a build machine or managed-Python cache.
        for path in payload.rglob("*"):
            if path.is_symlink() and not path.resolve().is_relative_to(payload.resolve()):
                raise ValueError(
                    f"Runtime contains an external symbolic link: {path.relative_to(payload)}"
                )
        dependencies = subprocess.check_output(
            [
                "uv",
                "pip",
                "list",
                "--no-config",
                "--python",
                str(python),
                "--format",
                "json",
            ],
            env=env,
            text=True,
        )
        (payload / "build.json").write_text(
            json.dumps(
                {
                    "version": version,
                    "platform": target,
                    "python": subprocess.check_output(
                        [str(python), "--version"], text=True
                    ).strip(),
                    "packages": json.loads(dependencies),
                },
                indent=2,
            )
            + "\n"
        )
        with tarfile.open(archive, "w:gz") as bundle:
            for path in sorted(payload.iterdir()):
                bundle.add(path, arcname=path.name)
        with archive.open("rb") as stream:
            sha = hashlib.file_digest(stream, "sha256").hexdigest()
        (output / f"{target}.txt").write_text(f"{version}\n{release.filename}\n{sha}\n")
        return {
            "platform": target,
            "version": version,
            "archive": str(archive),
            "sha256": sha,
        }


def main() -> None:
    """Build a customer archive from already-verified wheel distributions."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--python", default="3.12")
    args = parser.parse_args()
    print(
        json.dumps(
            build(Path(__file__).resolve().parents[1], args.output, args.python),
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
# @forge:code
# id: build_customer_runtime
# name: Build Customer Runtime
# description: Build a native relocatable Python runtime with the verified CLI/model
#   wheels, dependencies, dashboard and canonical resources, rejecting external archive
#   links.
# component: component:repository_release_tools
# verification:
#   required: []
#   exceptions:
#   - type: unit.happy
#     reason: The native build orchestrates a managed interpreter, wheels and platform
#       archive. Positive behaviour is established by the actual build/install journey;
#       isolated tests exercise invalid release inputs without manufacturing a fake
#       runtime.
#     owner: Forge maintainers
#     review_condition: Pure artifact-planning logic is separated from the native
#       build.
#   additional:
#   - type: system.happy
#     environment: live
# @forge:end
