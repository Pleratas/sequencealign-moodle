"""
Minimal JSON Schema validator for the BioLab schema subset.

The BioLab manifest schema (sdk/manifest.schema.json) and every module's
configSchema only use the keywords implemented here. The same subset is
implemented in PHP by the Moodle host plugin (classes/local/schema_validator.php),
so a package that passes the CLI check is accepted by the host as well.

Every problem is returned as an Issue with a JSON Pointer path, which keeps the
output machine-readable (useful for editors and, later, for automatic repair of
generated packages).
"""

from __future__ import annotations

import re
from dataclasses import dataclass, asdict
from typing import Any, List, Optional

SUPPORTED_KEYWORDS = {
    # validation keywords
    "$ref", "type", "enum", "const",
    "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum",
    "minLength", "maxLength", "pattern",
    "items", "minItems", "maxItems",
    "properties", "required", "additionalProperties", "propertyNames",
    "minProperties", "maxProperties",
    # annotations (ignored during validation)
    "$schema", "$id", "$defs", "title", "description", "default",
}


@dataclass
class Issue:
    code: str
    path: str
    message: str
    severity: str = "error"
    file: Optional[str] = None

    def to_dict(self) -> dict:
        data = asdict(self)
        if data["file"] is None:
            del data["file"]
        return data


def json_type(value: Any) -> str:
    """Return the JSON type name of a decoded JSON value."""
    if value is None:
        return "null"
    if isinstance(value, bool):
        return "boolean"
    if isinstance(value, int):
        return "integer"
    if isinstance(value, float):
        return "integer" if value.is_integer() else "number"
    if isinstance(value, str):
        return "string"
    if isinstance(value, list):
        return "array"
    if isinstance(value, dict):
        return "object"
    return type(value).__name__


def _type_matches(value: Any, expected: str) -> bool:
    actual = json_type(value)
    if expected == "number":
        return actual in ("integer", "number")
    return actual == expected


