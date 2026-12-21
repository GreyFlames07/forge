"""Bundle canonical resources at build time; never maintain duplicate source copies."""

import shutil
from pathlib import Path

from setuptools import setup
from setuptools.command.build_py import build_py
from setuptools.command.sdist import sdist

ROOT = Path(__file__).resolve().parents[2]


def bundle(destination: Path) -> None:
    """Copy canonical resources or reuse resources already included in an sdist."""
    if not (ROOT / "skills/forge/SKILL.md").exists():
        return
    sources = {
        "skills": ROOT / "skills",
        "dashboard": ROOT / "apps/dashboard/dist",
    }
    if destination.exists():
        shutil.rmtree(destination)
    for name, source in sources.items():
        if not source.is_dir() or (name == "dashboard" and not (source / "index.html").exists()):
            raise RuntimeError(f"Build canonical resource first: {source}")
        target = destination / name
        if target.exists():
            shutil.rmtree(target)
        shutil.copytree(
            source, target, ignore=shutil.ignore_patterns("forge-model.json", "__pycache__")
        )


class Build(build_py):
    """Generate bundled resources only in the build output tree."""

    def run(self) -> None:
        target = Path(self.build_lib) / "forge_cli"
        if target.exists():
            shutil.rmtree(target)
        super().run()
        bundle(Path(self.build_lib) / "forge_cli/resources")
        # Retain commercial clients in source history, never in the public runtime.
        (Path(self.build_lib) / "forge_cli/services.py").unlink(missing_ok=True)


class Source(sdist):
    """Make source distributions self-contained for subsequent wheel builds."""

    def make_release_tree(self, base_dir: str, files: list[str]) -> None:
        super().make_release_tree(base_dir, files)
        bundle(Path(base_dir) / "src/forge_cli/resources")


setup(cmdclass={"build_py": Build, "sdist": Source})
