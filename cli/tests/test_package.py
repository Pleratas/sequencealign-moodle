import json
import zipfile

import pytest

from biolab import paths
from biolab.pack import pack
from biolab.package import default_config, validate_package

from conftest import edit_manifest, module_dirs


def error_codes(result):
    return sorted(e.code for e in result.errors)


def test_template_module_is_valid(template_module):
    result = validate_package(template_module)
    assert result.valid, result.to_dict()
    assert result.warnings == []


def test_default_config_comes_from_schema(template_module):
    manifest = json.loads((template_module / "manifest.json").read_text(encoding="utf-8"))
    assert default_config(manifest) == {"sequence": "", "length": 30, "tolerance": 2}


def test_missing_manifest(tmp_path):
    (tmp_path / "index.html").write_text("<script src='biolab-runtime.js'></script>")
    assert error_codes(validate_package(tmp_path)) == ["manifest-missing"]


def test_invalid_default_is_reported(template_module):
    edit_manifest(template_module, lambda m: m["configSchema"]["properties"]["length"].update(default=5))
    result = validate_package(template_module)
    assert error_codes(result) == ["default-invalid"]
    assert result.errors[0].path == "/configSchema/properties/length/default"


def test_range_and_pass_score_checks(template_module):
    def change(m):
        m["configSchema"]["properties"]["length"].update(minimum=300)
        m["grading"]["passScore"] = 50
    edit_manifest(template_module, change)
    assert "range" in error_codes(validate_package(template_module))
    assert "pass-above-max" in error_codes(validate_package(template_module))


def test_entry_must_exist_and_load_runtime(template_module):
    (template_module / "index.html").write_text("<p>no runtime</p>", encoding="utf-8")
    assert error_codes(validate_package(template_module)) == ["runtime-not-loaded"]
    (template_module / "index.html").unlink()
    assert error_codes(validate_package(template_module)) == ["entry-missing"]


def test_external_resources_and_file_types(template_module):
    (template_module / "extra.js").write_text("import x from 'https://cdn.example.com/x.js';", encoding="utf-8")
    (template_module / "tool.exe").write_bytes(b"MZ")
    (template_module / "net.js").write_text("fetch('/data.json')", encoding="utf-8")
    result = validate_package(template_module)
    assert error_codes(result) == ["external-resource", "file-type"]
    assert [w.code for w in result.warnings] == ["network-api"]


def test_forms_are_a_warning(template_module):
    index = template_module / "index.html"
    index.write_text(index.read_text(encoding="utf-8").replace("<main", "<form><main").replace("</main>", "</main></form>"),
                     encoding="utf-8")
    result = validate_package(template_module)
    assert result.valid and [w.code for w in result.warnings] == ["form-submit"]


def test_outdated_runtime_is_a_warning(template_module):
    (template_module / "biolab-runtime.js").write_text("// old", encoding="utf-8")
    result = validate_package(template_module)
    assert result.valid
    assert [w.code for w in result.warnings] == ["runtime-outdated"]


def test_pack_is_reproducible_and_injects_runtime(template_module, tmp_path):
    (template_module / "biolab-runtime.js").write_text("// old", encoding="utf-8")
    first, result = pack(template_module, tmp_path / "a")
    second, _ = pack(template_module, tmp_path / "b")
    assert result.valid and result.warnings == []
    assert first.name == "gc-quiz-0.1.0.zip"
    assert first.read_bytes() == second.read_bytes()
    with zipfile.ZipFile(first) as archive:
        names = archive.namelist()
        assert archive.read("biolab-runtime.js") == paths.sdk_file("biolab-runtime.js").read_bytes()
    assert "tests/logic.test.js" not in names
    assert validate_package(first).valid


def test_shared_stylesheet_is_checked_and_injected(template_module, tmp_path):
    index = template_module / "index.html"
    index.write_text(index.read_text(encoding="utf-8").replace(
        '<link rel="stylesheet" href="style.css">',
        '<link rel="stylesheet" href="biolab-ui.css"><link rel="stylesheet" href="style.css">'),
        encoding="utf-8")
    result = validate_package(template_module)
    assert result.valid and [w.code for w in result.warnings] == ["ui-missing"]
    (template_module / "biolab-ui.css").write_text("/* old */", encoding="utf-8")
    assert [w.code for w in validate_package(template_module).warnings] == ["ui-outdated"]
    output, result = pack(template_module, tmp_path)
    assert result.warnings == []
    with zipfile.ZipFile(output) as archive:
        assert archive.read("biolab-ui.css") == paths.sdk_file("biolab-ui.css").read_bytes()


def test_pack_refuses_invalid_package(template_module, tmp_path):
    edit_manifest(template_module, lambda m: m.update(id="Not Valid"))
    output, result = pack(template_module, tmp_path)
    assert output is None and not result.valid


def test_zip_slip_is_rejected(tmp_path):
    archive = tmp_path / "evil.zip"
    with zipfile.ZipFile(archive, "w") as z:
        z.writestr("../evil.js", "x")
        z.writestr("manifest.json", "{}")
    assert "unsafe-path" in error_codes(validate_package(archive))


@pytest.mark.parametrize("module", module_dirs(), ids=lambda p: p.name)
def test_repository_modules_are_valid(module):
    result = validate_package(module)
    assert result.valid, result.to_dict()
