"""Forge knowledge-index example with project-scoped JSON file reads."""

import json
import re
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# @forge:component
# id: knowledge_repository
# name: Knowledge repository
# description: Read knowledge documents with project isolation.
# container: container:application
# responsibilities:
# - Enforce project boundaries at reads.
# @forge:end


# @forge:code
# id: read_document
# name: Read knowledge document
# description: Read a JSON knowledge index by document ID and project; deny foreign records.
# component: component:knowledge_repository
# symbol: read_document
# @forge:end
def read_document(directory: Path, document_id: int, project: str) -> str:
    """Read a derived Forge knowledge record, denying foreign project metadata."""
    if not re.fullmatch(r"[A-Za-z0-9_-]+", project) or document_id < 1:
        raise PermissionError("Document unavailable")
    path = directory / f"{document_id}.json"
    if path.is_symlink() or not path.is_file() or path.stat().st_size > 2_000_000:
        raise PermissionError("Document unavailable")
    record = json.loads(path.read_text())
    if record.get("project") != project or record.get("id") != document_id:
        raise PermissionError("Document unavailable")
    return str(record["body"])


# @forge:data_structure
# id: knowledge_record
# name: Knowledge record
# description: Derived Forge knowledge representation.
# component: component:knowledge_repository
# entity: entity:note
# kind: record
# definition:
#   fields:
#   - name: id
#     type: integer
#     required: true
#   - name: project
#     type: string
#     required: true
#   - name: body
#     type: string
#     required: true
# @forge:end

# @forge:data_structure
# id: knowledge_batch
# name: Knowledge batch
# description: Nested and indexed note payload.
# component: component:knowledge_repository
# kind: response
# definition:
#   fields:
#   - name: notes
#     type:
#       array:
#         ref: data_structure:knowledge_record
#     required: true
#   - name: by_id
#     type:
#       map:
#         key: string
#         value:
#           ref: data_structure:knowledge_record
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
# id: knowledge_files
# name: Knowledge JSON files
# description: Derived Forge knowledge index; authored knowledge remains in .forge/knowledge/.
# entity: entity:note
# structure: data_structure:knowledge_record
# owner: component:knowledge_repository
# store: container:database
# kind: filesystem
# location:
#   path: .forge/local/knowledge-index/{id}.json
# access_patterns:
# - Read by document ID and project.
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
#   performs: component:knowledge_repository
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
#   performs: component:knowledge_repository
#   inputs: []
#   outputs: []
#   code: []
#   next:
#   - step: ready
# - id: check_org
#   name: Check Org
#   description: check org
#   performs: component:knowledge_repository
#   inputs: []
#   outputs: []
#   code: []
#   next:
#   - step: ready
# - id: ready
#   name: Ready
#   description: ready
#   performs: component:knowledge_repository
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
# component: component:knowledge_repository
# symbol: validate_request
# @forge:end
def validate_request(note_id: int, project: str) -> None:
    """Wait for both independent checks before accepting identifiers."""
    with ThreadPoolExecutor(max_workers=2) as pool:
        checks = [
            pool.submit(lambda: note_id > 0),
            pool.submit(lambda: bool(project.strip())),
        ]
        results = [check.result() for check in checks]
    if not all(results):
        raise ValueError("Invalid identifiers")
