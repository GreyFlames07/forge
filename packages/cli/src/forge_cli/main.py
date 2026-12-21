"""Forge's model and architecture CLI. External tools own execution."""

import argparse
import json
from pathlib import Path
from typing import Any

from . import __version__
from .common import CliError, project, redact

# @forge:component
# id: cli_interface
# name: Model CLI interface
# description: Expose model initialization, inspection, validation, context and local
#   viewer commands without factory dispatch.
# container: container:workbench_cli
# responsibilities:
# - Expose project, model, context and local viewer commands.
# - Delegate static model reads and preserve independent native installation utilities.
# verification:
#   required: []
# interfaces:
# - id: agent_context
#   name: Agent context index
#   kind: cli_json
#   entrypoint: forge context --json
#   description: Expose a compact, versioned reading index, expansion pointers and
#     explicit invalid-scope responses to coding agents.
#   inputs: []
#   outputs: []
#   verification:
#     required: []
# @forge:end


def parser() -> argparse.ArgumentParser:
    """Construct the architecture CLI and transparent native-script commands."""
    shared = argparse.ArgumentParser(add_help=False)
    shared.add_argument("--project", type=Path, default=argparse.SUPPRESS)
    shared.add_argument("--json", action="store_true", default=argparse.SUPPRESS)
    shared.add_argument("--verbose", action="store_true", default=argparse.SUPPRESS)
    top = argparse.ArgumentParser(
        prog="forge",
        parents=[shared],
        allow_abbrev=False,
        description="Forge architecture, requirements and model tools",
    )
    top.add_argument("--version", action="version", version=f"forge {__version__}")
    sub = top.add_subparsers(dest="command", required=True)

    def child(parent: Any, name: str, help_text: str) -> argparse.ArgumentParser:
        return parent.add_parser(name, help=help_text, parents=[shared], allow_abbrev=False)

    init = child(
        sub,
        "init",
        "Initialize model files and architecture skills without overwriting customer files",
    )
    init.add_argument("path", nargs="?", type=Path)
    init.add_argument("--agent", action="append", choices=["codex", "claude"])
    init.add_argument("--dry-run", action="store_true")
    launch = child(sub, "launch", "Open the read-only local architecture viewer")
    launch.add_argument("--port", type=int, default=4174)
    launch.add_argument("--no-browser", action="store_true")
    for name, description in {
        "doctor": "Check local model prerequisites",
        "status": "Inspect model source and freshness",
        "check": "Validate the model without running customer code",
        "upgrade": "Upgrade the managed application",
        "uninstall": "Remove the managed application while preserving customer data",
    }.items():
        command = child(sub, name, description)
        if name in {"check", "doctor"}:
            command.add_argument(
                "--verification",
                action="store_true",
                help="Require baseline verification coverage for all model records",
            )
    for operation in ("test", "deploy"):
        native = child(sub, operation, "Forward an explicit target to its canonical native script")
        native.add_argument(
            "--list", action="store_true", help="List script targets without execution"
        )
        if operation == "test":
            native.add_argument(
                "--environment", help="Select a modeled environment and run its preflight"
            )
        native.add_argument("target", nargs="?")
        native.add_argument(
            "arguments", nargs=argparse.REMAINDER, help="Native script arguments after --"
        )
    update = child(sub, "update", "Update model guidance with conflict detection")
    actions = update.add_subparsers(dest="action", required=True)
    skills = child(actions, "skills", "Update canonical architecture/model skills")
    skills.add_argument("--agent", action="append", choices=["codex", "claude"])
    skills.add_argument("--dry-run", action="store_true")
    model = child(sub, "model", "Export or validate the architecture model")
    actions = model.add_subparsers(dest="action", required=True)
    export = child(actions, "export", "Export a canonical snapshot or read-only HTML")
    export.add_argument("--format", choices=["json", "yaml", "html"], default="json")
    export.add_argument("--output", type=Path)
    validate = child(actions, "validate", "Validate model structure and relationships")
    validate.add_argument(
        "--verification",
        action="store_true",
        help="Require baseline verification coverage for all model records",
    )
    show = child(actions, "show", "Read one model record in full")
    show.add_argument("ref")
    show.add_argument("--format", choices=["json", "yaml", "markdown"], default="json")
    show.add_argument("--output", type=Path)
    migrate = child(actions, "migrate-layout", "Preview the split-file authoring migration")
    migrate.add_argument("--write", action="store_true")
    migrate.add_argument("--expected-digest")
    context = child(sub, "context", "Read focused architecture and requirements")
    context.add_argument("--task", help="Discover candidates using local lexical matching")
    context.add_argument("--limit", type=int, default=12)
    context.add_argument("--detail", choices=["index", "full"], default="index")
    context.add_argument("--scope", action="append", default=[])
    context.add_argument("--require-flow", action="append", default=[])
    context.add_argument("--mode", choices=["plan", "build", "review"], default="plan")
    context.add_argument("--format", choices=["markdown", "json", "yaml"], default="markdown")
    context.add_argument("--output", type=Path)
    diagnostics = child(sub, "diagnostics", "Export allowlisted local support metadata")
    diagnostics.add_argument("--output", type=Path, default=Path("forge-diagnostics.json"))
    return top


