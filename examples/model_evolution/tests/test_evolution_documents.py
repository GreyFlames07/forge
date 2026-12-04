"""Real example tests; results are not part of authored specifications."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from evolution_documents import read_document, validate_request


# @forge:test_case
# id: deny_other_project
# name: Deny Other Project
# description: Seed an owned note and assert foreign access is denied.
# symbol: test_deny_other_project
# verifies:
# - criterion: criterion:prevent_cross_project_access
#   description: Checks a known valid note ID with other project.
# @forge:end
def test_deny_other_project(tmp_path: Path) -> None:
    """Check project isolation with a real JSON knowledge file."""
    (tmp_path / "1.json").write_text(
        json.dumps({"id": 1, "project": "owner", "body": "private"})
    )
    with pytest.raises(PermissionError, match="Document unavailable"):
        read_document(tmp_path, 1, "other")


# @forge:test_case
# id: allow_own_project
# name: Allow Own Project
# description: Seed an owned note and assert access succeeds.
# symbol: test_allow_own_project
# verifies:
# - criterion: criterion:allow_owned_document
#   description: Checks a known valid note ID with owner project.
# @forge:end
def test_allow_own_project(tmp_path: Path) -> None:
    """Check project isolation with a real JSON knowledge file."""
    (tmp_path / "1.json").write_text(
        json.dumps({"id": 1, "project": "owner", "body": "private"})
    )
    assert read_document(tmp_path, 1, "owner") == "private"


def test_parallel_validation() -> None:
    """Both valid inputs pass; either invalid input is rejected."""
    validate_request(1, "owner")
    with pytest.raises(ValueError):
        validate_request(0, "owner")
    with pytest.raises(ValueError):
        validate_request(1, " ")
