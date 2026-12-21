"""Native event presentation and local session access boundaries."""

import json
from pathlib import Path

import pytest
from test_work import ticket

from forge_cli.agent_activity import MAX_BYTES, activity, parse_events
from forge_cli.work import local_store


# @forge:test_case
# id: agent_activity_integrity
# name: Agent Activity Integrity
# description: Read native session updates while rejecting unknown sessions, path escapes and
#   reasoning payloads.
# verifies:
# - criterion: criterion:agent_activity_visibility
#   description: Bound native messages and command results to owned local sessions.
# @forge:end
def test_native_events_replace_progress_and_exclude_private_content() -> None:
    values = [
        {
            "type": "item.started",
            "item": {
                "id": "c1",
                "type": "command_execution",
                "command": "echo token=secret",
                "status": "in_progress",
            },
        },
        {
            "type": "item.completed",
            "item": {
                "id": "c1",
                "type": "command_execution",
                "command": "echo token=secret",
                "aggregated_output": "passed",
                "exit_code": 0,
            },
        },
        {
            "type": "item.completed",
            "item": {"id": "reason", "type": "reasoning", "text": "private"},
        },
        {
            "type": "assistant",
            "message": {
                "content": [
                    {"type": "thinking", "thinking": "private"},
                    {"type": "text", "text": "Running tests"},
                ]
            },
        },
        {
            "type": "assistant",
            "message": {
                "content": [
                    {"type": "tool_use", "id": "t1", "name": "Bash", "input": {"command": "pytest"}}
                ]
            },
        },
        {
            "type": "user",
            "message": {
                "content": [
                    {"type": "tool_result", "tool_use_id": "t1", "content": "3 passed"},
                    {"type": "text", "text": "private prompt"},
                ]
            },
        },
    ]
    events = parse_events(b"\n".join(json.dumps(value).encode() for value in values))
    assert len(events) == 3
    assert events[0]["state"] == "exit 0" and events[0]["text"] == "passed"
    assert "secret" not in json.dumps(events) and "private" not in json.dumps(events)
    assert events[-1]["title"] == "Bash" and events[-1]["state"] == "completed"


def test_activity_checks_owner_and_bounds_partial_output(tmp_path: Path) -> None:
    store = local_store(tmp_path)
    store.save(ticket(), 0)
    store.launch("WORK-1", "codex", "request-1", "local", "local")
    assert activity(tmp_path, "request-1")["available"] is False
    folder = tmp_path / ".forge/local/agent-sessions/request-1"
    folder.mkdir(parents=True, exist_ok=True)
    complete = (
        json.dumps(
            {"type": "item.completed", "item": {"type": "agent_message", "text": "Ready"}}
        ).encode()
        + b"\n"
    )
    (folder / "session.jsonl").write_bytes(b"x" * (MAX_BYTES + 1) + b"\n" + complete + b'{"type":')
    result = activity(tmp_path, "request-1")
    assert result["truncated"] is True
    assert len(result["events"]) == 1 and result["events"][0]["text"] == "Ready"
    for run_id in ("../request-1", "unknown"):
        with pytest.raises(ValueError):
            activity(tmp_path, run_id)
    (folder / "session.jsonl").unlink()
    (folder / "session.jsonl").symlink_to(tmp_path / "secret")
    with pytest.raises(ValueError):
        activity(tmp_path, "request-1")


def test_foreign_actor_cannot_read_session(tmp_path: Path) -> None:
    store = local_store(tmp_path)
    store.save(ticket(), 0)
    store.launch("WORK-1", "codex", "foreign", "alice", "machine")
    with pytest.raises(ValueError, match="not found"):
        activity(tmp_path, "foreign")


def test_structured_credentials_are_redacted_before_serialization() -> None:
    record = {
        "type": "assistant",
        "message": {
            "content": [
                {
                    "type": "tool_use",
                    "id": "t",
                    "name": "Request",
                    "input": {
                        "token": "example-secret-value",
                        "nested": [{"password": "example-password-value"}],
                        "headers": {"Authorization": "Bearer example-bearer"},
                    },
                }
            ]
        },
    }
    events = parse_events(json.dumps(record).encode())
    rendered = json.dumps(events)
    assert "example-" not in rendered
    assert "[REDACTED]" in rendered
    record = {"type": "result", "result": '{"api_key": "example-secret-value"}'}
    assert "example-secret-value" not in json.dumps(parse_events(json.dumps(record).encode()))
