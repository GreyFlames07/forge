"""Real example tests; results are not part of authored specifications."""
import sqlite3
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))
from evolution_notes import fetch_note, validate_request

# @forge:test_case
# id: deny_other_organization
# name: Deny Other Organization
# description: Seed an owned note and assert foreign access is denied.
# symbol: test_deny_other_organization
# verifies:
# - criterion: criterion:prevent_cross_organization_access
#   description: Checks a known valid note ID with other organization.
# @forge:end
def test_deny_other_organization() -> None:
    """Check organization isolation with a real in-memory database."""
    with sqlite3.connect(":memory:") as connection:
        connection.execute("CREATE TABLE notes (id INTEGER, organization TEXT, body TEXT)")
        connection.execute("INSERT INTO notes VALUES (1, 'owner', 'private')")
        with pytest.raises(PermissionError, match="Note unavailable"):
            fetch_note(connection, 1, "other")

# @forge:test_case
# id: allow_own_organization
# name: Allow Own Organization
# description: Seed an owned note and assert access succeeds.
# symbol: test_allow_own_organization
# verifies:
# - criterion: criterion:allow_owned_note
#   description: Checks a known valid note ID with owner organization.
# @forge:end
def test_allow_own_organization() -> None:
    """Check organization isolation with a real in-memory database."""
    with sqlite3.connect(":memory:") as connection:
        connection.execute("CREATE TABLE notes (id INTEGER, organization TEXT, body TEXT)")
        connection.execute("INSERT INTO notes VALUES (1, 'owner', 'private')")
        assert fetch_note(connection, 1, "owner") == "private"

def test_parallel_validation() -> None:
    """Both valid inputs pass; either invalid input is rejected."""
    validate_request(1, "owner")
    with pytest.raises(ValueError):
        validate_request(0, "owner")
    with pytest.raises(ValueError):
        validate_request(1, " ")
