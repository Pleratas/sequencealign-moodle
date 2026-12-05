/**
 * Task generation and grading for the matrix filling exercise.
 *
 * The reference matrices come from alignment.js, an exact copy of the
 * oracle-tested sequence alignment module (cli/tests/test_module_copies.py
 * keeps the two files identical).
 *
 * Grading modes:
 *   strict        - a cell is correct when it equals the reference matrix;
 *   carryForward  - a cell is correct when it follows from the student's own
 *                   neighbouring values ("error carried forward"), so one early
 *                   mistake does not make every later cell wrong. Empty or
 *                   invalid neighbours are replaced by their reference values.
 * Following the recurrence from the borders gives exactly one matrix, so a
 * fully consistent answer is always the reference matrix.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory(require('./alignment.js'));
    } else {
        root.MatrixLogic = factory(root.AlignmentLogic);
    }
})(typeof self !== 'undefined' ? self : this, function (alignment) {
    'use strict';

    /** Seeded generator (mulberry32), so a saved seed reproduces the same task. */
    function createRandom(seed) {
        var a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            var t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function randomSequence(length, random) {
        var bases = 'ACGT', seq = '';
        for (var i = 0; i < length; i++) {
            seq += bases[Math.floor(random() * 4)];
        }
        return seq;
    }

    /** Two random DNA sequences: the first of the given length, the second one base shorter, equal or longer. */
    function randomPair(length, random) {
        var seq1 = randomSequence(length, random);
        var length2 = Math.max(3, length + Math.floor(random() * 3) - 1);
        return [seq1, randomSequence(length2, random)];
    }

    function align(task) {
        return alignment.align(task.algorithm, task.seq1, task.seq2, task.match, task.mismatch, task.gap);
    }

    /** Cells the student has to fill: the inner cells, plus the borders when they are not prefilled. */
    function cellsToFill(rows, cols, prefillBorders) {
        var cells = [];
        for (var i = 0; i < rows; i++) {
            for (var j = 0; j < cols; j++) {
                var border = i === 0 || j === 0;
                if ((i === 0 && j === 0) || (border && prefillBorders)) {
                    continue;
                }
                cells.push([i, j]);
            }
        }
        return cells;
    }

    /** Parses a student entry; returns null for empty or non-integer input. Accepts the minus sign "−". */
    function parseEntry(text) {
        if (text === undefined || text === null) {
            return null;
        }
        var clean = String(text).trim().replace(/−/g, '-');
        return /^-?\d+$/.test(clean) ? parseInt(clean, 10) : null;
    }

    /** Value of cell (i, j) from the given neighbour values, following the task's recurrence. */
    function expectedFrom(task, i, j, value) {
        var sw = task.algorithm === 'sw';
        if (i === 0 && j === 0) {
            return 0;
        }
        if (i === 0) {
            return sw ? 0 : value(0, j - 1) + task.gap;
        }
        if (j === 0) {
            return sw ? 0 : value(i - 1, 0) + task.gap;
        }
        var pair = task.seq1[i - 1] === task.seq2[j - 1] ? task.match : task.mismatch;
        var best = Math.max(value(i - 1, j - 1) + pair, value(i - 1, j) + task.gap, value(i, j - 1) + task.gap);
        return sw ? Math.max(0, best) : best;
    }

    /**
     * Grades the entries ({"i,j": text}) and returns the expected value and the
     * verdict for every cell to fill, plus the score.
     */
    function grade(task, entries, mode, prefillBorders, maxScore) {
        var reference = align(task).scoreMatrix;
        var rows = reference.length, cols = reference[0].length;
        var cells = cellsToFill(rows, cols, prefillBorders);
        var fill = {};
        cells.forEach(function (c) {
            fill[c[0] + ',' + c[1]] = true;
        });
        function studentOrReference(i, j) {
            var key = i + ',' + j;
            var parsed = fill[key] ? parseEntry(entries[key]) : null;
            return parsed === null ? reference[i][j] : parsed;
        }
        var correct = 0;
        var results = cells.map(function (c) {
            var i = c[0], j = c[1];
            var expected = mode === 'strict' ? reference[i][j] : expectedFrom(task, i, j, studentOrReference);
            var given = parseEntry(entries[i + ',' + j]);
            var ok = given !== null && given === expected;
            if (ok) {
                correct++;
            }
            return { i: i, j: j, given: given, expected: expected, correct: ok };
        });
        var score = cells.length ? Math.round(correct / cells.length * maxScore * 100) / 100 : 0;
        return { cells: results, correct: correct, total: cells.length, score: score, reference: reference };
    }

    return {
        createRandom: createRandom,
        randomPair: randomPair,
        align: align,
        cellsToFill: cellsToFill,
        parseEntry: parseEntry,
        expectedFrom: expectedFrom,
        grade: grade
    };
});
