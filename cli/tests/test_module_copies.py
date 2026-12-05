"""
Modules are self-contained packages, so shared code is copied rather than
imported. dp-matrix-fill uses the alignment code that test_alignment_oracle.py
checks against the Python oracle; this test keeps the copy identical, so the
oracle coverage carries over.
"""

from conftest import REPO

COPIES = [
    ("modules/sequence-alignment/logic.js", "modules/dp-matrix-fill/alignment.js"),
]


def test_copied_module_code_is_identical():
    for original, copy in COPIES:
        assert (REPO / copy).read_bytes() == (REPO / original).read_bytes(), copy
