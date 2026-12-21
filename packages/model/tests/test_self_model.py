"""Regression coverage for the repository's hydrated current-runtime model."""

from pathlib import Path

from forge_model import crawl


# @forge:test_case
# id: self_model_runtime_coverage
# name: Self-model runtime coverage
# description: Crawl the actual repository, reject model errors and compare every
#   supported file under declared runtime roots with extracted source locations, detecting
#   missing annotations.
# component: component:model_engine
# symbol: test_self_model_covers_current_runtime_sources
# verifies: []
# @forge:end
def test_self_model_covers_current_runtime_sources() -> None:
    """Every supported current-runtime source must have an extracted record."""
    root = Path(__file__).resolve().parents[3]
    result = crawl(root)
    assert not [finding for finding in result.findings if finding.severity == "error"]
    excluded = {f.source for f in result.findings if f.code == "excluded"}
    modeled = {location["file"] for location in result.locations.values()}
    supported = {".py", ".ts", ".tsx", ".mjs", ".sql"}
    missing = []
    for container in result.model["container"]:
        for source_root in container["source_roots"]:
            for source in (root / source_root).rglob("*"):
                if source.is_file() and source.suffix in supported:
                    relative = source.relative_to(root).as_posix()
                    if relative not in modeled and relative not in excluded:
                        missing.append(relative)
    assert not missing, f"Current runtime sources lack model records: {sorted(missing)}"
