"""Ticket directories are scaffolded without overwriting customer records."""

from pathlib import Path

from forge_cli.project import initialize


# @forge:test_case
# id: initialize_ticket_files
# name: Initialize Ticket Files
# description: Preview and initialize a fresh project, then repeat initialization
#   with an existing ticket and preserve its exact contents.
# verifies:
# - criterion: criterion:portable_work_records
#   description: Make tickets discoverable at init and preserve existing records
#     on reinitialization.
# @forge:end
def test_init_scaffolds_ticket_directory_without_replacing_records(tmp_path: Path) -> None:
    preview = initialize(tmp_path, [], None, True)
    assert ".forge/tickets/" in preview["created"]
    assert not (tmp_path / ".forge").exists()
    initialize(tmp_path, [], None, False)
    directory = tmp_path / ".forge/tickets"
    assert directory.is_dir()
    ticket = directory / "WORK-1.json"
    ticket.write_text('{"customer": "owned"}\n')
    initialize(tmp_path, [], None, False)
    assert ticket.read_text() == '{"customer": "owned"}\n'
    assert "tickets/" not in (tmp_path / ".forge/.gitignore").read_text()
