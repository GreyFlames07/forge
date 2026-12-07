"""Public Forge CLI, with filesystem-derived script selector flags."""

import argparse
import json
import subprocess
import sys
import time
from pathlib import Path
from typing import Any

from . import __version__
from .common import CliError, identifier, project, redact
from .discovery import RESERVED, discover, duration, resolve

# @forge:component
# id: cli_interface
# name: CLI Interface
# description: Parse the supported CLI surface and dispatch to project and execution APIs.
# container: container:workbench_cli
# responsibilities:
# - Expose discoverable script selectors and consistent JSON and process exit statuses.
# @forge:end


def parser() -> argparse.ArgumentParser:
    """Construct the supported command tree without legacy aliases."""
    shared = argparse.ArgumentParser(add_help=False)
    shared.add_argument("--project", type=Path, default=argparse.SUPPRESS)
    shared.add_argument("--json", action="store_true", default=argparse.SUPPRESS)
    shared.add_argument("--verbose", action="store_true", default=argparse.SUPPRESS)

    def child(sub: Any, name: str, help_text: str) -> argparse.ArgumentParser:
        return sub.add_parser(name, help=help_text, parents=[shared], allow_abbrev=False)

    top = argparse.ArgumentParser(
        prog="forge",
        parents=[shared],
        allow_abbrev=False,
        description="Forge project workbench and named Bash-script runner",
    )
    top.add_argument("--version", action="version", version=f"forge {__version__}")
    sub = top.add_subparsers(dest="command", required=True)
    login = child(sub, "login", "Link your human account through device pairing")
    login.add_argument("--server", help="Account website origin; remembered after first login")
    login.add_argument("--no-browser", action="store_true")
    child(sub, "logout", "Clear human login credentials")
    for name in ("activate", "deactivate"):
        activate = child(sub, name, f"{name.title()} this installation")
        activate.add_argument("--headless", action="store_true")
        activate.add_argument("--token-stdin", action="store_true")
    license_parser = child(sub, "license", "Inspect or refresh signed entitlement")
    license_sub = license_parser.add_subparsers(dest="action", required=True)
    child(license_sub, "status", "Show cached entitlement status")
    refresh = child(license_sub, "refresh", "Refresh installation entitlement")
    refresh.add_argument("--headless", action="store_true")
    refresh.add_argument("--token-stdin", action="store_true")
    init = child(sub, "init", "Initialize .forge and agent integration without overwriting files")
    init.add_argument("path", nargs="?", type=Path)
    init.add_argument("--agent", action="append", choices=["codex", "claude"])
    init.add_argument("--dry-run", action="store_true")
    init.add_argument("--offline", action="store_true", help=argparse.SUPPRESS)

    launch = child(sub, "launch", "Open the project dashboard or client-owned cloud Work")
    launch.add_argument("target", nargs="?", choices=["cloud"])
    launch.add_argument(
        "--build-only", action="store_true", help="Package the cloud worker image without deploying"
    )
    launch.add_argument("--platform", choices=["linux/amd64", "linux/arm64"])
    launch.add_argument("--local", action="store_true", help=argparse.SUPPRESS)
    launch.add_argument(
        "--port",
        type=int,
        help="Local dashboard port; cloud defaults to an available loopback port",
    )
    launch.add_argument("--no-browser", action="store_true")
    cloud = child(sub, "cloud", "Operate an already-bound worker through the Docker authority")
    cloud_sub = cloud.add_subparsers(dest="action", required=True)
    child(cloud_sub, "doctor", "Inspect worker health, authentication and resource limits")
    backup = child(cloud_sub, "backup", "Quiesce an idle worker and encrypt its durable volume")
    backup.add_argument("--output", required=True, type=Path)
    backup.add_argument("--key-file", required=True, type=Path)
    restore = child(cloud_sub, "restore", "Authenticate and restore a backup into a fresh volume")
    restore.add_argument("file", type=Path)
    restore.add_argument("--key-file", required=True, type=Path)
    restore.add_argument(
        "--activate", action="store_true", help="Activate only an absent worker and reconnect Work"
    )
    restore.add_argument(
        "--image",
        help="Compatible sha256 recovery image, or current to package the installed runtime",
    )
    upgrade = child(
        cloud_sub, "upgrade", "Replace an idle runtime and retain the previous container"
    )
    upgrade.add_argument("--image", required=True)
    child(cloud_sub, "rollback", "Reactivate the exact retained runtime without replacing data")
    app = child(
        cloud_sub, "github-app", "Install a repository-scoped App identity on the coordinator"
    )
    app.add_argument("--app-id", required=True)
    app.add_argument("--installation-id", required=True)
    app.add_argument("--private-key", required=True, type=Path)
    child(sub, "doctor", "Diagnose configuration, binaries, model and connectivity")
    status = child(sub, "status", "Show observed project and run state")
    status.add_argument("--watch", action="store_true")
    checks = child(sub, "check", "Run the authoritative project acceptance inventory")
    checks.add_argument("--base", help="Read trusted policy from this base revision")
    maintenance = child(sub, "maintenance", "Observe incidents and prepare native-agent fixes")
    maintenance_sub = maintenance.add_subparsers(dest="action", required=True)
    child(maintenance_sub, "status", "Show runner, incidents and review packets")
    imported = child(
        maintenance_sub, "import-review", "Retain a local proposal for dashboard review"
    )
    imported.add_argument("source", type=Path)
    imported.add_argument("--incident", required=True)
    imported.add_argument("--label", default="Imported local verification proposal")
    controls = child(maintenance_sub, "controls", "Inspect native repository approval controls")
    controls.add_argument("--pr", type=int)
    runner = child(maintenance_sub, "run", "Run on a customer-owned persistent execution host")
    runner.add_argument("--once", action="store_true")
    mode = child(maintenance_sub, "mode", "Toggle a verification target's deployment mode")
    mode.add_argument("target")
    mode.add_argument("mode", choices=["shared", "isolated"])
    mode.add_argument("--expected-digest", required=True)
    update = child(sub, "update", "Update managed integration resources")
    updates = update.add_subparsers(dest="action", required=True)
    skills = child(updates, "skills", "Update bundled skills with conflict detection")
    skills.add_argument("--agent", action="append", choices=["codex", "claude"])
    skills.add_argument("--dry-run", action="store_true")
    for name in ("run", "test", "deploy"):
        execution = child(
            sub, name, "Execute .forge/scripts/ scripts; use --list for named selectors"
        )
        if name == "run":
            execution.add_argument("operation", nargs="?")
        execution.add_argument("--list", action="store_true")
        execution.add_argument("--env")
        execution.add_argument("--timeout", type=duration)
        execution.add_argument("--detach", action="store_true")
        execution.add_argument("--dry-run", action="store_true")
        execution.add_argument("--ref")
        execution.add_argument("--input", action="append", default=[])
        execution.add_argument("--request-id")
        execution.add_argument("--deployment")
        execution.epilog = "One --<name> selects <operation>/<name>.sh; script arguments follow --."
    runs = child(sub, "runs", "Inspect durable operation history")
    actions = runs.add_subparsers(dest="action", required=True)
    listing = child(actions, "list", "List recent runs")
    listing.add_argument(
        "--state",
        choices=["queued", "running", "succeeded", "failed", "cancelled", "timed-out", "unknown"],
    )
    listing.add_argument("--env")
    listing.add_argument("--limit", type=int, default=20)
    for name in ("inspect", "cancel"):
        action = child(actions, name, f"{name.title()} a known run")
        action.add_argument("id")
        if name == "inspect":
            action.add_argument("--logs", action="store_true")
            follow = action.add_mutually_exclusive_group()
            follow.add_argument("--watch", action="store_true")
            follow.add_argument("--wait", action="store_true")
    evidence = child(sub, "evidence", "Import externally produced evidence without execution")
    evidence_actions = evidence.add_subparsers(dest="action", required=True)
    importing = child(
        evidence_actions, "import", "Import a result.json directory and its artifacts"
    )
    importing.add_argument("directory", type=Path)
    importing.add_argument("--operation", default="test")
    agent = child(sub, "agent", "Coding-agent tools")
    agent_sub = agent.add_subparsers(dest="action", required=True)
    work = child(sub, "work", "Read and update project tickets")
    work_sub = work.add_subparsers(dest="action", required=True)
    child(work_sub, "list", "List tickets and sessions")
    linking = child(work_sub, "evidence", "Link a validated native result to a ticket")
    linking.add_argument("--ticket", required=True)
    linking.add_argument("--run", required=True)
    linking.add_argument("--layer", required=True, choices=["unit", "e2e"])
    linking.add_argument("--deployed-sha")
    linking.add_argument("--substitute", action="append", default=[])
    saving = child(work_sub, "save", "Save a ticket JSON file with optimistic concurrency")
    saving.add_argument("file", type=Path)
    saving.add_argument("--revision", type=int, default=0)
    context = child(agent_sub, "context", "Assemble focused architecture and document context")
    context.add_argument("--task")
    context.add_argument("--scope", action="append", default=[])
    context.add_argument("--require-flow", action="append", default=[])
    context.add_argument("--mode", choices=["plan", "build", "review"], default="plan")
    context.add_argument("--format", choices=["markdown", "json", "yaml"], default="markdown")
    context.add_argument("--output", type=Path)
    model = child(sub, "model", "Portable model snapshots")
    model_sub = model.add_subparsers(dest="action", required=True)
    export = child(model_sub, "export", "Export snapshot or read-only HTML")
    export.add_argument("--format", choices=["json", "yaml", "html"], default="json")
    export.add_argument("--output", type=Path)
    diagnostics = child(sub, "diagnostics", "Export allowlisted support metadata")
    diagnostics.add_argument("--output", type=Path, default=Path("forge-diagnostics.json"))
    completion = child(sub, "completion", "Generate dynamic Bash or Zsh completion")
    completion.add_argument("shell", choices=["bash", "zsh"])
    return top


