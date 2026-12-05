import json
import shutil
from pathlib import Path

import pytest

from biolab.generators import ModuleSpec, TemplateGenerator

REPO = Path(__file__).resolve().parents[2]


@pytest.fixture
def template_module(tmp_path) -> Path:
    """A freshly generated, valid module directory."""
    target = tmp_path / "gc-quiz"
    TemplateGenerator().generate(ModuleSpec(id="gc-quiz", title="GC quiz"), target)
    return target


def edit_manifest(module: Path, change) -> None:
    path = module / "manifest.json"
    manifest = json.loads(path.read_text(encoding="utf-8"))
    change(manifest)
    path.write_text(json.dumps(manifest), encoding="utf-8")


def module_dirs():
    return sorted(p for p in (REPO / "modules").iterdir() if (p / "manifest.json").exists()) \
        if (REPO / "modules").exists() else []
