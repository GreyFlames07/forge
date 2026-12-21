"""Bounded, read-only presentation of native coding-agent session output."""

import json
import re
from pathlib import Path
from typing import Any

from .common import redact, safe
from .work import local_store

MAX_BYTES = 1024 * 1024
MAX_EVENTS = 100
MAX_TEXT = 6000


def _scrub(value: Any) -> Any:
    """Remove credential-bearing fields before serializing structured tool inputs."""
    if isinstance(value, dict):
        return {
            key: "[REDACTED]"
            if re.search(r"token|password|secret|api[_-]?key|authorization", str(key), re.I)
            else _scrub(item)
            for key, item in value.items()
        }
    if isinstance(value, list):
        return [_scrub(item) for item in value]
    return value


def _text(value: Any) -> str:
    """Render plain text with common credentials redacted before truncation."""
    text = value if isinstance(value, str) else json.dumps(_scrub(value), ensure_ascii=False)
    text = re.sub(
        r'("[^"]*(?:token|password|secret|api[_-]?key|authorization)[^"]*"\s*:\s*)"(?:\\.|[^"\\])*"',
        r'\1"[REDACTED]"',
        text,
        flags=re.I,
    )
    text = redact(text)
    text = re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", text)
    return text[:MAX_TEXT] + ("\n… output truncated" if len(text) > MAX_TEXT else "")


def parse_events(content: bytes) -> list[dict[str, str]]:
    """Normalize public messages and tool activity, excluding prompts and reasoning."""
    events: dict[str, dict[str, str]] = {}

    def add(key: str, kind: str, title: str, text: Any, state: str = "") -> None:
        events.pop(key, None)
        events[key] = {"id": key, "kind": kind, "title": title, "text": _text(text), "state": state}

    for index, line in enumerate(content.splitlines()):
        try:
            value = json.loads(line)
        except (ValueError, UnicodeDecodeError):
            # stderr may be mixed in; never expose arbitrary structured protocol payloads.
            if line and not line.lstrip().startswith((b"{", b"[")):
                add(f"log-{index}", "notice", "CLI output", line.decode("utf-8", errors="replace"))
            continue
        if not isinstance(value, dict):
            continue
        event_type = value.get("type")
        item = value.get("item")
        if event_type in {"item.started", "item.updated", "item.completed"} and isinstance(
            item, dict
        ):
            key = str(item.get("id", index))
            kind = item.get("type")
            state = str(item.get("status", ""))
            if kind == "agent_message":
                add(key, "message", "Agent", item.get("text", ""))
            elif kind == "command_execution":
                exit_code = item.get("exit_code")
                add(
                    key,
                    "command",
                    item.get("command", "Command"),
                    item.get("aggregated_output", ""),
                    f"exit {exit_code}" if exit_code is not None else state or "running",
                )
            elif kind == "file_change":
                add(key, "files", "File changes", item.get("changes", []), state)
            elif kind == "mcp_tool_call":
                add(key, "tool", str(item.get("tool", "Tool call")), "", state)
        elif event_type in {"error", "turn.failed"}:
            add(
                f"error-{index}",
                "error",
                "Agent error",
                value.get("message", value.get("error", "Run failed")),
            )
        elif event_type in {"assistant", "user"}:
            message = value.get("message", {})
            blocks = message.get("content", []) if isinstance(message, dict) else []
            if not isinstance(blocks, list):
                continue
            for number, block in enumerate(blocks):
                if not isinstance(block, dict):
                    continue
                key = str(block.get("id", block.get("tool_use_id", f"{index}-{number}")))
                if block.get("type") == "text" and event_type == "assistant":
                    add(key, "message", "Agent", block.get("text", ""))
                elif block.get("type") == "tool_use":
                    add(
                        key,
                        "tool",
                        str(block.get("name", "Tool")),
                        block.get("input", {}),
                        "started",
                    )
                elif block.get("type") == "tool_result":
                    previous = events.get(key, {})
                    add(
                        key,
                        "tool",
                        previous.get("title", "Tool result"),
                        block.get("content", ""),
                        "failed" if block.get("is_error") else "completed",
                    )
        elif event_type == "result":
            add(
                f"result-{index}",
                "message",
                "Agent result",
                value.get("result", ""),
                "failed" if value.get("is_error") else "completed",
            )
    # Commands can themselves contain credentials; sanitize titles as well as output.
    return [
        {**event, "title": _text(event["title"])} for event in list(events.values())[-MAX_EVENTS:]
    ]


# @forge:code
# id: read_agent_activity
# name: Read Agent Activity
# description: Read bounded native session messages and tools for an owned local launch without
#   exposing prompts or reasoning.
# component: component:project_work
# @forge:end
def activity(root: Path, run_id: str) -> dict[str, Any]:
    """Read only a known local launch's log; never accept an arbitrary file path."""
    if not isinstance(run_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,128}", run_id):
        raise ValueError("Invalid agent session")
    store = local_store(root)
    row = store.launches.get(run_id)
    if row and row["actor"] != "local":
        row = None
    if row is None:
        raise ValueError("Agent session not found")
    path = safe(root, f".forge/local/agent-sessions/{run_id}/session.jsonl")
    if not path.exists():
        return {"events": [], "truncated": False, "available": False}
    with path.open("rb") as stream:
        size = stream.seek(0, 2)
        start = max(0, size - MAX_BYTES)
        stream.seek(start)
        content = stream.read(MAX_BYTES)
    if start:
        content = content.partition(b"\n")[2]
    # A writer may not yet have finished its final JSON record.
    complete = content[: content.rfind(b"\n") + 1]
    events = parse_events(complete)
    return {
        "events": events,
        "truncated": bool(start) or len(events) == MAX_EVENTS,
        "available": True,
    }
