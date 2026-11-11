"""Generic, runnable organization-scoped notes example."""

import sqlite3
from concurrent.futures import ThreadPoolExecutor

# @forge:component
# id: note_repository
# name: Note Repository
# description: Read notes with organization isolation.
# container: container:application
# responsibilities:
# - Enforce organization boundaries at reads.
# @forge:end

# @forge:code
# id: fetch_note
# name: Fetch Note
# description: Query by note ID and organization; deny missing or foreign notes.
# component: component:note_repository
# symbol: fetch_note
# @forge:end
def fetch_note(connection: sqlite3.Connection, note_id: int, organization: str) -> str:
    """Return an owned note, otherwise deny without disclosing content."""
    row = connection.execute(
        "SELECT body FROM notes WHERE id = ? AND organization = ?", (note_id, organization)
    ).fetchone()
    if row is None:
        raise PermissionError("Note unavailable")
    return str(row[0])

# @forge:data_structure
# id: note_record
# name: Note Record
# description: Stored note representation.
# component: component:note_repository
# entity: entity:note
# kind: record
# definition:
#   fields:
#   - name: id
#     type: integer
#     required: true
#   - name: organization
#     type: string
#     required: true
#   - name: body
#     type: string
#     required: true
# @forge:end

# @forge:data_structure
# id: note_batch
# name: Note Batch
# description: Nested and indexed note payload.
# component: component:note_repository
# kind: response
# definition:
#   fields:
#   - name: notes
#     type:
#       array:
#         ref: data_structure:note_record
#     required: true
#   - name: by_id
#     type:
#       map:
#         key: string
#         value:
#           ref: data_structure:note_record
#     required: false
#   - name: metadata
#     type:
#       object:
#       - name: state
#         type:
#           enum:
#           - active
#           - archived
#         required: true
#     required: true
# @forge:end

# @forge:storage
# id: note_table
# name: Note Table
# description: SQLite table storing organization notes.
# entity: entity:note
# structure: data_structure:note_record
# owner: component:note_repository
# store: container:database
# kind: relational
# location:
#   table: notes
# access_patterns:
# - Read by note ID and organization.
# @forge:end

# @forge:flow
# id: validate_request
# name: Validate Request
# description: Complete both independent request checks before use.
# level: component
# scope: container:application
# trigger:
#   description: Validate request identifiers.
# inputs: []
# outcomes:
# - Reject invalid identifiers or proceed.
# expands:
#   flow: flow:read_note
#   step: read
# steps:
# - id: prepare
#   name: Prepare
#   description: prepare
#   performs: component:note_repository
#   inputs: []
#   outputs: []
#   code:
#   - code:validate_request
#   next: []
#   parallel:
#     branches:
#     - check_id
#     - check_org
#     join: ready
# - id: check_id
#   name: Check Id
#   description: check id
#   performs: component:note_repository
#   inputs: []
#   outputs: []
#   code: []
#   next:
#   - step: ready
# - id: check_org
#   name: Check Org
#   description: check org
#   performs: component:note_repository
#   inputs: []
#   outputs: []
#   code: []
#   next:
#   - step: ready
# - id: ready
#   name: Ready
#   description: ready
#   performs: component:note_repository
#   inputs: []
#   outputs: []
#   code: []
#   next: []
# @forge:end

# @forge:code
# id: validate_request
# name: Validate Request
# description: Run independent ID checks concurrently, wait for both, and reject invalid
#   input.
# component: component:note_repository
# symbol: validate_request
# @forge:end
def validate_request(note_id: int, organization: str) -> None:
    """Wait for both independent checks before accepting identifiers."""
    with ThreadPoolExecutor(max_workers=2) as pool:
        checks = [pool.submit(lambda: note_id > 0), pool.submit(lambda: bool(organization.strip()))]
        results = [check.result() for check in checks]
    if not all(results):
        raise ValueError("Invalid identifiers")
