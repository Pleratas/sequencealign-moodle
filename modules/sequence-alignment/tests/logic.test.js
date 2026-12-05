// Run with: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../logic.js');

test('Needleman-Wunsch textbook example', () => {
    const r = logic.needlemanWunsch('GATTACA', 'GCATGCU', 1, -1, -1);
    assert.equal(r.optimalScore, 0);
    assert.equal(r.aligned1, 'G-ATTACA');
    assert.equal(r.aligned2, 'GCA-TGCU');
    assert.deepEqual(r.path, [[0, 0], [1, 1], [1, 2], [2, 3], [3, 3], [4, 4], [5, 5], [6, 6], [7, 7]]);
    assert.deepEqual(r.scoreMatrix[0], [0, -1, -2, -3, -4, -5, -6, -7]);
    assert.equal(r.tracebackMatrix[0][0], 'O');
});

test('Smith-Waterman example (match 3, mismatch -3, gap -2)', () => {
    const r = logic.smithWaterman('GGTTGACTA', 'TGTTACGG', 3, -3, -2);
    assert.equal(r.optimalScore, 13);
    assert.equal(r.aligned1, 'GTTGAC');
    assert.equal(r.aligned2, 'GTT-AC');
    assert.deepEqual(r.path[0], [1, 1]);
    assert.deepEqual(r.path[r.path.length - 1], [7, 6]);
});

test('Smith-Waterman with no positive cell gives an empty alignment', () => {
    const r = logic.smithWaterman('AAA', 'CCC', 2, -1, -1);
    assert.equal(r.optimalScore, 0);
    assert.equal(r.aligned1, '');
    assert.deepEqual(r.path, [[0, 0]]);
});

test('sequences are normalised and validated', () => {
    assert.equal(logic.validateSequence('  gattaca ', 'seq1'), 'GATTACA');
    assert.throws(() => logic.validateSequence('', 'seq1'), /must not be empty/);
    assert.throws(() => logic.validateSequence('GATXN', 'seq1'), /invalid character\(s\): N, X/);
});

test('global alignment uses every base of both sequences', () => {
    const r = logic.align('nw', 'ACGTTGCA', 'AGTCA', 2, -1, -2);
    assert.equal(r.aligned1.replace(/-/g, ''), 'ACGTTGCA');
    assert.equal(r.aligned2.replace(/-/g, ''), 'AGTCA');
    assert.equal(r.aligned1.length, r.aligned2.length);
});

test('comparison line marks matches, mismatches and gaps', () => {
    assert.equal(logic.comparisonLine('G-ATTACA', 'GCA-TGCU'), '| | |.|.');
});