def json_equal(a: Any, b: Any) -> bool:
    """Equality that, unlike ==, keeps true/1 and false/0 apart."""
    if isinstance(a, bool) or isinstance(b, bool):
        return isinstance(a, bool) and isinstance(b, bool) and a == b
    if isinstance(a, (int, float)) and isinstance(b, (int, float)):
        return a == b
    if isinstance(a, list) and isinstance(b, list):
        return len(a) == len(b) and all(json_equal(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(json_equal(a[k], b[k]) for k in a)
    return type(a) is type(b) and a == b


def _pointer_escape(token: str) -> str:
    return token.replace("~", "~0").replace("/", "~1")


def _resolve_ref(ref: str, root: dict) -> dict:
    if not ref.startswith("#/"):
        raise ValueError(f"Only local $ref values are supported, got {ref!r}")
    node: Any = root
    for token in ref[2:].split("/"):
        token = token.replace("~1", "/").replace("~0", "~")
        node = node[token]
    return node


def validate(instance: Any, schema: Any, root: Optional[dict] = None, path: str = "") -> List[Issue]:
    """Validate instance against schema; returns a list of issues (empty if valid)."""
    if root is None:
        root = schema
    if schema is True or schema == {}:
        return []
    if schema is False:
        return [Issue("false-schema", path or "/", "No value is allowed here.")]

    if "$ref" in schema:
        return validate(instance, _resolve_ref(schema["$ref"], root), root, path)

    issues: List[Issue] = []
    where = path or "/"

    if "type" in schema:
        expected = schema["type"]
        options = expected if isinstance(expected, list) else [expected]
        if not any(_type_matches(instance, t) for t in options):
            issues.append(Issue("type", where, f"Expected {' or '.join(options)}, got {json_type(instance)}."))
            return issues

    if "enum" in schema and not any(json_equal(instance, option) for option in schema["enum"]):
        issues.append(Issue("enum", where, f"Value must be one of {schema['enum']!r}."))

    if "const" in schema and not json_equal(instance, schema["const"]):
        issues.append(Issue("const", where, f"Value must be {schema['const']!r}."))

    if json_type(instance) in ("integer", "number"):
        if "minimum" in schema and instance < schema["minimum"]:
            issues.append(Issue("minimum", where, f"Value must be >= {schema['minimum']}."))
        if "maximum" in schema and instance > schema["maximum"]:
            issues.append(Issue("maximum", where, f"Value must be <= {schema['maximum']}."))
        if "exclusiveMinimum" in schema and instance <= schema["exclusiveMinimum"]:
            issues.append(Issue("exclusiveMinimum", where, f"Value must be > {schema['exclusiveMinimum']}."))
        if "exclusiveMaximum" in schema and instance >= schema["exclusiveMaximum"]:
            issues.append(Issue("exclusiveMaximum", where, f"Value must be < {schema['exclusiveMaximum']}."))

    if isinstance(instance, str):
        if "minLength" in schema and len(instance) < schema["minLength"]:
            issues.append(Issue("minLength", where, f"Text must have at least {schema['minLength']} characters."))
        if "maxLength" in schema and len(instance) > schema["maxLength"]:
            issues.append(Issue("maxLength", where, f"Text must have at most {schema['maxLength']} characters."))
        if "pattern" in schema:
            try:
                if re.search(schema["pattern"], instance) is None:
                    issues.append(Issue("pattern", where, f"Text must match the pattern {schema['pattern']}."))
            except re.error as error:
                issues.append(Issue("schema-pattern", where, f"Invalid pattern in schema: {error}."))

    if isinstance(instance, list):
        if "minItems" in schema and len(instance) < schema["minItems"]:
            issues.append(Issue("minItems", where, f"List must have at least {schema['minItems']} items."))
        if "maxItems" in schema and len(instance) > schema["maxItems"]:
            issues.append(Issue("maxItems", where, f"List must have at most {schema['maxItems']} items."))
        if "items" in schema:
            for index, item in enumerate(instance):
                issues.extend(validate(item, schema["items"], root, f"{path}/{index}"))

    if isinstance(instance, dict):
        if "minProperties" in schema and len(instance) < schema["minProperties"]:
            issues.append(Issue("minProperties", where, f"Object must have at least {schema['minProperties']} properties."))
        if "maxProperties" in schema and len(instance) > schema["maxProperties"]:
            issues.append(Issue("maxProperties", where, f"Object must have at most {schema['maxProperties']} properties."))
        for name in schema.get("required", []):
            if name not in instance:
                issues.append(Issue("required", where, f"Missing required property '{name}'."))
        properties = schema.get("properties", {})
        additional = schema.get("additionalProperties", True)
        for name, value in instance.items():
            child = f"{path}/{_pointer_escape(name)}"
            if "propertyNames" in schema:
                for issue in validate(name, schema["propertyNames"], root, child):
                    issue.code = "propertyNames"
                    issue.message = f"Invalid property name '{name}': {issue.message}"
                    issues.append(issue)
            if name in properties:
                issues.extend(validate(value, properties[name], root, child))
            elif additional is False:
                issues.append(Issue("additionalProperties", child, f"Unknown property '{name}'."))
            elif isinstance(additional, dict):
                issues.extend(validate(value, additional, root, child))

    return issues


def unsupported_keywords(schema: Any, path: str = "") -> List[Issue]:
    """Report keywords outside the BioLab subset (they would be silently ignored)."""
    issues: List[Issue] = []
    if not isinstance(schema, dict):
        return issues
    for key, value in schema.items():
        child = f"{path}/{_pointer_escape(key)}"
        if key not in SUPPORTED_KEYWORDS:
            issues.append(Issue("unsupported-keyword", child, f"Keyword '{key}' is not part of the BioLab schema subset."))
        if key in ("properties", "$defs") and isinstance(value, dict):
            for name, sub in value.items():
                issues.extend(unsupported_keywords(sub, f"{child}/{_pointer_escape(name)}"))
        elif key in ("items", "additionalProperties", "propertyNames") and isinstance(value, dict):
            issues.extend(unsupported_keywords(value, child))
    return issues