def public_run(run: dict[str, Any]) -> dict[str, Any]:
    """Exclude raw script inputs and configuration from ordinary command output."""
    return {
        key: value for key, value in run.items() if key not in {"inputs", "arguments", "settings"}
    }


def emit(value: Any, as_json: bool = False) -> None:
    """Print structured data; JSON is also the compact default for complex results."""

    def clean(item: Any) -> Any:
        if isinstance(item, str):
            return redact(item)
        if isinstance(item, dict):
            return {key: clean(part) for key, part in item.items()}
        if isinstance(item, list):
            return [clean(part) for part in item]
        return item

    print(json.dumps(clean(value), indent=None if as_json else 2, sort_keys=True))


# @forge:code
# id: dispatch_cli
# name: Dispatch CLI
# description: Dispatch supported operations with validated flags and stable exit codes.
# component: component:cli_interface
# symbol: main
# @forge:end
def main(argv: list[str] | None = None) -> int:
    """Run a public command and return an actionable process status."""
    arguments = list(sys.argv[1:] if argv is None else argv)
    script_args = []
    if "--" in arguments:
        index = arguments.index("--")
        script_args = arguments[index + 1 :]
        arguments = arguments[:index]
    cli = parser()
    args, unknown = cli.parse_known_args(arguments)
    args.json = getattr(args, "json", False)
    args.project = getattr(args, "project", None)
    args.verbose = getattr(args, "verbose", False)
    try:
        if args.command not in {"run", "test", "deploy"} and (unknown or script_args):
            raise CliError("Unexpected arguments: " + " ".join(unknown + script_args))
        args.selectors = []
        for option in unknown:
            if not option.startswith("--") or option[2:] in RESERVED:
                raise CliError("Unknown flag; pass script arguments after --")
            args.selectors.append(identifier(option[2:]))
        args.script_args = script_args
        if args.verbose:
            print(f"Forge {__version__}: {args.command}", file=sys.stderr)
        from . import services

        if args.command == "login":
            if args.server:
                services.configure_server(args.server)
            emit(services.login(args.no_browser), args.json)
            return 0
        if args.command == "logout":
            emit(services.logout(), args.json)
            return 0
        if args.command in {"activate", "deactivate"}:
            emit(
                services.activation(args.command, args.headless, args.token_stdin),
                args.json,
            )
            return 0
        if args.command == "license":
            result = (
                services.license_status()
                if args.action == "status"
                else services.activation(
                    "refresh", headless=args.headless, token_stdin=args.token_stdin
                )
            )
            emit(result, args.json)
            return 0 if result.get("activated") else 1
        if args.command == "completion":
            print(completion(args.shell))
            return 0
        from . import project as project_api

        if args.command == "init":
            root = (args.path or args.project or Path.cwd()).resolve()
            result = project_api.initialize(root, args.agent, None, args.dry_run)
            emit(result, args.json)
            return int(bool(result["skills"]["conflicts"]))
        root = project(args.project)
        if args.command == "check":
            from .checks import run_checks

            result = run_checks(root, base=args.base)
            emit(result, args.json)
            return int(result["state"] != "passed" or result["maintainer_review_required"])
        if args.command == "maintenance":
            from .maintenance import Runner
            from .maintenance import status as maintenance_status
            from .maintenance_config import set_mode

            if args.action == "import-review":
                from .common import read_object, safe
                from .file_records import identity
                from .maintenance_review import archive

                source = args.source.resolve()
                packet = read_object(
                    safe(
                        source,
                        ".forge/local/maintenance/candidates/"
                        + identity(args.incident)
                        + "/review.json",
                    )
                )
                emit(archive(root, source, packet, args.label), args.json)
                return 0
            if args.action == "controls":
                from .governance import inspect_controls

                result = inspect_controls(root, args.pr)
                emit(result, args.json)
                return int(result["state"] != "verified")
            if args.action == "status":
                emit(maintenance_status(root), args.json)
            elif args.action == "mode":
                emit(set_mode(root, args.target, args.mode, args.expected_digest), args.json)
            elif args.once:
                emit(Runner(root).once(), args.json)
            else:
                Runner(root).run()
            return 0
        if args.command == "update":
            result = project_api.update_skills(root, args.agent, args.dry_run)
            emit(result, args.json)
            return int(bool(result["conflicts"]))
        if args.command == "cloud":
            from . import cloud_ops

            if args.action == "doctor":
                result = cloud_ops.doctor(root)
            elif args.action == "backup":
                result = cloud_ops.backup(root, args.output, args.key_file)
            elif args.action == "restore":
                result = cloud_ops.restore(
                    root, args.file, args.key_file, args.activate, args.image
                )
            elif args.action == "github-app":
                result = cloud_ops.configure_github_app(
                    root, args.app_id, args.installation_id, args.private_key
                )
            else:
                result = cloud_ops.replace(
                    root, getattr(args, "image", None), args.action == "rollback"
                )
            emit(result, args.json)
            return 0
        if args.command == "doctor":
            result = project_api.doctor(root)
            emit(result, args.json)
            return int(not result["ok"])
        if args.command == "status":
            while True:
                emit(project_api.status(root), args.json)
                if not args.watch:
                    return 0
                time.sleep(2)
        if args.command == "diagnostics":
            emit(project_api.diagnostics(root, args.output), args.json)
            return 0
        if args.command == "launch":
            from .dashboard import launch

            if args.port is not None and not 1 <= args.port <= 65535:
                raise CliError("Port must be between 1 and 65535")
            if args.target == "cloud":
                from .cloud import launch_cloud

                if args.local:
                    raise CliError("Choose local launch or cloud, not both")
                emit(
                    launch_cloud(root, args.port, args.no_browser, args.build_only, args.platform),
                    args.json,
                )
            else:
                if args.build_only or args.platform:
                    raise CliError("Image options require forge launch cloud")
                emit(launch(root, args.port or 4174, args.no_browser), args.json)
            return 0
        if args.command == "work":
            from .work import local_store

            if args.action == "evidence":
                from .work import attach_evidence

                emit(
                    attach_evidence(
                        root, args.ticket, args.run, args.layer, args.deployed_sha, args.substitute
                    ),
                    args.json,
                )
                return 0
            work_store = local_store(root)
            emit(
                work_store.save(json.loads(args.file.read_text()), args.revision)
                if args.action == "save"
                else work_store.listing(),
                args.json,
            )
            return 0
        if args.command in {"model", "agent"}:
            from . import views

            if args.json:
                args.format = "json"
            content, invalid = (
                views.export(root, args.format)
                if args.command == "model"
                else views.context(
                    root,
                    args.scope,
                    args.task,
                    args.mode,
                    args.format,
                    required_flows=args.require_flow,
                )
            )
            if args.output:
                with args.output.open("x") as stream:
                    stream.write(content)
            else:
                print(content, end="")
            return int(invalid)
        from . import execution
        from .store import TERMINAL, Store

        if args.command in {"run", "test", "deploy"}:
            operation = args.operation if args.command == "run" else args.command
            if args.list or (not args.selectors and args.command in {"test", "deploy"}):
                if args.selectors or script_args:
                    raise CliError("--list does not execute a selected script")
                emit({"scripts": discover(root, operation)}, args.json)
                return 0
            if not operation:
                raise CliError("Choose an operation or use forge run --list")
            plan = resolve(root, args)
            result = execution.submit(root, plan, args)
            emit(public_run(result), args.json)
            return execution.exit_code(result)
        if args.command == "evidence":
            from .evidence import import_evidence

            result = import_evidence(root, args.directory, args.operation)
            emit(public_run(result), args.json)
            return execution.exit_code(result)
        if args.command == "runs":
            store = Store(root)
            if args.action == "list":
                if args.limit < 1:
                    raise CliError("--limit must be positive")
                run_rows = [
                    public_run(run)
                    for run in store.list()
                    if (not args.state or run["state"] == args.state)
                    and (not args.env or run["environment"] == args.env)
                ]
                emit(run_rows[: args.limit], args.json)
                return 0
            while True:
                result = execution.inspect(root, args.id, args.action)
                waiting = getattr(args, "wait", False)
                if not waiting or result["state"] in TERMINAL | {"unknown"}:
                    output = public_run(result)
                    if getattr(args, "logs", False):
                        path = store.directory(args.id) / "output.log"
                        if path.exists():
                            with path.open("rb") as stream:
                                stream.seek(max(0, path.stat().st_size - 65536))
                                output["logs_tail"] = redact(stream.read().decode(errors="replace"))
                    emit(output, args.json)
                if result["state"] in TERMINAL | {"unknown"} or not (
                    waiting or getattr(args, "watch", False)
                ):
                    return execution.exit_code(result)
                time.sleep(1)
        raise CliError("Unsupported command")
    except KeyboardInterrupt:
        return 130
    except (ValueError, OSError, KeyError, TypeError, subprocess.SubprocessError) as exc:
        emit({"error": str(exc)}, args.json)
        return 2


