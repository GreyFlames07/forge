"""Owned fault-injection host for actual Forge CLI tickets and JSON metadata.

This adapter is test infrastructure, not a second Forge storage implementation.
Ticket commands, validation, atomic writes, session ownership and replay protection
come from the installed Forge CLI and WorkStore.
"""

import json
import shutil
import stat
import subprocess
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from ticket_defaults import DEFAULT_STATUS

from forge_cli.file_records import write
from forge_cli.work import local_store

started = time.monotonic()
print("Initializing native Forge verification host", file=sys.stderr, flush=True)
state = Path(sys.argv[1])
target = state.with_suffix(".forge-workspace")
backup = state.with_suffix(".backup")
forge = str(Path(sys.executable).with_name("forge"))
revision = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
subprocess.run(
    [forge, "--project", str(target), "init", "--offline"],
    check=True,
    stdout=subprocess.DEVNULL,
    stderr=None,
)


def cli(*arguments: str) -> dict:
    """Use public Forge commands and their actual JSON results."""
    result = subprocess.run(
        [forge, "--project", str(target), *arguments, "--json"],
        capture_output=True,
        text=True,
        timeout=15,
    )
    if result.returncode:
        raise ValueError("Forge command failed: " + result.stdout[:1000])
    return json.loads(result.stdout)


def save_ticket(key: str, status: str, reserve: bool = True) -> None:
    """Persist a native ticket and reserve its native deduplicated handoff record."""
    value = {
        "version": 1,
        "id": key,
        "title": "Repair Forge agent context generation",
        "type": "bug",
        "status": status,
        "priority": "normal",
        "description": "Preserve project knowledge and verification context in Forge.",
        "model_refs": [],
        "acceptance": [
            {"id": "AC1", "description": "Ready tickets retain their intended status in JSON"}
        ],
        "verification": {},
        "delivery": {"base_branch": "main"},
    }
    previous = next((r for r in cli("work", "list")["tickets"] if r["ticket"]["id"] == key), None)
    payload = target / ".forge/local/ticket-input.json"
    write(payload, value)
    cli("work", "save", str(payload), "--revision", str(previous["revision"] if previous else 0))
    if reserve and status == "ready":
        local_store(target).launch(key, "codex", key, "local", "owned-test-host")


save_ticket("FORGE-HEALTH", "ready", False)


class Handler(BaseHTTPRequestHandler):
    """Expose only owned test operations over actual Forge state."""

    def log_message(self, *_: object) -> None:
        pass

    def do_GET(self) -> None:
        listing = cli("work", "list")
        tickets = sorted([[r["ticket"]["id"], r["ticket"]["status"]] for r in listing["tickets"]])
        payload, code = {"tickets": tickets, "launches": listing["launches"]}, 200
        if self.path == "/revision":
            payload = {"revision": revision}
        elif self.path == "/health":
            payload = {"healthy": ["FORGE-HEALTH", "ready"] in tickets, "revision": revision}
        elif self.path == "/admin":
            if not listing["launches"]:
                payload, code = {"error": "No session available for the ownership check"}, 409
            else:
                try:
                    local_store(target).report(
                        listing["launches"][0]["id"],
                        "foreign-actor",
                        "owned-test-host",
                        "completed",
                        "",
                    )
                except ValueError:
                    payload, code = {"error": "Forge rejected a foreign session actor"}, 403
        elif self.path == "/storage":
            files = list((target / ".forge/tickets").glob("*.json"))
            files += list((target / ".forge/local/work/requests").glob("*.json"))
            files += list((target / ".forge/local/agent-sessions").glob("*/session.json"))
            payload = {
                "backend": "forge-json",
                "files": len(files),
                "private": bool(files)
                and all(stat.S_IMODE(p.stat().st_mode) & 0o077 == 0 for p in files),
                "sqlite_files": len(list(target.rglob("*.sqlite*"))),
            }
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(json.dumps(payload).encode())

    def do_POST(self) -> None:
        if self.path == "/fault":
            save_ticket("FORGE-HEALTH", DEFAULT_STATUS, False)
        elif self.path == "/backup":
            if backup.exists():
                shutil.rmtree(backup)
            shutil.copytree(target / ".forge", backup)
        elif self.path == "/restore":
            shutil.rmtree(target / ".forge")
            shutil.copytree(backup, target / ".forge")
        elif self.path == "/interrupt":
            # Terminate an actual Forge writer immediately before its atomic rename.
            command = """import os,sys
from pathlib import Path
from forge_cli.work import local_store
store=local_store(Path(sys.argv[1])); row=store.listing()['tickets'][0]
Path.replace=lambda *args,**kwargs: os._exit(17)
store.save({**row['ticket'],'status':'done'},row['revision'])
"""
            result = subprocess.run([sys.executable, "-c", command, str(target)], timeout=10)
            if result.returncode != 17:
                raise RuntimeError("Atomic-write interruption was not exercised")
        else:
            data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            save_ticket(data["request"], DEFAULT_STATUS)
        self.do_GET()


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
temporary = state.with_suffix(".pending")
temporary.write_text(json.dumps({"port": server.server_port, "revision": revision}))
temporary.replace(state)
print(f"Ready at {revision} after {time.monotonic() - started:.2f}s", file=sys.stderr, flush=True)
server.serve_forever()
