// Run with: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../logic.js');

// NCBI translation table 1 in its compact form: codons in TCAG order of the
// first, second and third base. Typed independently of the table in logic.js.
const NCBI_AAS = 'FFLLSSSSYY**CC*WLLLLPPPPHHQQRRRRIIIMTTTTNNKKSSRRVVVVAAAADDEEGGGG';
const NCBI_ORDER = 'TCAG';

test('codon table matches NCBI translation table 1', () => {
    let k = 0;
    for (const b1 of NCBI_ORDER) {
        for (const b2 of NCBI_ORDER) {
            for (const b3 of NCBI_ORDER) {
                const codon = (b1 + b2 + b3).replace(/T/g, 'U');
                assert.equal(logic.CODE[codon], NCBI_AAS[k], codon);
                k++;
            }
        }
    }
    assert.equal(Object.keys(logic.CODE).length, 64);
});

test('DNA and RNA input give the same translation', () => {
    const fromDna = logic.translate('ATG GCC TTT TAA').map((x) => x.aa).join('');
    const fromRna = logic.translate('augGCCuuuUAA').map((x) => x.aa).join('');
    assert.equal(fromDna, 'MAF*');
    assert.equal(fromRna, fromDna);
    assert.equal(logic.toDna('AUGUAA'), 'ATGTAA');
});

test('translation stops at the first stop codon and ignores an incomplete codon', () => {
    assert.deepEqual(logic.translate('AUGUGAGGG').map((x) => x.aa), ['M', '*']);
    assert.deepEqual(logic.translate('AUGUGAGGG', false).map((x) => x.aa), ['M', '*', 'G']);
    assert.deepEqual(logic.codons('AUGGC'), ['AUG']);
});

test('invalid bases are rejected', () => {
    assert.throws(() => logic.toRna('AUGX'), /Only the bases/);
    assert.throws(() => logic.translateCodon('AU'), /Not a codon/);
});

test('random reading frames start with AUG, end with one stop and are reproducible', () => {
    for (let seed = 1; seed <= 50; seed++) {
        const seq = logic.randomOrf(10, logic.createRandom(seed));
        const protein = logic.translate(seq, false).map((x) => x.aa);
        assert.equal(seq.length, 30);
        assert.equal(protein[0], 'M');
        assert.equal(protein.indexOf('*'), 9);
        assert.equal(logic.randomOrf(10, logic.createRandom(seed)), seq);
    }
});

test('score gives partial credit per codon', () => {
    assert.deepEqual(logic.score(['M', 'A', 'F', '*'], ['M', 'A', 'L', '*'], 10), { correct: 3, total: 4, score: 7.5 });
    assert.deepEqual(logic.score(['M'], [], 10), { correct: 0, total: 1, score: 0 });
});

test('codon table layout follows U, C, A, G order', () => {
    const t = logic.table();
    assert.equal(t[0][0][0].codon, 'UUU');
    assert.equal(t[3][3][3].codon, 'GGG');
    assert.equal(t[2][0][3].aa, 'M');
});
