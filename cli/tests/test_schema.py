import json

import jsonschema
import pytest

from biolab import paths
from biolab.schema import json_equal, unsupported_keywords, validate

SCHEMA = json.loads(paths.sdk_file("manifest.schema.json").read_text(encoding="utf-8"))


def codes(issues):
    return sorted(i.code for i in issues)


def test_manifest_schema_is_valid_json_schema():
    jsonschema.Draft202012Validator.check_schema(SCHEMA)


def test_manifest_schema_uses_only_supported_keywords():
    assert unsupported_keywords(SCHEMA) == []


@pytest.mark.parametrize("value,schema,expected", [
    (5, {"type": "integer", "minimum": 1, "maximum": 10}, []),
    (0, {"type": "integer", "minimum": 1}, ["minimum"]),
    (1.5, {"type": "integer"}, ["type"]),
    (2.0, {"type": "integer"}, []),
    (True, {"type": "integer"}, ["type"]),
    (True, {"enum": [1]}, ["enum"]),
    ("ACGT", {"type": "string", "pattern": "^[ACGT]+$"}, []),
    ("ACGX", {"type": "string", "pattern": "^[ACGT]+$"}, ["pattern"]),
    ("", {"type": "string", "minLength": 1}, ["minLength"]),
    ([1, 2, 3], {"type": "array", "maxItems": 2, "items": {"type": "integer"}}, ["maxItems"]),
    ([1, "x"], {"type": "array", "items": {"type": "integer"}}, ["type"]),
    ({"a": 1}, {"type": "object", "required": ["b"]}, ["required"]),
    ({"a": 1}, {"type": "object", "properties": {}, "additionalProperties": False}, ["additionalProperties"]),
    ({"bad name": 1}, {"type": "object", "propertyNames": {"pattern": "^[a-z]+$"}}, ["propertyNames"]),
    (0, {"type": "number", "exclusiveMinimum": 0}, ["exclusiveMinimum"]),
])
def test_subset_validator(value, schema, expected):
    assert codes(validate(value, schema)) == expected


def test_subset_validator_agrees_with_jsonschema_on_examples():
    samples = [
        {"id": "ok-module", "version": "1.0.0", "apiVersion": 1, "title": "T", "entry": "index.html"},
        {"id": "Bad", "version": "1.0", "apiVersion": 2, "title": "", "entry": "../x.html"},
        {"id": "ok-module", "version": "1.0.0", "apiVersion": 1, "title": "T", "entry": "index.html",
         "configSchema": {"type": "object", "properties": {"n": {"type": "integer", "title": "N", "default": 1}}}},
        {"id": "ok-module", "version": "1.0.0", "apiVersion": 1, "title": "T", "entry": "index.html",
         "configSchema": {"type": "object", "properties": {"n": {"type": "integer", "title": "N"}}}},
        {"id": "ok-module", "version": "1.0.0", "apiVersion": 1, "title": "T", "entry": "index.html",
         "grading": {"maxScore": 0}, "extra": True},
    ]
    reference = jsonschema.Draft202012Validator(SCHEMA)
    for sample in samples:
        assert (validate(sample, SCHEMA) == []) == reference.is_valid(sample), sample


def test_issue_paths_are_json_pointers():
    manifest = {"id": "ok-module", "version": "1.0.0", "apiVersion": 1, "title": "T", "entry": "index.html",
                "configSchema": {"type": "object", "properties": {"n": {"type": "integer", "title": "N"}}}}
    issues = validate(manifest, SCHEMA)
    assert [(i.code, i.path) for i in issues] == [("required", "/configSchema/properties/n")]


def test_json_equal_keeps_booleans_apart():
    assert json_equal(1, 1.0)
    assert not json_equal(True, 1)
    assert json_equal({"a": [1, False]}, {"a": [1.0, False]})


def test_host_plugin_ships_the_same_schema():
    host_copy = paths.sdk_dir().parent / "moodle" / "mod" / "biolab" / "schema" / "manifest.schema.json"
    assert host_copy.read_bytes() == paths.sdk_file("manifest.schema.json").read_bytes()
