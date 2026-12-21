"""Read the real public release origin; no replaced HTTP client or fixture responses."""

import re
import urllib.parse
import urllib.request


def test_public_release_manifest_and_redirected_archive() -> None:
    origin = "https://github.com/GreyFlames07/forge/releases/latest/download/"
    with urllib.request.urlopen(origin + "darwin-arm64.txt", timeout=30) as response:
        assert response.status == 200
        assert urllib.parse.urlsplit(response.url).scheme == "https"
        text = response.read(4097)
    assert len(text) <= 4096
    version, archive, digest = text.decode().splitlines()
    assert re.fullmatch(r"\d+\.\d+\.\d+", version)
    assert archive == f"forge-{version}-darwin-arm64.tar.gz"
    assert re.fullmatch(r"[a-f0-9]{64}", digest)
    with urllib.request.urlopen(
        urllib.request.Request(origin + archive, method="HEAD"), timeout=30
    ) as response:
        parsed = urllib.parse.urlsplit(response.url)
        assert response.status == 200 and parsed.scheme == "https"
        assert parsed.hostname and parsed.hostname.endswith("githubusercontent.com")
        assert parsed.query


# @forge:test_case
# id: public_release_origin_contract
# name: Actual public release origin
# description: Fetch the actual GitHub native manifest and HEAD the corresponding
#   archive through its real signed HTTPS redirect, checking version/archive coordinates
#   and integrity metadata without installing the published runtime.
# symbol: test_public_release_manifest_and_redirected_archive
# verifies:
# - criterion: criterion:github_pages_installation
#   description: The real public origin serves the manifest and the matching archive
#     through HTTPS asset redirects.
# environment:
#   mode: live
#   profile: public_release
# execution:
#   target: release_system
# covers:
# - subject: criterion:github_pages_installation
#   types:
#   - distribution.public_origin
#   description: Verify the actual public provider separately from source-build installation
#     on the representative local artifact origin.
# @forge:end
