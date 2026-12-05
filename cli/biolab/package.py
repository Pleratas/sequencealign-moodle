"""
BioLab package validation.

A package is a directory (or .zip archive) with a manifest.json at its root,
an HTML entry point and the shared biolab-runtime.js. Validation is done in
three layers:

1. the manifest is checked against sdk/manifest.schema.json;
2. semantic rules that JSON Schema cannot express (defaults must satisfy their
   own field definition, minimum <= maximum, passScore <= maxScore, ...);
3. file rules: allowed file types and sizes, safe paths, entry point present,
   runtime included, no external resources.

The same file rules are enforced by the Moodle host when a package is installed.
"""

from __future__ import annotations

import json
import re
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional

from . import paths
from .schema import Issue, validate, unsupported_keywords

MANIFEST = "manifest.json"
RUNTIME = "biolab-runtime.js"
UI_CSS = "biolab-ui.css"
# SDK files that pack refreshes: the runtime always, the shared stylesheet if the package uses it.
SHARED_FILES = (RUNTIME, UI_CSS)

ALLOWED_EXTENSIONS = {
    ".html", ".js", ".css", ".json", ".svg", ".png", ".jpg", ".jpeg",
    ".gif", ".webp", ".woff", ".woff2", ".txt", ".md",
}
MAX_FILES = 200
MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TOTAL_BYTES = 20 * 1024 * 1024

# Files and folders that belong to development, not to the installable package.
EXCLUDED_DIRS = {"tests", "node_modules", "__pycache__"}

SAFE_PATH = re.compile(r"^[A-Za-z0-9_-][A-Za-z0-9._-]*(/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$")
EXTERNAL_HTML = re.compile(r"""(?:src|href)\s*=\s*["']\s*(?:https?:)?//""", re.IGNORECASE)
EXTERNAL_CSS = re.compile(r"""(?:url\(\s*["']?\s*(?:https?:)?//|@import\s+["']?(?:https?:)?//)""", re.IGNORECASE)
EXTERNAL_JS = re.compile(r"""(?:import\s*(?:[^'"]*from\s*)?\(?\s*["'](?:https?:)?//|importScripts\s*\()""")
HTML_FORM = re.compile(r"<form\b", re.IGNORECASE)
NETWORK_JS = re.compile(r"""\b(?:fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|navigator\.sendBeacon)""")


@dataclass
class ValidationResult:
    manifest: Optional[dict] = None
    errors: List[Issue] = field(default_factory=list)
    warnings: List[Issue] = field(default_factory=list)

    @property
    def valid(self) -> bool:
        return not self.errors

    def add(self, issue: Issue) -> None:
        (self.warnings if issue.severity == "warning" else self.errors).append(issue)

    def to_dict(self) -> dict:
        return {
            "valid": self.valid,
            "id": (self.manifest or {}).get("id"),
            "version": (self.manifest or {}).get("version"),
            "errors": [i.to_dict() for i in self.errors],
            "warnings": [i.to_dict() for i in self.warnings],
        }


def load_manifest_schema() -> dict:
    return json.loads(paths.sdk_file("manifest.schema.json").read_text(encoding="utf-8"))


def read_package_files(source: Path) -> Dict[str, bytes]:
    """Return {relative posix path: bytes} for a package directory or zip."""
    files: Dict[str, bytes] = {}
    if source.is_dir():
        for item in sorted(source.rglob("*")):
            if not item.is_file():
                continue
            rel = item.relative_to(source).as_posix()
            parts = rel.split("/")
            if any(p.startswith(".") for p in parts) or any(p in EXCLUDED_DIRS for p in parts[:-1]):
                continue
            files[rel] = item.read_bytes()
    elif zipfile.is_zipfile(source):
        with zipfile.ZipFile(source) as archive:
            for info in archive.infolist():
                if info.is_dir():
                    continue
                files[info.filename] = archive.read(info)
    else:
        raise FileNotFoundError(f"{source} is neither a package directory nor a zip archive")
    return files


def check_manifest(manifest: dict, result: ValidationResult) -> None:
    for issue in validate(manifest, load_manifest_schema()):
        issue.file = MANIFEST
        result.add(issue)

    grading = manifest.get("grading")
    if isinstance(grading, dict):
        max_score, pass_score = grading.get("maxScore"), grading.get("passScore")
        if isinstance(max_score, (int, float)) and isinstance(pass_score, (int, float)) and pass_score > max_score:
            result.add(Issue("pass-above-max", "/grading/passScore", "passScore cannot exceed maxScore.", file=MANIFEST))

    config = manifest.get("configSchema")
    if not isinstance(config, dict) or not isinstance(config.get("properties"), dict):
        return
    properties = config["properties"]
    for name in config.get("required", []) if isinstance(config.get("required"), list) else []:
        if name not in properties:
            result.add(Issue("required-unknown", "/configSchema/required",
                             f"Required field '{name}' is not defined in properties.", file=MANIFEST))
    for name, definition in properties.items():
        if not isinstance(definition, dict):
            continue
        base = f"/configSchema/properties/{name}"
        for issue in unsupported_keywords(definition, base):
            issue.file = MANIFEST
            result.add(issue)
        for low, high in (("minimum", "maximum"), ("minLength", "maxLength"), ("minItems", "maxItems")):
            if isinstance(definition.get(low), (int, float)) and isinstance(definition.get(high), (int, float)) \
                    and definition[low] > definition[high]:
                result.add(Issue("range", f"{base}/{low}", f"{low} is greater than {high}.", file=MANIFEST))
        for holder, label in ((definition, base), (definition.get("items") or {}, f"{base}/items")):
            if isinstance(holder, dict) and isinstance(holder.get("pattern"), str):
                try:
                    re.compile(holder["pattern"])
                except re.error as error:
                    result.add(Issue("schema-pattern", f"{label}/pattern", f"Invalid regular expression: {error}.", file=MANIFEST))
        if "default" in definition:
            for issue in validate(definition["default"], definition, path=f"{base}/default"):
                issue.code = "default-invalid"
                issue.message = f"Default value does not satisfy its own definition: {issue.message}"
                issue.file = MANIFEST
                result.add(issue)


