"""Read atomic authoring files and legacy envelopes into the same canonical model."""

import copy
import fnmatch
from typing import Any

from .schema import schema_errors
from .source import ModelInputError, Repository, parse_yaml
from .types import Finding, Result


def markdown(text: str) -> tuple[dict[str, Any], str]:
    """Read strict frontmatter and preserve its body exactly, including whitespace."""
    parts = text.split("\n---\n", 1) if text.startswith("---\n") else []
    if len(parts) != 2:
        raise ModelInputError("Markdown needs YAML frontmatter bounded by ---")
    front = parse_yaml(parts[0][4:])
    if not isinstance(front, dict) or "content" in front:
        raise ModelInputError("Frontmatter must be an object; body owns content")
    return front, parts[1]


def checked(record: Any, definition: str) -> dict[str, Any]:
    """Validate authored data against its canonical schema before resolving references."""
    errors = schema_errors(record, definition)
    if errors:
        raise ModelInputError(f"{definition}: {'; '.join(errors)}")
    return dict(record)


# @forge:code
# id: read_atomic_model_files
# name: Read atomic model files
# description: Resolve atomic containers, flows, entities, decisions and requirements
#   alongside legacy envelopes, preserving the canonical model and source ownership.
# component: component:model_engine
# symbol: read_authored
# verification:
#   required: []
# @forge:end
def read_authored(repository: Repository, result: Result, config: dict[str, Any]) -> None:
    """Merge authoring files with exact per-record locations and explicit ownership failures."""
    model = result.model

    def problem(path: str, error: Exception) -> None:
        result.findings.append(Finding("input", "", str(error), "error", path))

    def paths(directory: str, suffixes: tuple[str, ...]) -> list[str]:
        found = []
        try:
            candidates = repository.paths(".forge/" + directory)
        except ModelInputError as error:
            problem(".forge/" + directory, error)
            return []
        for path in candidates:
            if any(fnmatch.fnmatch(path, p) for p in config["ignore_patterns"]):
                result.findings.append(
                    Finding(
                        "excluded", "", "Source excluded by crawler configuration", "info", path
                    )
                )
            elif path.endswith(suffixes):
                found.append(path)
        return found

    def locate(kind: str, record: dict[str, Any], path: str) -> None:
        result.locations.setdefault(f"{kind}:{record['id']}", {"file": path, "line": 1})
        if kind == "requirement":
            for criterion in record["acceptance_criteria"]:
                locate("criterion", criterion, path)

    for plural, kinds in [
        ("containers", ["container", "flow"]),
        ("entities", ["entity"]),
        ("decisions", ["decision"]),
    ]:
        path = ".forge/" + plural + ".yaml"
        try:
            if repository.exists(path):
                envelope = checked(parse_yaml(repository.read(path)), plural + "_file")
                for kind in kinds:
                    for record in envelope[{"entity": "entities"}.get(kind, kind + "s")]:
                        model[kind].append(record)
                        locate(kind, record, path)
        except (ModelInputError, RecursionError) as error:
            problem(path, error)

    for directory, kind in [("containers", "container"), ("flows", "flow"), ("entities", "entity")]:
        for path in paths(directory, (".yaml", ".yml")):
            try:
                record = checked(parse_yaml(repository.read(path)), kind + "_file")[kind]
                if kind == "flow" and record["level"] != "container":
                    raise ModelInputError("Only container-level flows belong in .forge/flows")
                model[kind].append(record)
                locate(kind, record, path)
            except (ModelInputError, RecursionError) as error:
                problem(path, error)

    requirements: dict[str, tuple[dict[str, Any], str]] = {}
    for directory, kind in [
        ("requirements", "requirement"),
        ("decisions", "decision"),
        ("knowledge", "document"),
    ]:
        for path in paths(directory, (".md",)):
            try:
                record, body = markdown(repository.read(path))
                if kind == "document":
                    record["content"] = body
                else:
                    field = "description" if kind == "decision" else "rationale"
                    if body:
                        if field in record:
                            raise ModelInputError(
                                f"{field} must have one authority: Markdown body or frontmatter"
                            )
                        record[field] = body
                record = checked(record, kind)
                if kind == "requirement":
                    ref = "requirement:" + record["id"]
                    if ref in requirements:
                        raise ModelInputError("Duplicate requirement file: " + ref)
                    requirements[ref] = (record, path)
                else:
                    model[kind].append(record)
                    locate(kind, record, path)
            except (ModelInputError, RecursionError) as error:
                problem(path, error)

    used: set[str] = set()
    for path in paths("specifications", (".md",)):
        try:
            record, body = markdown(repository.read(path))
            record["content"] = body
            record = checked(record, "specification_document")
            resolved = []
            for item in record["requirements"]:
                if isinstance(item, str):
                    if item not in requirements:
                        raise ModelInputError("Missing requirement file for " + item)
                    requirement, source = requirements[item]
                    used.add(item)
                else:
                    requirement, source = item, path
                resolved.append(copy.deepcopy(requirement))
                locate("requirement", requirement, source)
            record["requirements"] = resolved
            model["specification"].append(checked(record, "specification"))
            locate("specification", record, path)
        except (ModelInputError, RecursionError) as error:
            problem(path, error)
    for ref, (_, path) in requirements.items():
        if ref not in used:
            problem(path, ModelInputError("Requirement has no owning specification: " + ref))
