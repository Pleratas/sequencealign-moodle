"""
The legacy Python implementation from course paper 1 is the test oracle for the
JavaScript port in modules/sequence-alignment: both must produce the same
matrices, traceback, alignment and score for random inputs.
"""

import importlib.util
import json
import random
import shutil
import subprocess

import pytest

from conftest import REPO

LEGACY = REPO / "legacy" / "local" / "sequencealign" / "python" / "alignment.py"
LOGIC = REPO / "modules" / "sequence-alignment" / "logic.js"

NODE_DRIVER = """
const logic = require(process.argv[1]);
const cases = JSON.parse(require('fs').readFileSync(0, 'utf8'));
const out = cases.map(c => {
    const r = logic.align(c.algorithm, c.seq1, c.seq2, c.match, c.mismatch, c.gap);
    return {score_matrix: r.scoreMatrix, traceback_matrix: r.tracebackMatrix, optimal_score: r.optimalScore,
            aligned_seq1: r.aligned1, aligned_seq2: r.aligned2, traceback_path: r.path};
});
process.stdout.write(JSON.stringify(out));
"""

pytestmark = pytest.mark.skipif(shutil.which("node") is None, reason="Node.js is not installed")


def load_legacy():
    spec = importlib.util.spec_from_file_location("legacy_alignment", LEGACY)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def random_cases(count=300, seed=2026):
    rng = random.Random(seed)
    cases = []
    for _ in range(count):
        alphabet = rng.choice(["ACGT", "ACGU", "AC", "ACGTU"])
        cases.append({
            "algorithm": rng.choice(["nw", "sw"]),
            "seq1": "".join(rng.choice(alphabet) for _ in range(rng.randint(1, 14))),
            "seq2": "".join(rng.choice(alphabet) for _ in range(rng.randint(1, 14))),
            "match": rng.randint(0, 5),
            "mismatch": rng.randint(-5, 1),
            "gap": rng.randint(-5, 0),
        })
    # Hand-picked edge cases: single bases, identical and fully different sequences.
    cases += [
        {"algorithm": a, "seq1": s1, "seq2": s2, "match": 1, "mismatch": -1, "gap": -1}
        for a in ("nw", "sw")
        for s1, s2 in (("A", "A"), ("A", "C"), ("GATTACA", "GATTACA"), ("AAAA", "CCCC"), ("GATTACA", "GCATGCU"))
    ]
    return cases


def run_node(cases):
    completed = subprocess.run(["node", "-e", NODE_DRIVER, str(LOGIC)], input=json.dumps(cases),
                               capture_output=True, text=True, check=True, timeout=60)
    return json.loads(completed.stdout)


def test_javascript_port_matches_python_oracle():
    legacy = load_legacy()
    cases = random_cases()
    js_results = run_node(cases)
    assert len(js_results) == len(cases)
    for case, js in zip(cases, js_results):
        function = legacy.needleman_wunsch if case["algorithm"] == "nw" else legacy.smith_waterman
        expected = function(case["seq1"], case["seq2"], case["match"], case["mismatch"], case["gap"]).to_dict()
        for key, value in js.items():
            assert value == expected[key], (case, key)