def check_files(files: Dict[str, bytes], manifest: Optional[dict], result: ValidationResult) -> None:
    if len(files) > MAX_FILES:
        result.add(Issue("too-many-files", "/", f"A package may contain at most {MAX_FILES} files."))
    total = sum(len(data) for data in files.values())
    if total > MAX_TOTAL_BYTES:
        result.add(Issue("package-too-large", "/", f"Package is larger than {MAX_TOTAL_BYTES // (1024 * 1024)} MB."))

    for name, data in files.items():
        if not SAFE_PATH.match(name) or ".." in name.split("/"):
            result.add(Issue("unsafe-path", "/", "File name contains unsupported characters or path segments.", file=name))
            continue
        suffix = Path(name).suffix.lower()
        if suffix not in ALLOWED_EXTENSIONS:
            result.add(Issue("file-type", "/", f"File type '{suffix or '(none)'}' is not allowed.", file=name))
        if len(data) > MAX_FILE_BYTES:
            result.add(Issue("file-too-large", "/", "File is larger than 5 MB.", file=name))
        if suffix in (".html", ".css", ".js"):
            check_text_file(name, suffix, data, result)

    if RUNTIME not in files:
        result.add(Issue("runtime-missing", "/", f"{RUNTIME} is missing (biolab pack adds it automatically).",
                         severity="warning"))
    elif files[RUNTIME] != paths.sdk_file(RUNTIME).read_bytes():
        result.add(Issue("runtime-outdated", "/", f"{RUNTIME} differs from the SDK version (biolab pack replaces it).",
                         severity="warning", file=RUNTIME))
    uses_ui = any(UI_CSS.encode() in data for name, data in files.items() if name.endswith(".html"))
    if uses_ui and UI_CSS not in files:
        result.add(Issue("ui-missing", "/", f"{UI_CSS} is linked but missing (biolab pack adds it automatically).",
                         severity="warning"))
    if UI_CSS in files and files[UI_CSS] != paths.sdk_file(UI_CSS).read_bytes():
        result.add(Issue("ui-outdated", "/", f"{UI_CSS} differs from the SDK version (biolab pack replaces it).",
                         severity="warning", file=UI_CSS))

    entry = (manifest or {}).get("entry")
    if isinstance(entry, str):
        if entry not in files:
            result.add(Issue("entry-missing", "/entry", f"Entry point '{entry}' does not exist.", file=MANIFEST))
        elif RUNTIME.encode() not in files[entry]:
            result.add(Issue("runtime-not-loaded", "/", f"The entry page must load {RUNTIME} with a <script> tag.", file=entry))


def check_text_file(name: str, suffix: str, data: bytes, result: ValidationResult) -> None:
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        result.add(Issue("encoding", "/", "Text files must be UTF-8 encoded.", file=name))
        return
    if name in SHARED_FILES:
        return
    patterns = {".html": EXTERNAL_HTML, ".css": EXTERNAL_CSS}.get(suffix, EXTERNAL_JS)
    if patterns.search(text) or (suffix == ".html" and EXTERNAL_CSS.search(text)):
        result.add(Issue("external-resource", "/",
                         "Packages must be self-contained; external URLs are blocked by the host.", file=name))
    if suffix == ".html" and HTML_FORM.search(text):
        result.add(Issue("form-submit", "/",
                         "Forms cannot be submitted inside the host sandbox; handle button clicks in JavaScript.",
                         severity="warning", file=name))
    if suffix in (".js", ".html") and NETWORK_JS.search(text):
        result.add(Issue("network-api", "/",
                         "Network APIs (fetch, XMLHttpRequest, WebSocket...) are blocked inside the host sandbox.",
                         severity="warning", file=name))


def validate_package(source: Path) -> ValidationResult:
    result = ValidationResult()
    try:
        files = read_package_files(source)
    except (FileNotFoundError, zipfile.BadZipFile) as error:
        result.add(Issue("not-a-package", "/", str(error)))
        return result

    if MANIFEST not in files:
        result.add(Issue("manifest-missing", "/", "manifest.json was not found at the package root."))
        check_files(files, None, result)
        return result
    try:
        manifest = json.loads(files[MANIFEST].decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as error:
        result.add(Issue("manifest-json", "/", f"manifest.json is not valid JSON: {error}.", file=MANIFEST))
        return result
    if not isinstance(manifest, dict):
        result.add(Issue("type", "/", "manifest.json must contain a JSON object.", file=MANIFEST))
        return result

    result.manifest = manifest
    check_manifest(manifest, result)
    check_files(files, manifest, result)
    return result


def default_config(manifest: dict) -> dict:
    """Build the default activity configuration from a manifest."""
    properties = (manifest.get("configSchema") or {}).get("properties") or {}
    return {name: definition.get("default") for name, definition in properties.items()}
