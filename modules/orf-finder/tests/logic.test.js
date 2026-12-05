// Run with: node --test
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const logic = require('../logic.js');

const ALL = [1, 2, 3, -1, -2, -3];

/**
 * Independent definition by brute force: for every ATG, find the first
 * in-frame stop; keep it unless an earlier in-frame ATG reaches the same stop
 * (then this ATG is nested). Written without the frame scan of logic.js.
 */
function bruteForce(seq, frames, minCodons) {
    const found = [];
    for (const frame of frames) {
        const strand = frame > 0 ? seq : logic.reverseComplement(seq);
        const offset = Math.abs(frame) - 1;
        const firstStop = (p) => {
            for (let q = p + 3; q + 3 <= strand.length; q += 3) {
                if (['TAA', 'TAG', 'TGA'].includes(strand.slice(q, q + 3))) return q;
            }
            return -1;
        };
        for (let p = offset; p + 3 <= strand.length; p += 3) {
            if (strand.slice(p, p + 3) !== 'ATG') continue;
            const q = firstStop(p);
            if (q < 0) continue;
            let nested = false;
            for (let r = offset; r < p; r += 3) {
                if (strand.slice(r, r + 3) === 'ATG' && firstStop(r) === q) nested = true;
            }
            if (!nested && (q - p) / 3 >= minCodons) {
                found.push({ frame, startCodon: (p - offset) / 3, stopCodon: (q - offset) / 3 });
            }
        }
    }
    return found;
}

const key = (o) => `${o.frame}:${o.startCodon}-${o.stopCodon}`;

test('hand-checked example on the forward strand', () => {
    // Frame +1: ATG AAA TGA (2 codons). Frame +2: TGA AAT GAC ATG CCC TAA (ATG at codon 3). Frame +3: no stop after ATG.
    const orfs = logic.findOrfs('ATGAAATGACATGCCCTAAG', [1, 2, 3], 1);
    assert.deepEqual(orfs.map(key).sort(), ['1:0-2', '2:3-5']);
});

test('nested ATG does not start a second ORF', () => {
    const orfs = logic.findOrfs('ATGATGAAATAA', [1], 1);
    assert.equal(orfs.length, 1);
    assert.equal(orfs[0].start, 0);
    assert.equal(orfs[0].end, 12);
    assert.equal(orfs[0].codons, 3);
});

test('a frame without a stop codon gives no ORF', () => {
    assert.deepEqual(logic.findOrfs('ATGAAACCCGGG', [1], 1), []);
});

test('reverse frames are read on the reverse complement', () => {
    // Reverse complement of TTACATCAT is ATGATGTAA.
    assert.equal(logic.reverseComplement('TTACATCAT'), 'ATGATGTAA');
    const orfs = logic.findOrfs('TTACATCAT', [-1], 1);
    assert.deepEqual(orfs.map(key), ['-1:0-2']);
    assert.deepEqual(logic.findOrfs('TTACATCAT', [1, 2, 3], 1), []);
});

test('minimum length filters short ORFs', () => {
    assert.equal(logic.findOrfs('ATGTAA', [1], 1).length, 1);
    assert.equal(logic.findOrfs('ATGTAA', [1], 2).length, 0);
});

test('RNA input and lower case are accepted', () => {
    assert.equal(logic.findOrfs('augaaauga', [1], 1).length, 1);
    assert.throws(() => logic.findOrfs('ATGXTAA', [1], 1), /Only the bases/);
});

test('frame scan agrees with the brute-force definition on random sequences', () => {
    const random = logic.createRandom(42);
    for (let n = 0; n < 500; n++) {
        let seq = '';
        const length = 10 + Math.floor(random() * 80);
        for (let i = 0; i < length; i++) seq += 'ACGT'[Math.floor(random() * 4)];
        const minCodons = 1 + Math.floor(random() * 4);
        const fast = logic.findOrfs(seq, ALL, minCodons).map(key).sort();
        const slow = bruteForce(seq, ALL, minCodons).map(key).sort();
        assert.deepEqual(fast, slow, seq);
    }
});

test('random tasks are reproducible and always contain an ORF', () => {
    for (let seed = 1; seed <= 100; seed++) {
        const seq = logic.randomTask(60, ALL, 4, logic.createRandom(seed));
        assert.equal(seq.length, 60);
        assert.ok(logic.findOrfs(seq, ALL, 4).length > 0, seq);
        assert.equal(logic.randomTask(60, ALL, 4, logic.createRandom(seed)), seq);
    }
});

test('grading uses F1 = 2 * correct / (marks + ORFs) and lists missed ORFs', () => {
    const orfs = [{ frame: 1, startCodon: 0, stopCodon: 4 }, { frame: -2, startCodon: 3, stopCodon: 9 }];
    const wrong = { frame: 2, startCodon: 1, stopCodon: 3 };
    assert.equal(logic.grade(orfs, orfs, 10).score, 10);
    const half = logic.grade(orfs, [orfs[0]], 10);          // precision 1, recall 1/2
    assert.equal(half.score, 6.67);
    assert.equal(half.missed.length, 1);
    const noisy = logic.grade(orfs, [orfs[0], wrong], 10);  // precision 1/2, recall 1/2
    assert.equal(noisy.score, 5);
    assert.equal(noisy.wrong, 1);
    assert.equal(logic.grade(orfs, [], 10).score, 0);
    assert.equal(logic.grade(orfs, [orfs[0], orfs[1], wrong, wrong], 10).score, 6.67);
    assert.equal(logic.grade([], [], 10).score, 10);         // no ORF and nothing marked
    assert.equal(logic.grade([], [wrong], 10).score, 0);
});