def emit(value: Any, as_json: bool = False) -> None:
    """Print structured metadata with credential-assignment redaction."""
    print(redact(json.dumps(value, indent=None if as_json else 2, sort_keys=True)))


# @forge:code
# id: dispatch_cli
# name: Dispatch model commands
# description: Route model/viewer requests and native script handoff without workers,
#   account or job-store import.
# component: component:cli_interface
# symbol: main
# verification:
#   required: []
# @forge:end
def main(argv: list[str] | None = None) -> int:
    """Run an architecture command with deterministic error status."""
    args = parser().parse_args(argv)
    as_json = getattr(args, "json", False)
    try:
        if args.command in {"upgrade", "uninstall"}:
            from . import installation

            emit(getattr(installation, args.command)(), as_json)
            return 0
        from . import project as projects

        selected = getattr(args, "project", None)
        if args.command == "init":
            result = projects.initialize(
                (args.path or selected or Path.cwd()).resolve(), args.agent, args.dry_run
            )
            emit(result, as_json)
            return int(bool(result["skills"]["conflicts"]))
        root = project(selected)
        if args.command in {"test", "deploy"}:
            from . import native

            if args.list:
                if args.target or args.arguments or getattr(args, "environment", None):
                    raise CliError("Use --list without a target or native arguments")
                emit(native.targets(root, args.command), as_json)
                return 0
            if args.command == "test":
                failed = native.preflight(root, args.target, args.environment)
                if failed:
                    return failed
            native.execute(root, args.command, args.target, args.arguments)
        if args.command in {"doctor", "status"}:
            result = (
                projects.doctor(root, verification_strict=args.verification)
                if args.command == "doctor"
                else projects.status(root)
            )
            emit(result, as_json)
            return int(args.command == "doctor" and not result["ok"])
        if args.command == "diagnostics":
            emit(projects.diagnostics(root, args.output), as_json)
            return 0
        if args.command == "update":
            result = projects.update_skills(root, args.agent, args.dry_run)
            emit(result, as_json)
            return int(bool(result["conflicts"]))
        if args.command == "launch":
            if not 1 <= args.port <= 65535:
                raise CliError("Port must be between 1 and 65535")
            from .dashboard import launch

            emit(launch(root, args.port, args.no_browser), as_json)
            return 0
        from . import views

        if args.command == "check" or (args.command == "model" and args.action == "validate"):
            from forge_model import crawl

            snapshot = crawl(root, verification_strict=args.verification)
            emit(snapshot.to_dict(), as_json)
            return int(any(f.severity == "error" for f in snapshot.findings))
        if args.command == "model" and args.action == "migrate-layout":
            from forge_model.layout import migrate_layout

            emit(migrate_layout(root, args.write, args.expected_digest), as_json)
            return 0
        format_name = "json" if as_json else args.format
        content, invalid = (
            views.export(root, format_name)
            if args.command == "model" and args.action == "export"
            else views.show(root, args.ref, format_name)
            if args.command == "model" and args.action == "show"
            else views.context(
                root,
                args.scope,
                args.task,
                args.mode,
                format_name,
                required_flows=args.require_flow,
                limit=args.limit,
                detail=args.detail,
            )
        )
        if args.output:
            with args.output.open("x") as stream:
                stream.write(content)
        else:
            print(content, end="")
        return int(invalid)
    except KeyboardInterrupt:
        return 130
    except (ValueError, OSError, KeyError, TypeError) as exc:
        emit({"error": str(exc)}, as_json)
        return 2
