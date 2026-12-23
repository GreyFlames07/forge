"""Extract authored documents and comment annotations without executing source."""

import ast
import copy
import fnmatch
import hashlib
import io
import json
import tokenize
from pathlib import PurePosixPath
from typing import Any

from .authored import read_authored
from .project_settings import project_record
from .schema import COLLECTIONS, VERSION, schema_errors
from .source import ModelInputError, Repository, parse_yaml
from .types import Finding, Result

ANNOTATIONS = {
    "component",
    "code",
    "test_case",
    "flow",
    "data_structure",
    "storage",
    "entity_shape",
}
DEFAULT_CONFIG: dict[str, Any] = {
    "schema_version": VERSION,
    "test_roots": ["tests"],
    "ignore_patterns": ["**/__pycache__/**", "**/node_modules/**", "**/.venv/**"],
    "comment_profiles": {".py": ["#"], ".sh": ["#"], ".ts": ["//"], ".js": ["//"]},
}


def comments(text: str, path: str, prefixes: list[str]) -> dict[int, str]:
    """Extract Python comment tokens or configured whole-line comments."""
    if path.endswith(".py"):
        try:
            return {
                t.start[0]: t.string[1:].lstrip()
                for t in tokenize.generate_tokens(io.StringIO(text).readline)
                if t.type == tokenize.COMMENT
            }
        except (tokenize.TokenError, IndentationError) as exc:
            raise ModelInputError(f"Invalid Python token stream: {exc}") from exc
    result = {}
    for number, line in enumerate(text.splitlines(), 1):
        for prefix in prefixes:
            if line.lstrip().startswith(prefix):
                result[number] = line.lstrip()[len(prefix) :].lstrip()
                break
    # Keep YAML indentation, discarding only one conventional space after prefix.
    return result


def annotations(text: str, path: str, prefixes: list[str]) -> list[tuple[str, Any, int]]:
    """Parse explicit @forge:<kind> ... @forge:end blocks from comments."""
    tokens = comments(text, path, prefixes)
    lines = text.splitlines()
    output: list[tuple[str, Any, int]] = []
    active: str | None = None
    payload: list[str] = []
    start = 0
    for number, line in enumerate(lines, 1):
        comment = tokens.get(number)
        if comment is not None and comment.startswith("@forge:"):
            marker = comment.removeprefix("@forge:").strip()
            if marker == "end":
                if active is None:
                    raise ModelInputError(f"Unexpected annotation end at {path}:{number}")
                output.append((active, parse_yaml("\n".join(payload)), start))
                active = None
                payload = []
            elif active is not None or marker not in ANNOTATIONS:
                raise ModelInputError(f"Unknown or nested annotation at {path}:{number}")
            else:
                active, start = marker, number
        elif active is not None:
            if comment is None:
                raise ModelInputError(f"Annotation must end before code at {path}:{number}")
            raw = line.lstrip()
            prefix = next(p for p in prefixes if raw.startswith(p))
            payload.append(raw[len(prefix) :].removeprefix(" "))
    if active is not None:
        raise ModelInputError(f"Unterminated annotation at {path}:{start}")
    return output


def symbol_names(text: str) -> set[str]:
    """Return qualified Python symbols without importing the module."""
    names: set[str] = set()

    def visit(node: ast.AST, parent: str = "") -> None:
        for child in ast.iter_child_nodes(node):
            if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)):
                name = f"{parent}.{child.name}" if parent else child.name
                names.add(name)
                visit(child, name)
            else:
                visit(child, parent)

    visit(ast.parse(text))
    return names


# @forge:code
# id: extract_model
# name: Extract Model
# description: Read central YAML, Markdown and source comment records, resolving equivalent
#   relative source roots consistently for discovery and architectural ownership.
# component: component:model_engine
# symbol: extract
# verification:
#   required: []
# @forge:end


