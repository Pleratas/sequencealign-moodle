/**
 * Needleman-Wunsch (global) and Smith-Waterman (local) pairwise alignment.
 *
 * JavaScript port of legacy/local/sequencealign/python/alignment.py from course
 * paper 1. The port keeps the same matrices, direction codes, tie-breaking
 * (diagonal > up > left) and traceback, so its output can be compared with the
 * Python implementation automatically (cli/tests/test_alignment_oracle.py).
 *
 * Direction codes: D diagonal, U up (gap in sequence 2), L left (gap in
 * sequence 1), S stop (Smith-Waterman zero), O origin.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.AlignmentLogic = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var DIAG = 'D', UP = 'U', LEFT = 'L', STOP = 'S', START = 'O';
    var VALID = /^[ACGTU]+$/;

    function validateSequence(sequence, name) {
        if (typeof sequence !== 'string') {
            throw new TypeError(name + ' must be a string');
        }
        var seq = sequence.trim().toUpperCase();
        if (!seq.length) {
            throw new Error(name + ' must not be empty.');
        }
        if (!VALID.test(seq)) {
            var invalid = seq.replace(/[ACGTU]/g, '').split('').filter(function (c, i, all) {
                return all.indexOf(c) === i;
            }).sort();
            throw new Error(name + ' contains invalid character(s): ' + invalid.join(', ') +
                '. Only DNA/RNA bases are accepted: A, C, G, T, U.');
        }
        return seq;
    }

    function matrix(rows, cols, value) {
        var result = [];
        for (var i = 0; i < rows; i++) {
            var row = [];
            for (var j = 0; j < cols; j++) {
                row.push(value);
            }
            result.push(row);
        }
        return result;
    }

    function score(a, b, match, mismatch) {
        return a === b ? match : mismatch;
    }

    function traceback(seq1, seq2, trace, i, j, stopAt) {
        var a1 = [], a2 = [], path = [];
        while (!stopAt(i, j)) {
            path.push([i, j]);
            var direction = trace[i][j];
            if (direction === DIAG) {
                a1.push(seq1[i - 1]);
                a2.push(seq2[j - 1]);
                i--;
                j--;
            } else if (direction === UP) {
                a1.push(seq1[i - 1]);
                a2.push('-');
                i--;
            } else {
                a1.push('-');
                a2.push(seq2[j - 1]);
                j--;
            }
        }
        path.push([i, j]);
        return {
            aligned1: a1.reverse().join(''),
            aligned2: a2.reverse().join(''),
            path: path.reverse()
        };
    }

    function result(algorithm, seq1, seq2, scores, trace, optimal, tb, match, mismatch, gap) {
        return {
            algorithm: algorithm,
            seq1: seq1,
            seq2: seq2,
            scoreMatrix: scores,
            tracebackMatrix: trace,
            optimalScore: optimal,
            aligned1: tb.aligned1,
            aligned2: tb.aligned2,
            path: tb.path,
            scoring: { match: match, mismatch: mismatch, gap: gap }
        };
    }

    function needlemanWunsch(s1, s2, match, mismatch, gap) {
        var seq1 = validateSequence(s1, 'seq1');
        var seq2 = validateSequence(s2, 'seq2');
        var m = seq1.length, n = seq2.length;
        var scores = matrix(m + 1, n + 1, 0);
        var trace = matrix(m + 1, n + 1, START);
        var i, j;
        for (i = 1; i <= m; i++) {
            scores[i][0] = i * gap;
            trace[i][0] = UP;
        }
        for (j = 1; j <= n; j++) {
            scores[0][j] = j * gap;
            trace[0][j] = LEFT;
        }
        for (i = 1; i <= m; i++) {
            for (j = 1; j <= n; j++) {
                var diag = scores[i - 1][j - 1] + score(seq1[i - 1], seq2[j - 1], match, mismatch);
                var up = scores[i - 1][j] + gap;
                var left = scores[i][j - 1] + gap;
                var best = Math.max(diag, up, left);
                scores[i][j] = best;
                trace[i][j] = best === diag ? DIAG : (best === up ? UP : LEFT);
            }
        }
        var tb = traceback(seq1, seq2, trace, m, n, function (a, b) {
            return a === 0 && b === 0;
        });
        return result('needleman_wunsch', seq1, seq2, scores, trace, scores[m][n], tb, match, mismatch, gap);
    }

    function smithWaterman(s1, s2, match, mismatch, gap) {
        var seq1 = validateSequence(s1, 'seq1');
        var seq2 = validateSequence(s2, 'seq2');
        var m = seq1.length, n = seq2.length;
        var scores = matrix(m + 1, n + 1, 0);
        var trace = matrix(m + 1, n + 1, STOP);
        var bestScore = 0, bestI = 0, bestJ = 0;
        for (var i = 1; i <= m; i++) {
            for (var j = 1; j <= n; j++) {
                var diag = scores[i - 1][j - 1] + score(seq1[i - 1], seq2[j - 1], match, mismatch);
                var up = scores[i - 1][j] + gap;
                var left = scores[i][j - 1] + gap;
                var best = Math.max(0, diag, up, left);
                scores[i][j] = best;
                if (best === 0) {
                    trace[i][j] = STOP;
                } else {
                    trace[i][j] = best === diag ? DIAG : (best === up ? UP : LEFT);
                }
                if (best > bestScore) {
                    bestScore = best;
                    bestI = i;
                    bestJ = j;
                }
            }
        }
        var tb = traceback(seq1, seq2, trace, bestI, bestJ, function (a, b) {
            return trace[a][b] === STOP;
        });
        return result('smith_waterman', seq1, seq2, scores, trace, bestScore, tb, match, mismatch, gap);
    }

    /** Comparison line under an alignment: | match, . mismatch, space gap. */
    function comparisonLine(a1, a2) {
        var line = '';
        for (var i = 0; i < a1.length; i++) {
            if (a1[i] === '-' || a2[i] === '-') {
                line += ' ';
            } else {
                line += a1[i] === a2[i] ? '|' : '.';
            }
        }
        return line;
    }

    function align(algorithm, seq1, seq2, match, mismatch, gap) {
        return algorithm === 'sw'
            ? smithWaterman(seq1, seq2, match, mismatch, gap)
            : needlemanWunsch(seq1, seq2, match, mismatch, gap);
    }

    return {
        DIAG: DIAG, UP: UP, LEFT: LEFT, STOP: STOP, START: START,
        validateSequence: validateSequence,
        needlemanWunsch: needlemanWunsch,
        smithWaterman: smithWaterman,
        align: align,
        comparisonLine: comparisonLine
    };
});
