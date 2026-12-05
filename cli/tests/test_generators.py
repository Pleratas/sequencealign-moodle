import json

import pytest

from biolab.__main__ import main
from biolab.generators import Generator, LLMGenerator, ModuleSpec, TemplateGenerator, generate_with_repair


class FlakyGenerator(Generator):
    """Simulates a model that first produces an invalid manifest and fixes it from feedback."""

    name = "flaky"

    def __init__(self):
        self.feedback_seen = []

    def generate(self, spec, out_dir, feedback=()):
        self.feedback_seen.append([issue.code for issue in feedback])
        TemplateGenerator().generate(spec, out_dir)
        if not feedback:
            manifest_path = out_dir / "manifest.json"
            manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
            manifest["version"] = "one"
            manifest_path.write_text(json.dumps(manifest), encoding="utf-8")


def test_repair_loop_feeds_validation_issues_back(tmp_path):
    generator = FlakyGenerator()
    report = generate_with_repair(generator, ModuleSpec(id="flaky-module", title="Flaky"), tmp_path / "m")
    assert report.result.valid
    assert report.rounds == 2
    assert generator.feedback_seen == [[], ["pattern"]]
    assert [h["valid"] for h in report.history] == [False, True]


def test_template_generator_needs_one_round(tmp_path):
    report = generate_with_repair(TemplateGenerator(), ModuleSpec(id="one-round", title="One"), tmp_path / "m")
    assert report.rounds == 1 and report.result.valid


def test_llm_generator_is_a_documented_stub(tmp_path):
    with pytest.raises(NotImplementedError):
        LLMGenerator().generate(ModuleSpec(id="x-model", title="X"), tmp_path)


def test_cli_new_validate_pack(tmp_path, capsys):
    module = tmp_path / "codon-demo"
    assert main(["new", str(module), "--title", "Codon demo"]) == 0
    assert main(["validate", str(module)]) == 0
    assert main(["pack", str(module), "--dist", str(tmp_path / "dist")]) == 0
    assert (tmp_path / "dist" / "codon-demo-0.1.0.zip").exists()
    assert main(["new", str(module)]) == 2  # refuses to overwrite


def test_cli_validate_json_output(template_module, capsys):
    assert main(["validate", str(template_module), "--json"]) == 0
    data = json.loads(capsys.readouterr().out)
    assert data == {"valid": True, "id": "gc-quiz", "version": "0.1.0", "errors": [], "warnings": []}
