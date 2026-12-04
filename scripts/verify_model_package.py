"""Verify the built model wheel from an isolated environment outside the checkout."""

import json
import subprocess
import sys
import tempfile
import venv
from pathlib import Path


def main() -> None:
    """Install the exact wheel, inspect resources and smoke-test the generic example."""
    root = Path(__file__).resolve().parents[1]
    wheels = sorted((root / "packages/model/dist").glob("*.whl"))
    if len(wheels) != 1:
        raise RuntimeError("Expected exactly one built model wheel")
    with tempfile.TemporaryDirectory(prefix="forge-model-wheel-") as directory:
        env = Path(directory) / "venv"
        venv.EnvBuilder(with_pip=True).create(env)
        python = env / (
            "Scripts/python.exe" if sys.platform == "win32" else "bin/python"
        )
        subprocess.run(
            [str(python), "-m", "pip", "install", str(wheels[0])],
            check=True,
            stdout=subprocess.DEVNULL,
        )
        program = (
            "from pathlib import Path; import forge_model; "
            "from forge_model.schema import load_schema; "
            "assert str(Path(forge_model.__file__).resolve()).startswith("
            + repr(str(env.resolve()))
            + "); "
            'assert load_schema()["$defs"]["project"]["properties"]["schema_version"]["const"] == "1.0.0"'
        )
        subprocess.run([str(python), "-c", program], cwd=directory, check=True)
        output = subprocess.run(
            [str(python), "-m", "forge_model", str(root / "examples/forge_workspace")],
            cwd=directory,
            check=True,
            capture_output=True,
            text=True,
        )
        snapshot = json.loads(output.stdout)
        assert snapshot["schema_version"] == "1.1.0"
        assert not [f for f in snapshot["findings"] if f["severity"] == "error"]
        exported = Path(directory) / "snapshot.json"
        exported.write_text(json.dumps(snapshot))
        project = str(root / "examples/forge_workspace")
        commands = [
            ["trace", "code:read_document", "--root", project],
            ["reviews", "--snapshot", str(exported)],
            [
                "compare",
                "--base-snapshot",
                str(exported),
                "--head-snapshot",
                str(exported),
            ],
            [
                "maintain",
                "code:read_document",
                "--root",
                project,
                "--action",
                "update",
                "--reason",
                "Installed-package preview",
                "--actor",
                "smoke-test",
            ],
        ]
        for command in commands:
            run = subprocess.run(
                [str(python), "-m", "forge_model", *command],
                cwd=directory,
                check=True,
                capture_output=True,
                text=True,
            )
            assert isinstance(json.loads(run.stdout), dict)
        snapshot["schema_version"] = "1.0.0"
        snapshot["source"].pop("files")
        exported.write_text(json.dumps(snapshot))
        run = subprocess.run(
            [str(python), "-m", "forge_model", "migrate", str(exported)],
            cwd=directory,
            check=True,
            capture_output=True,
            text=True,
        )
        assert json.loads(run.stdout)["source"]["files"] is None
        print(
            "Isolated wheel passed: schema, crawl, trace, compare, reviews, maintenance preview and migration."
        )


if __name__ == "__main__":
    main()

# @forge:code
# id: verify_model_package
# name: Verify Model Package
# description: Verify the built model wheel from an isolated environment outside the checkout.
# component: component:repository_release_tools
# @forge:end
