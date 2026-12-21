"""Small model tooling entry point; does not execute customer operations."""

import argparse
import json
import sys
import tempfile
from pathlib import Path

from .commands import COMMANDS, run_command
from .engine import crawl
from .source import ModelInputError, Repository

# @forge:code
# id: model_command
# name: Model Command
# description: Expose extraction as a read-only command with optional generated output.
# component: component:model_engine
# symbol: main
# verification:
#   required: []
# @forge:end


def main() -> int:
    """Compile a repository and return nonzero for structural/reference errors."""
    arguments = sys.argv[1:]
    if arguments and arguments[0] in COMMANDS - {"crawl"}:
        try:
            return run_command(arguments)
        except (ModelInputError, OSError, ValueError) as exc:
            print(json.dumps({"error": str(exc)}))
            return 2
    if arguments and arguments[0] == "crawl":
        arguments = arguments[1:]
    parser = argparse.ArgumentParser(
        prog="forge-model",
        description=(
            "Compile a model. Subcommands: trace, compare, reviews, maintain, migrate. "
            "Use COMMAND --help for command options."
        ),
    )
    parser.add_argument("root", type=Path, nargs="?", default=Path.cwd())
    parser.add_argument(
        "--write", action="store_true", help="Write generated .forge/local artifacts"
    )
    parser.add_argument("--history-limit", type=int, default=100)
    parser.add_argument(
        "--verification",
        action="store_true",
        help="Require verification declarations and baseline test coverage",
    )
    args = parser.parse_args(arguments)
    try:
        result = crawl(args.root, args.history_limit, verification_strict=args.verification)
        if args.write:
            repository = Repository(args.root)
            local = repository.safe_path(".forge/local")
            if local.is_symlink() or (local / "indexes").is_symlink():
                raise ModelInputError("Refusing symlinked output directories")
            outputs = {
                "model.json": result.to_dict(),
                "indexes/references.json": result.links,
                "indexes/history.json": result.history,
                "findings.json": result.to_dict()["findings"],
            }
            for name in outputs:
                repository.safe_path(f".forge/local/{name}")
            for name, payload in outputs.items():
                path = local / name
                path.parent.mkdir(parents=True, exist_ok=True)
                with tempfile.NamedTemporaryFile(
                    mode="w", dir=path.parent, prefix=".forge-", delete=False
                ) as stream:
                    temporary = Path(stream.name)
                    stream.write(json.dumps(payload, sort_keys=True, indent=2) + "\n")
                try:
                    temporary.replace(path)
                finally:
                    temporary.unlink(missing_ok=True)
        print(result.to_json(), end="")
        return int(any(f.severity == "error" for f in result.findings))
    except (ModelInputError, OSError, ValueError) as exc:
        print(json.dumps({"error": str(exc)}))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())

# @forge:storage
# id: model_snapshot_files
# name: Model Snapshot Files
# description: Observed persistence used by model snapshot.
# entity: entity:model_snapshot
# owner: component:model_engine
# store: container:workbench_cli
# kind: filesystem
# location:
#   path: .forge/local/model.json
# access_patterns:
# - Write only on explicit --write; generated snapshots are not authored model input.
# @forge:end
