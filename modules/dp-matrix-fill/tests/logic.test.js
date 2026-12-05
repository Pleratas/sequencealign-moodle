// Run with: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../logic.js');

const NW = { algorithm: 'nw', seq1: 'GATT', seq2: 'GCT', match: 1, mismatch: -1, gap: -2 };
const SW = { algorithm: 'sw', seq1: 'ACGT', seq2: 'CGA', match: 2, mismatch: -1, gap: -1 };

function entriesFrom(matrix, cells) {
    const entries = {};
    cells.forEach(([i, j]) => { entries[i + ',' + j] = String(matrix[i][j]); });
    return entries;
}

test('the recurrence reproduces the reference matrix for both algorithms', () => {
    for (const task of [NW, SW]) {
        const ref = logic.align(task).scoreMatrix;
        for (let i = 0; i < ref.length; i++) {
            for (let j = 0; j < ref[0].length; j++) {
                assert.equal(logic.expectedFrom(task, i, j, (a, b) => ref[a][b]), ref[i][j], `${task.algorithm} ${i},${j}`);
            }
        }
    }
});

test('a correct matrix gets full marks in both modes', () => {
    for (const task of [NW, SW]) {
        const ref = logic.align(task).scoreMatrix;
        const cells = logic.cellsToFill(ref.length, ref[0].length, true);
        for (const mode of ['strict', 'carryForward']) {
            const result = logic.grade(task, entriesFrom(ref, cells), mode, true, 10);
            assert.equal(result.correct, cells.length);
            assert.equal(result.score, 10);
        }
    }
});

test('carry forward marks only the wrong cell, strict also the cells that depend on it', () => {
    const ref = logic.align(NW).scoreMatrix;
    const cells = logic.cellsToFill(ref.length, ref[0].length, true);
    const entries = entriesFrom(ref, cells);
    entries['1,1'] = String(ref[1][1] + 5);              // one early mistake
    // Recompute the rest consistently with the mistake.
    const student = ref.map((row) => row.slice());
    student[1][1] += 5;
    for (const [i, j] of cells) {
        if (i === 1 && j === 1) continue;
        student[i][j] = logic.expectedFrom(NW, i, j, (a, b) => student[a][b]);
        entries[i + ',' + j] = String(student[i][j]);
    }
    const carry = logic.grade(NW, entries, 'carryForward', true, 10);
    const strict = logic.grade(NW, entries, 'strict', true, 10);
    assert.equal(carry.total - carry.correct, 1);
    assert.ok(strict.total - strict.correct > 1);
});

test('cells to fill include the borders only when they are not prefilled', () => {
    assert.equal(logic.cellsToFill(3, 4, true).length, 6);
    assert.equal(logic.cellsToFill(3, 4, false).length, 11);
});

test('entries accept the minus sign and reject non-integers', () => {
    assert.equal(logic.parseEntry(' -3 '), -3);
    assert.equal(logic.parseEntry('−2'), -2);
    assert.equal(logic.parseEntry(''), null);
    assert.equal(logic.parseEntry('1.5'), null);
    assert.equal(logic.parseEntry(undefined), null);
});

test('empty cells are wrong and the score is proportional', () => {
    const ref = logic.align(NW).scoreMatrix;
    const cells = logic.cellsToFill(ref.length, ref[0].length, true);
    const entries = entriesFrom(ref, cells.slice(0, 6));
    const result = logic.grade(NW, entries, 'carryForward', true, 10);
    assert.equal(result.correct, 6);
    assert.equal(result.score, Math.round(6 / cells.length * 1000) / 100);
});

test('random pairs are reproducible and short', () => {
    for (let seed = 1; seed < 30; seed++) {
        const [a, b] = logic.randomPair(5, logic.createRandom(seed));
        assert.equal(a.length, 5);
        assert.ok(b.length >= 4 && b.length <= 6);
        assert.deepEqual(logic.randomPair(5, logic.createRandom(seed)), [a, b]);
    }
});
