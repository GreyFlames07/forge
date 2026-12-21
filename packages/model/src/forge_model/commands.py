"""CLI adapters for shared model APIs; no query or review rules live here."""

import argparse
import json
from pathlib import Path
from typing import Any

from .engine import crawl
from .maintenance import maintain
from .queries import compare, reviews, trace
from .snapshots import load_snapshot, migrate_snapshot
from .source import ModelInputError
from .types import Result

COMMANDS = {"crawl", "trace", "compare", "reviews", "maintain", "migrate", "migrate-layout"}


# @forge:code
# id: model_query_commands
# name: Model Query Commands
# description: Expose shared trace, compare, review, maintenance and migration APIs
#   as CLI commands.
# component: component:model_engine
# symbol: run_command
# verification:
#   required: []
# @forge:end
def run_command(arguments: list[str]) -> int:
    """Parse subcommands and print portable JSON usable by humans and agent tools."""
    parser = argparse.ArgumentParser(prog="forge-model")
    sub = parser.add_subparsers(dest="command", required=True)
    for name in sorted(COMMANDS - {"crawl"}):
        child = sub.add_parser(name)
        if name != "migrate":
            child.add_argument("--root", type=Path, default=Path.cwd())
            child.add_argument("--history-limit", type=int, default=100)
        if name in {"trace", "reviews"}:
            group = child.add_mutually_exclusive_group()
            group.add_argument("--revision")
            group.add_argument("--snapshot", type=Path)
        if name == "trace":
            child.add_argument("ref")
            child.add_argument(
                "--direction", choices=["both", "upstream", "downstream"], default="both"
            )
            child.add_argument("--depth", type=int, default=20)
            child.add_argument("--to")
        if name == "compare":
            base = child.add_mutually_exclusive_group(required=True)
            base.add_argument("--base")
            base.add_argument("--base-snapshot", type=Path)
            head = child.add_mutually_exclusive_group()
            head.add_argument("--head")
            head.add_argument("--head-snapshot", type=Path)
            child.add_argument("--fail-on-change", action="store_true")
        if name == "reviews":
            child.add_argument("--ref", help="Scope to this item and its downstream dependants")
            child.add_argument("--base", help="Include inferred impact since this Git revision")
            child.add_argument("--check", action="store_true", help="Exit 1 while reviews remain")
        if name == "maintain":
            child.add_argument("ref")
            child.add_argument("--action", choices=["update", "review", "no_change"], required=True)
            child.add_argument("--reason", required=True)
            child.add_argument("--actor", required=True)
            child.add_argument("--write", action="store_true")
            child.add_argument("--expected-digest")
        if name == "migrate-layout":
            child.add_argument("--write", action="store_true")
            child.add_argument("--expected-digest")
        if name == "migrate":
            child.add_argument("snapshot", type=Path)
            child.add_argument("--to", default="1.1.0")
            child.add_argument(
                "--output", type=Path, help="New file; never overwrites existing files"
            )
    args = parser.parse_args(arguments)
    error = False

    def read(snapshot: Path | None = None, revision: str | None = None) -> Result:
        nonlocal error
        result = (
            load_snapshot(snapshot) if snapshot else crawl(args.root, args.history_limit, revision)
        )
        error |= any(f.severity == "error" for f in result.findings)
        return result

    payload: dict[str, Any]
    if args.command == "migrate-layout":
        from .layout import migrate_layout

        payload = migrate_layout(args.root, args.write, args.expected_digest)
    elif args.command == "trace":
        payload = trace(
            read(args.snapshot, args.revision), args.ref, args.direction, args.depth, args.to
        )
    elif args.command == "compare":
        payload = compare(read(args.base_snapshot, args.base), read(args.head_snapshot, args.head))
        error |= args.fail_on_change and (
            bool(payload["changes"]) or payload["source_comparison"] == "unavailable"
        )
    elif args.command == "reviews":
        current = read(args.snapshot, args.revision)
        delta = compare(read(revision=args.base), current) if args.base else None
        payload = reviews(current, delta, args.ref)
        error |= args.check and bool(payload["unresolved"])
    elif args.command == "maintain":
        payload = maintain(
            args.root,
            args.ref,
            args.action,
            args.reason,
            args.actor,
            args.write,
            args.expected_digest,
        )
    else:
        if args.snapshot.stat().st_size > 64 * 1024 * 1024:
            raise ModelInputError("Snapshot exceeds 64 MB")
        value = json.loads(args.snapshot.read_text())
        if not isinstance(value, dict):
            raise ModelInputError("Snapshot must be an object")
        payload = migrate_snapshot(value, args.to)
        if args.output:
            with args.output.open("x") as stream:
                stream.write(json.dumps(payload, sort_keys=True, indent=2) + "\n")
    print(json.dumps(payload, sort_keys=True, indent=2))
    return int(error)
