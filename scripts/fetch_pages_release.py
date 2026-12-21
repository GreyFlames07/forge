"""Prepare static website metadata from a complete published native GitHub release."""

import argparse
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

PLATFORMS = ("darwin-arm64", "darwin-x86_64", "linux-arm64", "linux-x86_64")


class HTTPSRedirect(urllib.request.HTTPRedirectHandler):
    """Require secure asset redirects and never forward API credentials across hosts."""

    def redirect_request(
        self, req: Any, fp: Any, code: int, msg: str, headers: Any, newurl: str
    ) -> Any:
        target = urllib.parse.urlsplit(newurl)
        if target.scheme != "https" or target.username or target.password:
            raise ValueError("Refusing unsafe GitHub download redirect")
        redirected = super().redirect_request(req, fp, code, msg, headers, newurl)
        if redirected and target.hostname != urllib.parse.urlsplit(req.full_url).hostname:
            redirected.remove_header("Authorization")
        return redirected


def read_url(url: str, limit: int, token: str | None = None) -> bytes:
    """Fetch bounded public metadata, using credentials only for the fixed API endpoint."""
    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "forge-pages-build",
    }
    if token:
        headers["Authorization"] = "Bearer " + token
    request = urllib.request.Request(url, headers=headers)
    with urllib.request.build_opener(HTTPSRedirect()).open(request, timeout=60) as response:
        content = response.read(limit + 1)
    if len(content) > limit:
        raise ValueError("Release metadata exceeds its size limit")
    return content


# @forge:code
# id: prepare_pages_release_metadata
# name: Prepare Pages Release Metadata
# description: Read a published stable GitHub release, verify all four native manifest/archive
#   coordinates and stage bounded manifest files for an account-free static website
#   build.
# component: component:repository_release_tools
# symbol: prepare
# verification:
#   required: []
# @forge:end
def prepare(repository: str, output: Path, token: str | None = None) -> dict[str, Any]:
    """Stage a complete release or an explicit unpublished state, without partial updates."""
    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9_.-]+", repository):
        raise ValueError("Invalid GitHub repository")
    output.mkdir(parents=True, exist_ok=False)
    try:
        metadata = json.loads(
            read_url(
                f"https://api.github.com/repos/{repository}/releases/latest",
                2_000_000,
                token,
            )
        )
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return {"available": False, "reason": "No accessible published release"}
        raise
    if not isinstance(metadata, dict) or metadata.get("draft") or metadata.get("prerelease"):
        raise ValueError("Expected a published stable release")
    assets = {item["name"]: item for item in metadata.get("assets", [])}
    present = [platform for platform in PLATFORMS if platform + ".txt" in assets]
    if not present:
        return {"available": False, "reason": "No native installer release"}
    if len(present) != len(PLATFORMS):
        raise ValueError("Native release is missing platform manifests")
    tag = metadata.get("tag_name", "")
    if not isinstance(tag, str) or not re.fullmatch(r"v?\d+\.\d+\.\d+", tag):
        raise ValueError("Expected a stable numeric release tag")
    version = tag.removeprefix("v")
    staged = {}
    for platform in PLATFORMS:
        name = platform + ".txt"
        url = f"https://github.com/{repository}/releases/download/{tag}/{name}"
        if assets[name].get("browser_download_url") != url:
            raise ValueError("Manifest does not belong to the selected repository release")
        text = read_url(url, 4096).decode("utf8")
        lines = text.splitlines()
        expected = f"forge-{version}-{platform}.tar.gz"
        if (
            len(lines) != 3
            or lines[0] != version
            or lines[1] != expected
            or not re.fullmatch(r"[a-f0-9]{64}", lines[2])
            or expected not in assets
        ):
            raise ValueError("Native manifest/archive coordinates do not match the release")
        staged[name] = "\n".join(lines) + "\n"
    for name, text in staged.items():
        (output / name).write_text(text)
    return {"available": True, "version": version, "platforms": list(PLATFORMS)}


def main() -> None:
    """Stage Pages inputs without publishing a release or changing repository settings."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repository", required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(prepare(args.repository, args.output, os.environ.get("GH_TOKEN"))))


if __name__ == "__main__":
    main()
