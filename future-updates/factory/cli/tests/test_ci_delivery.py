"""Protect the inexpensive PR path and the separate release compatibility gate."""

import json
from pathlib import Path

import yaml

from forge_cli.views import context

ROOT = Path(__file__).resolve().parents[3]
WORKFLOWS = ROOT / ".github" / "workflows"


def load_workflow(name: str) -> dict:
    """Load a workflow with PyYAML's YAML 1.1 interpretation of `on`."""
    return yaml.safe_load((WORKFLOWS / name).read_text())


def test_pr_validation_avoids_feature_push_duplication_and_cancels_stale_runs() -> None:
    """A feature push runs the PR event once; main keeps independent push checks."""
    for name in ("ci.yml", "cli.yml", "dashboard.yml", "marketing.yml", "model.yml"):
        workflow = load_workflow(name)
        events = workflow[True]  # PyYAML interprets the YAML 1.1 key `on` as True.
        assert "pull_request" in events
        assert events["push"]["branches"] == ["main"]
        assert "github.event.pull_request.number" in workflow["concurrency"]["group"]
        assert (
            workflow["concurrency"]["cancel-in-progress"]
            == "${{ github.event_name == 'pull_request' }}"
        )


def test_macos_compatibility_is_explicit_and_blocks_release_until_passed() -> None:
    """PR CLI checks stay on Linux; both supported macOS versions gate release."""
    cli = load_workflow("cli.yml")
    assert cli[True]["workflow_dispatch"] is None
    assert cli["jobs"]["cli"]["strategy"]["matrix"]["os"] == ["ubuntu-latest"]
    mac = cli["jobs"]["macos-compatibility"]
    assert mac["if"] == "github.event_name == 'workflow_dispatch'"
    assert mac["strategy"]["matrix"]["python-version"] == ["3.11", "3.14"]
    release = load_workflow("release.yml")["jobs"]
    assert release["verify-macos"]["runs-on"] == "macos-latest"
    assert release["verify-macos"]["strategy"]["matrix"]["python-version"] == ["3.11", "3.14"]
    assert release["verify-and-package"]["needs"] == "verify-macos"
    assert any(step.get("run") == "make cli-check" for step in release["verify-macos"]["steps"])


def test_ticket_scope_includes_ci_delivery_knowledge() -> None:
    """The actual model context links ticket work to current delivery guidance."""
    rendered, invalid = context(ROOT, ["code:manage_project_tickets"], None, "build", "json")
    assert not invalid
    result = json.loads(rendered)
    document = result["records"]["document:ci_delivery"]
    assert ".github/workflows/" in document["content"]
    assert result["locations"]["document:ci_delivery"]["file"] == ".forge/knowledge/ci_delivery.md"