def completion(shell: str) -> str:
    """Generate completion that discovers project script names at invocation time."""
    # Completion reads paths only and never executes project scripts.
    body = r"""
_forge_complete() {
  local operation="${COMP_WORDS[1]}" current="${COMP_WORDS[COMP_CWORD]}" base=".forge/scripts"
  if [[ "$operation" == run ]]; then operation="${COMP_WORDS[2]}"; fi
  local root="$PWD"
  while [[ "$root" != / && ! -f "$root/.forge/project.yaml"
           && ! -f "$root/.forge/settings.json" ]]; do root="${root%/*}"; done
  base="$root/.forge/scripts"
  local options="--help --project --json --verbose"
  if [[ "$operation" == test || "$operation" == deploy || -d "$base/$operation" ]]; then
    local file
    for file in "$base/$operation/"*.sh; do
      [[ -f "$file" && ! -L "$file" ]] || continue
      file="${file##*/}"; options="$options --${file%.sh}"
    done
    options="$options --list --env --dry-run --detach --timeout"
  elif [[ "${COMP_WORDS[1]}" == run ]]; then
    local file
    for file in "$base/"*; do
      [[ -e "$file" && ! -L "$file" ]] || continue
      file="${file##*/}"; options="$options ${file%.sh}"
    done
  elif [[ "${COMP_WORDS[1]}" == launch ]]; then
    options="$options cloud --port --no-browser --build-only --platform"
  elif [[ "$COMP_CWORD" == 1 ]]; then
    options="login logout activate deactivate license init launch doctor status update"
    options="$options run test deploy runs evidence agent work model check maintenance"
    options="$options diagnostics completion"
  fi
  COMPREPLY=( $(compgen -W "$options" -- "$current") )
}
complete -F _forge_complete forge
"""
    return ("autoload -Uz bashcompinit\nbashcompinit\n" if shell == "zsh" else "") + body
