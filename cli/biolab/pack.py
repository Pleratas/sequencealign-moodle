"""Packing a module directory into an installable .zip archive."""

from __future__ import annotations

import zipfile
from pathlib import Path
from typing import Optional, Tuple

from . import paths
from .package import RUNTIME, UI_CSS, ValidationResult, read_package_files, validate_package

# Fixed timestamp makes archives reproducible: the same sources give the same bytes.
FIXED_DATE = (2026, 1, 1, 0, 0, 0)


def pack(source: Path, out_dir: Path, output: Optional[Path] = None) -> Tuple[Optional[Path], ValidationResult]:
    """Validate and pack source; returns (zip path or None, validation result)."""
    files = read_package_files(source)
    # The package always ships the runtime of the SDK that packed it.
    files[RUNTIME] = paths.sdk_file(RUNTIME).read_bytes()
    entry_text = b"".join(data for name, data in files.items() if name.endswith(".html"))
    if UI_CSS in files or UI_CSS.encode() in entry_text:
        files[UI_CSS] = paths.sdk_file(UI_CSS).read_bytes()

    result = validate_package(source)
    # Runtime warnings are resolved by the injection above.
    result.warnings = [w for w in result.warnings if w.code not in ("runtime-missing", "runtime-outdated", "ui-missing", "ui-outdated")]
    if not result.valid:
        return None, result

    manifest = result.manifest or {}
    if output is None:
        out_dir.mkdir(parents=True, exist_ok=True)
        output = out_dir / f"{manifest['id']}-{manifest['version']}.zip"
    else:
        output.parent.mkdir(parents=True, exist_ok=True)

    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        for name in sorted(files):
            info = zipfile.ZipInfo(name, date_time=FIXED_DATE)
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            archive.writestr(info, files[name])
    return output, result
