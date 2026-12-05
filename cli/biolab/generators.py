"""
Package generators.

A generator turns a ModuleSpec (what the teacher wants) into a package
directory. This work ships one generator, TemplateGenerator, which copies the
SDK template. The interface is deliberately shaped for a future generator backed
by a large language model (planned for the bachelor thesis):

* generate() receives the validation issues of the previous attempt as
  ``feedback``, so a model can be asked to repair its own output;
* generate_with_repair() runs the generate -> validate -> feedback loop and is
  already used (and tested) with the template generator.
"""

from __future__ import annotations

import json
import shutil
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Type

from . import paths
from .package import RUNTIME, ValidationResult, validate_package
from .schema import Issue

TEXT_SUFFIXES = {".html", ".js", ".css", ".md", ".json", ".txt"}


@dataclass
class ModuleSpec:
    id: str
    title: str
    description: str = ""
    language: str = "en"
    authors: List[str] = field(default_factory=list)
    max_score: Optional[float] = 10
    # Free-text description of the desired module; ignored by the template
    # generator, intended as the prompt for a model-based generator.
    prompt: str = ""


@dataclass
class GenerationReport:
    directory: Path
    rounds: int
    result: ValidationResult
    history: List[dict] = field(default_factory=list)


class Generator(ABC):
    name = "abstract"

    @abstractmethod
    def generate(self, spec: ModuleSpec, out_dir: Path, feedback: Sequence[Issue] = ()) -> None:
        """Write (or rewrite) the package for spec into out_dir."""


class TemplateGenerator(Generator):
    """Copies sdk/template and fills in the identifiers from the spec."""

    name = "template"

    def generate(self, spec: ModuleSpec, out_dir: Path, feedback: Sequence[Issue] = ()) -> None:
        template = paths.sdk_dir() / "template"
        out_dir.mkdir(parents=True, exist_ok=True)
        replacements = {
            "__ID__": spec.id,
            "__TITLE__": spec.title,
            "__DESCRIPTION__": spec.description,
            "__LANGUAGE__": spec.language,
        }
        for source in template.rglob("*"):
            target = out_dir / source.relative_to(template)
            if source.is_dir():
                target.mkdir(parents=True, exist_ok=True)
                continue
            if source.suffix in TEXT_SUFFIXES:
                text = source.read_text(encoding="utf-8")
                for key, value in replacements.items():
                    text = text.replace(key, value)
                target.write_text(text, encoding="utf-8", newline="\n")
            else:
                shutil.copyfile(source, target)
        shutil.copyfile(paths.sdk_file(RUNTIME), out_dir / RUNTIME)
        manifest = template_manifest(spec)
        (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
                                               encoding="utf-8", newline="\n")


class LLMGenerator(Generator):
    """Placeholder for the model-based generator planned for the bachelor thesis."""

    name = "llm"

    def generate(self, spec: ModuleSpec, out_dir: Path, feedback: Sequence[Issue] = ()) -> None:
        raise NotImplementedError(
            "The LLM generator is not part of this version. It is planned as the next stage: "
            "the model would receive spec.prompt, the manifest schema and the runtime API, and "
            "on every further round the machine-readable validation issues (feedback)."
        )


GENERATORS: Dict[str, Type[Generator]] = {
    TemplateGenerator.name: TemplateGenerator,
    LLMGenerator.name: LLMGenerator,
}


def template_manifest(spec: ModuleSpec) -> dict:
    manifest = {
        "$schema": "https://github.com/Pleratas/sequencealign-moodle/sdk/manifest.schema.json",
        "id": spec.id,
        "version": "0.1.0",
        "apiVersion": 1,
        "title": spec.title,
        "description": spec.description or "GC content estimation exercise (BioLab template).",
        "language": spec.language,
        "authors": spec.authors,
        "license": "GPL-3.0-or-later",
        "topics": ["gc-content"],
        "entry": "index.html",
    }
    if spec.max_score:
        manifest["grading"] = {"maxScore": spec.max_score}
    manifest["configSchema"] = {
        "type": "object",
        "properties": {
            "sequence": {
                "type": "string",
                "title": "Fixed DNA sequence",
                "description": "Leave empty to generate a random sequence for every learner.",
                "default": "",
                "pattern": "^[ACGTacgt]*$",
                "maxLength": 200,
            },
            "length": {
                "type": "integer",
                "title": "Random sequence length",
                "default": 30,
                "minimum": 10,
                "maximum": 200,
            },
            "tolerance": {
                "type": "number",
                "title": "Accepted error (percentage points)",
                "default": 2,
                "minimum": 0,
                "maximum": 20,
            },
        },
    }
    return manifest


def generate_with_repair(generator: Generator, spec: ModuleSpec, out_dir: Path, max_rounds: int = 3) -> GenerationReport:
    """Generate a package and regenerate it with the validation issues as feedback until it is valid."""
    feedback: List[Issue] = []
    history: List[dict] = []
    result = ValidationResult()
    for round_number in range(1, max_rounds + 1):
        generator.generate(spec, out_dir, feedback)
        result = validate_package(out_dir)
        history.append({"round": round_number, **result.to_dict()})
        if result.valid:
            return GenerationReport(out_dir, round_number, result, history)
        feedback = result.errors
    return GenerationReport(out_dir, max_rounds, result, history)
