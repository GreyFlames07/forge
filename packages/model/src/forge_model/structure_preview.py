"""Bounded, read-only JSON Schema previews; never replace authored definitions."""

import json
from typing import Any
from urllib.parse import unquote


# @forge:code
# id: preview_contract_structure
# name: Preview Contract Structure
# component: component:model_engine
# description: Derive display fields from JSON Schema with bounded local references
#   and explicit unsupported-feature notices.
# symbol: preview_json_schema
# verification:
#   required: []
# @forge:end
def preview_json_schema(text: str, anchor: str = "") -> dict[str, Any]:
    """Project JSON Schema properties for display, without claiming validation."""
    notices: set[str] = set()
    budget = 1000
    try:
        root = json.loads(text)
    except (ValueError, RecursionError):
        return {"fields": [], "notices": ["Contract is not valid JSON."]}

    def pointer(ref: str) -> Any:
        value = root
        path = unquote(ref.removeprefix("#"))
        if path and not path.startswith("/"):
            raise ValueError("Only JSON Pointer anchors are supported.")
        for part in path.split("/")[1:]:
            key = part.replace("~1", "/").replace("~0", "~")
            value = value[int(key)] if isinstance(value, list) else value[key]
        return value

    def resolve(schema: Any, seen: frozenset[str]) -> tuple[Any, frozenset[str]]:
        if not isinstance(schema, dict) or "$ref" not in schema:
            return schema, seen
        ref = schema["$ref"]
        if not isinstance(ref, str) or not ref.startswith("#"):
            notices.add("External references are not expanded.")
            return {}, seen
        if ref in seen:
            notices.add("Recursive references are not expanded beyond their first occurrence.")
            return {}, seen
        try:
            target, visited = resolve(pointer(ref), seen | {ref})
            return {**target, **{k: v for k, v in schema.items() if k != "$ref"}}, visited
        except (KeyError, IndexError, ValueError, TypeError, RecursionError):
            notices.add(f"Unresolved local reference: {ref}")
            return {}, seen

    def fields(schema: dict[str, Any], depth: int, seen: frozenset[str]) -> list[dict[str, Any]]:
        nonlocal budget
        output: list[dict[str, Any]] = []
        properties = schema.get("properties", {})
        if not isinstance(properties, dict):
            return output
        required = schema.get("required", [])
        for name, original in properties.items():
            budget -= 1
            if budget < 0:
                notices.add("Preview truncated at 1,000 fields.")
                break
            prop, refs = resolve(original, seen)
            prop = prop if isinstance(prop, dict) else {}
            entry = {
                "name": name,
                "required": name in required,
                "type": kind(prop, depth + 1, refs),
            }
            if isinstance(prop.get("description"), str):
                entry["description"] = prop["description"]
            constraints = [
                f"{key}: {json.dumps(prop[key], ensure_ascii=False)}"
                for key in (
                    "const",
                    "format",
                    "minimum",
                    "maximum",
                    "minLength",
                    "maxLength",
                    "pattern",
                    "minItems",
                    "maxItems",
                    "uniqueItems",
                    "additionalProperties",
                )
                if key in prop
            ]
            if constraints:
                entry["constraints"] = constraints
            output.append(entry)
        return output

    def kind(schema: Any, depth: int, seen: frozenset[str]) -> Any:
        if depth > 12:
            notices.add("Nested preview truncated at depth 12.")
            return "Nested schema"
        schema, seen = resolve(schema, seen)
        if not isinstance(schema, dict):
            return (
                "Any value" if schema is True else "No values" if schema is False else "Unresolved"
            )
        for keyword in ("allOf", "anyOf", "oneOf", "if", "then", "else", "not"):
            if keyword in schema:
                notices.add(f"{keyword} constraints remain in the source contract.")
        if isinstance(schema.get("enum"), list):
            return {"enum": schema["enum"]}
        if "const" in schema:
            return {"enum": [schema["const"]]}
        value = schema.get("type")
        if isinstance(value, list):
            # Preserve nullable primitive types explicitly; no implied optionality.
            if all(isinstance(part, str) for part in value):
                return " | ".join(value)
        if value == "array":
            return {"array": kind(schema.get("items", True), depth + 1, seen)}
        if value == "object" or "properties" in schema:
            return {"object": fields(schema, depth, seen)}
        return value if isinstance(value, str) else "Unspecified"

    try:
        schema, seen = resolve(pointer(anchor), frozenset())
        if not isinstance(schema, dict) or not any(
            key in schema
            for key in ("type", "properties", "$schema", "$defs", "allOf", "oneOf", "anyOf")
        ):
            return {
                "fields": [],
                "notices": ["Document does not contain a supported JSON Schema definition."],
            }
        projected = kind(schema, 0, seen)
        result = projected.get("object", []) if isinstance(projected, dict) else []
        if not result:
            notices.add("No object properties available at this schema anchor.")
        return {"fields": result, "notices": sorted(notices)}
    except (KeyError, IndexError, TypeError, ValueError, RecursionError):
        return {"fields": [], "notices": ["Schema anchor or structure could not be resolved."]}
