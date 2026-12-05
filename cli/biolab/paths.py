"""Locations of the BioLab SDK files (runtime, schema, template, preview harness)."""

from __future__ import annotations

import os
from pathlib import Path


def sdk_dir() -> Path:
    """The sdk/ directory: $BIOLAB_SDK if set, otherwise the one next to cli/ in the repository."""
    override = os.environ.get("BIOLAB_SDK")
    if override:
        return Path(override).resolve()
    return Path(__file__).resolve().parents[2] / "sdk"


def sdk_file(name: str) -> Path:
    path = sdk_dir() / name
    if not path.exists():
        raise FileNotFoundError(f"BioLab SDK file not found: {path}")
    return path
