"""Run the actual ZAP scanner, confined to disposable loopback services."""

from __future__ import annotations

import json
import os
import secrets
import shutil
import socket
import subprocess
import time
import urllib.parse
import urllib.request
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator


def executable() -> str:
    """Resolve an established scanner; absence fails rather than replacing the scan."""
    candidates = [
        os.environ.get("FORGE_ZAP_EXECUTABLE"),
        shutil.which("zap.sh"),
        "/Applications/ZAP.app/Contents/Java/zap.sh",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).is_file():
            return candidate
    raise AssertionError("ZAP is required; run scripts/install_zap.py or set FORGE_ZAP_EXECUTABLE")


@contextmanager
def scanner(directory: Path) -> Iterator[Any]:
    """Use an isolated ZAP home/API key and selected non-cryptographic application rules."""
    directory.mkdir()
    (directory / "home").mkdir()
    with socket.socket() as listener:
        listener.bind(("127.0.0.1", 0))
        port = listener.getsockname()[1]
    key = secrets.token_hex(24)
    log = (directory / "scanner.log").open("w")
    process = subprocess.Popen(
        [
            executable(),
            "-Xmx512m",
            "-daemon",
            "-host",
            "127.0.0.1",
            "-port",
            str(port),
            "-dir",
            str(directory / "home"),
            "-config",
            f"api.key={key}",
            "-config",
            "autoupdate.checkOnStart=false",
            "-config",
            "autoupdate.checkAddonUpdates=false",
            "-config",
            "callhome.enabled=false",
            "-config",
            "scanner.threadPerHost=2",
        ],
        stdout=log,
        stderr=subprocess.STDOUT,
    )

    def call(component: str, kind: str, action: str, **parameters: object) -> dict[str, Any]:
        url = f"http://127.0.0.1:{port}/JSON/{component}/{kind}/{action}/?"
        url += urllib.parse.urlencode(
            {k: str(v).lower() if isinstance(v, bool) else v for k, v in parameters.items()}
        )
        request = urllib.request.Request(url, headers={"X-ZAP-API-Key": key})
        with urllib.request.urlopen(request, timeout=15) as response:
            value = json.load(response)
        assert "code" not in value, value
        return value

    try:
        deadline = time.monotonic() + 60
        while True:
            assert process.poll() is None, (directory / "scanner.log").read_text()[-4000:]
            try:
                call("core", "view", "version")
                break
            except OSError:
                assert time.monotonic() < deadline, "ZAP readiness timed out"
                time.sleep(0.2)
        yield call
    finally:
        if process.poll() is None:
            process.terminate()
        try:
            process.wait(timeout=15)
        except subprocess.TimeoutExpired:
            process.kill()
            process.wait(timeout=5)
        log.close()


def scan(
    origin: str, path: str, directory: Path, *, static_pages: bool = False
) -> list[dict[str, Any]]:
    """Spider/passively inspect the site, then actively probe XSS, traversal and SQL boundaries."""
    parsed = urllib.parse.urlsplit(origin)
    assert parsed.scheme == "http" and parsed.hostname == "127.0.0.1" and parsed.port
    target = origin + path
    with scanner(directory) as call:
        call("core", "action", "accessUrl", url=target, followRedirects=False)
        spider = call(
            "spider", "action", "scan", url=target, maxChildren=5, recurse=True, subtreeOnly=True
        )["scan"]
        deadline = time.monotonic() + 120
        while call("spider", "view", "status", scanId=spider)["status"] != "100":
            assert time.monotonic() < deadline, "ZAP spider timed out"
            time.sleep(0.2)
        # Confine active scanning to one caller-owned URL and three application-layer rule families.
        call("ascan", "action", "disableAllScanners")
        call("ascan", "action", "enableScanners", ids="6,40012,40018")
        selected = call("ascan", "view", "scanners")["scanners"]
        assert {row["id"] for row in selected if row["enabled"] == "true"} == {
            "6",
            "40012",
            "40018",
        }
        active = call("ascan", "action", "scan", url=target, recurse=False)["scan"]
        deadline = time.monotonic() + 180
        while call("ascan", "view", "status", scanId=active)["status"] != "100":
            assert time.monotonic() < deadline, "ZAP application scan timed out"
            time.sleep(0.2)
        deadline = time.monotonic() + 60
        while call("pscan", "view", "recordsToScan")["recordsToScan"] != "0":
            assert time.monotonic() < deadline, "ZAP passive scan did not drain"
            time.sleep(0.2)
        urls = call("core", "view", "urls")["urls"]
        assert urls and all(urllib.parse.urlsplit(url).netloc == parsed.netloc for url in urls), (
            urls
        )
        alerts = call("core", "view", "alerts", baseurl=origin, start=0, count=10000)["alerts"]
        (directory / "alerts.json").write_text(json.dumps(alerts, indent=2))

        # GitHub Pages only enforces CSP in HTML. frame-ancestors is header-only;
        # accept precisely that documented hosting limitation, never other CSP gaps.
        def pages_limitation(alert: dict[str, Any]) -> bool:
            return static_pages and (
                alert.get("alertRef") == "10020-1"
                or (
                    alert.get("alertRef") == "10055-13"
                    and alert.get("other", "").strip()
                    == (
                        "The directive(s): frame-ancestors is/are among the directives "
                        "that do not fallback to default-src."
                    )
                )
            )

        unexpected = [
            alert
            for alert in alerts
            if (
                str(alert.get("risk", "")).lower() in {"medium", "high"}
                or int(alert.get("riskcode", "0")) >= 2
            )
            and not pages_limitation(alert)
        ]
        assert not unexpected, json.dumps(unexpected, indent=2)
        return alerts