def extract(
    repository: Repository,
    annotation_cache: dict[str, Any] | None = None,
    verification_strict: bool = False,
) -> Result:
    """Merge central YAML, specification/knowledge Markdown and source annotations."""
    model: dict[str, Any] = {"schema_version": VERSION, **{k: [] for k in COLLECTIONS}}
    result = Result(model)
    if repository.revision is not None:
        repository.prefetch(
            [
                path
                for path in repository.paths(".forge")
                if path
                in {
                    ".forge/settings.json",
                    ".forge/project.yaml",
                    ".forge/system.yaml",
                    ".forge/crawler.yaml",
                    ".forge/containers.yaml",
                    ".forge/entities.yaml",
                    ".forge/decisions.yaml",
                }
                or (
                    path.startswith(
                        (
                            ".forge/containers/",
                            ".forge/flows/",
                            ".forge/entities/",
                            ".forge/requirements/",
                            ".forge/decisions/",
                            ".forge/specifications/",
                            ".forge/knowledge/",
                        )
                    )
                    and PurePosixPath(path).suffix in {".yaml", ".yml", ".md"}
                )
            ]
        )

    def problem(code: str, message: str, path: str, severity: str = "error") -> None:
        result.findings.append(Finding(code, "", message, severity, path))

    def load(path: str, definition: str) -> dict[str, Any]:
        value = parse_yaml(repository.read(path))
        errors = schema_errors(value, definition)
        if errors:
            raise ModelInputError(f"{definition}: {'; '.join(errors)}")
        return value

    try:
        model["project"] = project_record(repository)
        model["system"] = load(".forge/system.yaml", "system_file")["system"]
        config = (
            load(".forge/crawler.yaml", "crawler")
            if repository.exists(".forge/crawler.yaml")
            else DEFAULT_CONFIG
        )
    except (ModelInputError, RecursionError) as exc:
        problem("input", str(exc), ".forge")
        return result

    def locate(kind: str, record: dict[str, Any], path: str, line: int = 1) -> None:
        result.locations.setdefault(f"{kind}:{record['id']}", {"file": path, "line": line})

    locate("system", model["system"], ".forge/system.yaml")
    for kind, records in (
        ("actor", model["system"]["actors"]),
        ("external_system", model["system"]["external_systems"]),
    ):
        for record in records:
            locate(kind, record, ".forge/system.yaml")
    read_authored(repository, result, config)

    roots: dict[str, list[str]] = {}
    for container in model["container"]:
        for root in container["source_roots"]:
            owners = roots.setdefault(str(PurePosixPath(root)), [])
            owner = f"container:{container['id']}"
            if owner not in owners:
                owners.append(owner)
    for a in roots:
        for b in roots:
            if a != b and (a == "." or b.startswith(a + "/")):
                problem("ambiguous_roots", f"Overlapping source roots: {a}, {b}", a)
        if len(roots[a]) > 1:
            problem("ambiguous_roots", f"Several containers own {a}", a)
    paths_set: set[str] = set()
    for root in sorted(set(roots) | set(config["test_roots"])):
        try:
            paths = repository.paths(root, config["ignore_patterns"])
            if not paths:
                problem("coverage", f"No source files under {root}", root, "warning")
            paths_set.update(paths)
        except ModelInputError as exc:
            problem("input", str(exc), root)
    repository.prefetch(
        [
            path
            for path in sorted(paths_set)
            if PurePosixPath(path).suffix in config["comment_profiles"]
            and not any(fnmatch.fnmatch(path, pattern) for pattern in config["ignore_patterns"])
        ]
    )
    for path in sorted(paths_set):
        if any(fnmatch.fnmatch(path, pattern) for pattern in config["ignore_patterns"]):
            message = (
                "Directory excluded by crawler configuration; subtree not scanned"
                if path.endswith("/")
                else "Source excluded by crawler configuration"
            )
            problem("excluded", message, path, "info")
            continue
        suffix = PurePosixPath(path).suffix
        if suffix not in config["comment_profiles"]:
            problem("coverage", "Unsupported comment profile", path, "info")
            continue
        try:
            text = repository.read(path)
            prefixes = config["comment_profiles"][suffix]
            digest = hashlib.sha256((text + json.dumps(prefixes)).encode()).hexdigest()
            cached = (annotation_cache or {}).get(path, {})
            if cached.get("digest") == digest:
                blocks = copy.deepcopy(cached["blocks"])
            else:
                blocks = annotations(text, path, prefixes)
                if annotation_cache is not None:
                    annotation_cache[path] = {"digest": digest, "blocks": copy.deepcopy(blocks)}
            owners = [
                owner
                for root, values in roots.items()
                if root == "." or path.startswith(root + "/")
                for owner in values
            ]
            if not blocks:
                if owners and (verification_strict or model["system"].get("verification_policy")):
                    problem(
                        "verification_unmodeled_source",
                        "Owned source has no model annotations: " + ", ".join(owners),
                        path,
                    )
                else:
                    problem("coverage", "Source has no model annotations", path, "info")
            for kind, record, line in blocks:
                if not isinstance(record, dict):
                    raise ModelInputError("Annotation payload must be an object")
                if kind == "entity_shape":
                    errors = schema_errors(record, kind)
                    if errors:
                        raise ModelInputError(f"entity_shape: {'; '.join(errors)}")
                    entity = next(
                        (
                            entry
                            for entry in model["entity"]
                            if f"entity:{entry['id']}" == record["entity"]
                        ),
                        None,
                    )
                    if entity is None:
                        raise ModelInputError(f"Unknown shape owner: {record['entity']}")
                    if "shape" in entity or "canonical_structure" in entity:
                        raise ModelInputError(f"Conflicting canonical shape: {record['entity']}")
                    entity["shape"] = record["definition"]
                    continue
                if kind == "component":
                    if "container" not in record and len(owners) == 1:
                        record["container"] = owners[0]
                    if record.get("container") not in owners:
                        raise ModelInputError("Component does not belong to its source-root owner")
                if kind in {"code", "test_case"}:
                    if "file" in record and record["file"] != path:
                        raise ModelInputError("Code annotation file must be its actual source file")
                    record["file"] = path
                    if record.get("symbol") and suffix == ".py":
                        parsed = (annotation_cache or {}).get(path, {})
                        if "symbols" not in parsed:
                            parsed["symbols"] = sorted(symbol_names(text))
                        if record["symbol"] not in parsed["symbols"]:
                            raise ModelInputError(f"Missing Python symbol {record['symbol']}")
                    elif record.get("symbol"):
                        problem(
                            "symbol_unverified",
                            "Symbol location is not language-validated",
                            path,
                            "info",
                        )
                if kind == "flow" and record.get("level") != "component":
                    raise ModelInputError("Container flows belong in .forge/flows/<id>.yaml")
                errors = schema_errors(record, kind)
                if errors:
                    raise ModelInputError(f"{kind}: {'; '.join(errors)}")
                model[kind].append(record)
                locate(kind, record, path, line)
        except (ModelInputError, SyntaxError, RecursionError) as exc:
            problem("input", str(exc), path)
    if annotation_cache is not None:
        for removed in set(annotation_cache) - paths_set:
            del annotation_cache[removed]
    components = {f"component:{c['id']}": c for c in model["component"]}
    for kind in ("code", "data_structure", "storage", "flow"):
        for record in model[kind]:
            if kind == "flow" and record["level"] != "component":
                continue
            ref = f"{kind}:{record['id']}"
            path = result.locations.get(ref, {}).get("file", "")
            owner = (
                record.get("scope")
                if kind == "flow"
                else components.get(record.get("component", record.get("owner", "")), {}).get(
                    "container"
                )
            )
            matching = [
                container
                for root, values in roots.items()
                if root == "." or path.startswith(root + "/")
                for container in values
            ]
            if owner and owner not in matching:
                result.findings.append(
                    Finding(
                        "source_ownership",
                        ref,
                        "Source location does not belong to the declared container",
                        "error",
                        path,
                    )
                )
    anchors: dict[str, list[dict[str, Any]]] = {}
    for record in model["code"] + model["test_case"]:
        anchors.setdefault(record["file"], []).append(record)
    for path, records in anchors.items():
        if len(records) > 1 and any(
            "symbol" not in record and record.get("locator") != "file" for record in records
        ):
            problem("source_anchor", "Multiple code records need distinct symbol locators", path)
    for flow in model["flow"]:
        location = result.locations.get(f"flow:{flow['id']}", {})
        for step in flow["steps"]:
            result.locations[f"flow:{flow['id']}/step:{step['id']}"] = location
    for kind in COLLECTIONS:
        model[kind].sort(key=lambda record: record["id"])
    return result
