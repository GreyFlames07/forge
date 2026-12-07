"""Repository-scoped, short-lived GitHub App credentials owned only by the coordinator."""

import json
import re
import subprocess
import sys
import time
import urllib.request
from datetime import datetime
from pathlib import Path
from typing import Any

import jwt

from .common import CliError
from .file_records import locked, read, write
from .github_auth import origin
from .services import NoRedirect

CONFIG = Path("/var/lib/forge/config/github-app.json")
KEY = Path("/var/lib/forge/config/github-app.pem")
CACHE = Path("/var/lib/forge/home/.config/forge-github-app")


def configuration(root: Path) -> dict[str, Any] | None:
    """Validate fixed deployment-secret paths and the exact configured repository identity."""
    if not CONFIG.exists():
        return None
    if CONFIG.is_symlink() or KEY.is_symlink():
        raise CliError("GitHub App configuration cannot use symlinks")
    value = read(CONFIG)
    target = origin(root)
    if (
        not isinstance(value, dict)
        or set(value) != {"app_id", "installation_id", "repository"}
        or not target
        or value["repository"].lower() != target[1].lower()
        or not all(str(value[k]).isdigit() for k in ("app_id", "installation_id"))
        or not KEY.is_file()
        or KEY.stat().st_size > 16384
        or KEY.stat().st_mode & 0o077
    ):
        raise CliError("GitHub App deployment configuration or secret permissions are invalid")
    return value


# @forge:code
# id: repository_github_app_credentials
# name: Repository GitHub App Credentials
# description: Exchange a deployment-owned App key for bounded installation tokens restricted
#   to the configured repository and contents/PR permissions; keep secrets outside task execution.
# component: component:cli_cloud_launcher
# symbol: token
# @forge:end
def token(root: Path) -> str:
    """Return a native-only installation token; never serialize it in public status or logs."""
    cfg = configuration(root)
    if cfg is None:
        raise CliError("A repository-scoped GitHub App is not configured")
    with locked(CACHE):
        path = CACHE / "token.json"
        if path.exists():
            value = read(path)
            if value.get("configuration") == cfg and value.get("expires", 0) > time.time() + 120:
                return str(value["token"])
        now = int(time.time())
        signed = jwt.encode(
            {"iat": now - 60, "exp": now + 540, "iss": str(cfg["app_id"])},
            KEY.read_bytes(),
            algorithm="RS256",
        )
        request = urllib.request.Request(
            "https://api.github.com/app/installations/"
            + str(cfg["installation_id"])
            + "/access_tokens",
            data=json.dumps(
                {
                    "repositories": [cfg["repository"].split("/")[1]],
                    "permissions": {"contents": "write", "pull_requests": "write"},
                }
            ).encode(),
            headers={
                "Authorization": "Bearer " + signed,
                "Accept": "application/vnd.github+json",
                "Content-Type": "application/json",
                "User-Agent": "Forge-worker",
            },
        )
        try:
            opener = urllib.request.build_opener(NoRedirect())
            with opener.open(request, timeout=30) as response:
                raw = response.read(65537)
            if len(raw) > 65536:
                raise ValueError("Oversized credential response")
            value = json.loads(raw)
            expires = datetime.fromisoformat(value["expires_at"].replace("Z", "+00:00")).timestamp()
            if (
                not isinstance(value["token"], str)
                or not time.time() < expires <= time.time() + 3700
            ):
                raise ValueError("Invalid installation token response")
            if value.get("repository_selection") == "all":
                raise ValueError("Installation token was not restricted to selected repositories")
            write(path, {"configuration": cfg, "expires": expires, "token": value["token"]})
            return str(value["token"])
        except (ValueError, OSError, KeyError, TypeError) as error:
            raise CliError(
                "GitHub App token exchange failed; check installation permissions"
            ) from error


def configure(root: Path) -> None:
    """Install an exact-host credential helper without embedding secrets in repository config."""
    if configuration(root) is None:
        return
    for key, value in (
        ("credential.https://github.com.useHttpPath", "true"),
        ("credential.https://github.com.helper", ""),
        (
            "credential.https://github.com.helper",
            "!/usr/local/bin/python -I -m forge_cli.github_app credential",
        ),
    ):
        subprocess.run(
            ["git", "-C", str(root), "config", "--local", "--add", key, value],
            capture_output=True,
            timeout=10,
            check=True,
        )


def main() -> None:
    """Implement Git's narrow credential-helper protocol; never accept arbitrary destinations."""
    root = Path("/var/lib/forge/work/project")
    try:
        if sys.argv[1:3] != ["credential", "get"]:
            return
        raw = sys.stdin.buffer.read(4097)
        if len(raw) > 4096:
            raise CliError("Invalid Git credential request")
        fields = dict(line.split("=", 1) for line in raw.decode().splitlines() if "=" in line)
        cfg = configuration(root)
        if (
            cfg is None
            or fields.get("protocol") != "https"
            or fields.get("host") != "github.com"
            or not re.fullmatch(
                re.escape(cfg["repository"]) + r"(?:\.git)?", fields.get("path", ""), re.I
            )
        ):
            raise CliError("GitHub App credentials are restricted to the configured repository")
        print("username=x-access-token\npassword=" + token(root) + "\n")
    except (ValueError, OSError, KeyError, subprocess.SubprocessError):
        print("Forge GitHub App credentials unavailable", file=sys.stderr)
        raise SystemExit(1) from None


if __name__ == "__main__":
    main()
