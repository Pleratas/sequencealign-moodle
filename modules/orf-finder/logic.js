/**
 * Open reading frame (ORF) search and grading.
 *
 * Definitions used by the module (shown to students as well):
 *   - an ORF starts with ATG and ends with the first in-frame stop codon
 *     (TAA, TAG or TGA); the stop codon belongs to the ORF;
 *   - an ATG inside an ORF does not start another ORF, so every ORF is the
 *     longest one ending at its stop codon (as in NCBI ORFfinder);
 *   - a reading frame that reaches the end of the sequence without a stop
 *     codon is not counted;
 *   - the ORF must have at least minCodons codons before the stop codon;
 *   - frames +1, +2, +3 are read on the given strand, frames -1, -2, -3 on its
 *     reverse complement, all 5' -> 3'.
 * Positions are 0-based indices in the strand that is read (start inclusive,
 * end exclusive, the stop codon included).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.OrfLogic = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var START = 'ATG';
    var STOPS = ['TAA', 'TAG', 'TGA'];
    var COMPLEMENT = { A: 'T', T: 'A', G: 'C', C: 'G' };

    function normalise(sequence) {
        var seq = String(sequence).toUpperCase().replace(/[\s0-9]/g, '').replace(/U/g, 'T');
        if (!/^[ACGT]*$/.test(seq)) {
            throw new Error('Only the bases A, C, G, T and U are allowed.');
        }
        return seq;
    }

    function reverseComplement(seq) {
        return seq.split('').reverse().map(function (b) { return COMPLEMENT[b]; }).join('');
    }

    function isStop(codon) {
        return STOPS.indexOf(codon) !== -1;
    }

    /** The strand read by a frame: the sequence itself for +1..+3, the reverse complement for -1..-3. */
    function strandOf(seq, frame) {
        return frame > 0 ? seq : reverseComplement(seq);
    }

    /** Codons of one frame: [{index, start, codon}], an incomplete codon at the end is left out. */
    function frameCodons(seq, frame) {
        var strand = strandOf(seq, frame);
        var codons = [];
        for (var pos = Math.abs(frame) - 1, k = 0; pos + 3 <= strand.length; pos += 3, k++) {
            codons.push({ index: k, start: pos, codon: strand.slice(pos, pos + 3) });
        }
        return codons;
    }

    /** ORFs of one frame by a single left-to-right scan. */
    function findInFrame(seq, frame, minCodons) {
        var orfs = [];
        var open = null;
        frameCodons(seq, frame).forEach(function (c) {
            if (open === null && c.codon === START) {
                open = c;
            } else if (open !== null && isStop(c.codon)) {
                var length = c.index - open.index;
                if (length >= minCodons) {
                    orfs.push({ frame: frame, startCodon: open.index, stopCodon: c.index, start: open.start,
                        end: c.start + 3, codons: length });
                }
                open = null;
            }
        });
        return orfs;
    }

    /** All ORFs in the requested frames (frames: array such as [1, 2, 3] or [1, 2, 3, -1, -2, -3]). */
    function findOrfs(sequence, frames, minCodons) {
        var seq = normalise(sequence);
        var result = [];
        frames.forEach(function (frame) {
            result = result.concat(findInFrame(seq, frame, minCodons || 1));
        });
        return result;
    }

    function framesFor(setting) {
        return setting === 'forward' ? [1, 2, 3] : [1, 2, 3, -1, -2, -3];
    }

    function sameOrf(a, b) {
        return a.frame === b.frame && a.startCodon === b.startCodon && a.stopCodon === b.stopCodon;
    }

    /**
     * Grades the student's marks ({frame, startCodon, stopCodon}) with the F1
     * measure, the usual way gene predictions are evaluated: the harmonic mean
     * of precision (correct marks / all marks) and recall (correct marks / all
     * ORFs), F1 = 2 * correct / (marks + ORFs). Missing ORFs and wrong marks
     * both lower the score, so marking everything does not pay off.
     */
    function grade(orfs, marks, maxScore) {
        var correct = 0, wrong = 0;
        var results = marks.map(function (mark) {
            var ok = orfs.some(function (orf) { return sameOrf(orf, mark); });
            if (ok) {
                correct++;
            } else {
                wrong++;
            }
            return { mark: mark, correct: ok };
        });
        var missed = orfs.filter(function (orf) {
            return !marks.some(function (mark) { return sameOrf(orf, mark); });
        });
        var denominator = marks.length + orfs.length;
        var points = denominator ? 2 * correct / denominator * maxScore : maxScore;
        return { marks: results, missed: missed, correct: correct, wrong: wrong, total: orfs.length,
            score: Math.round(points * 100) / 100 };
    }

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

    function randomBases(length, random) {
        var seq = '';
        for (var i = 0; i < length; i++) {
            seq += 'ACGT'[Math.floor(random() * 4)];
        }
        return seq;
    }

    function senseCodon(random) {
        var codon;
        do {
            codon = randomBases(3, random);
        } while (isStop(codon) || codon === START);
        return codon;
    }

    /**
     * Random sequence with one to three planted ORFs on random frames. The
     * answer is always computed by findOrfs, so ORFs that appear by chance in
     * the background count as well; the task is regenerated until it has at
     * least one ORF.
     */
    function randomTask(length, frames, minCodons, random) {
        for (var attempt = 0; attempt < 50; attempt++) {
            var seq = randomBases(length, random).split('');
            var planted = 1 + Math.floor(random() * 3);
            for (var p = 0; p < planted; p++) {
                var codons = minCodons + Math.floor(random() * 4);
                var orf = START;
                for (var k = 0; k < codons - 1; k++) {
                    orf += senseCodon(random);
                }
                orf += STOPS[Math.floor(random() * 3)];
                if (orf.length > length) {
                    continue;
                }
                var frame = frames[Math.floor(random() * frames.length)];
                var at = Math.floor(random() * (length - orf.length + 1));
                var piece = frame > 0 ? orf : reverseComplement(orf);
                for (var i = 0; i < piece.length; i++) {
                    seq[at + i] = piece[i];
                }
            }
            var result = seq.join('');
            if (findOrfs(result, frames, minCodons).length > 0) {
                return result;
            }
        }
        return START + 'GCTGCTGCTTAA';
    }

    return {
        START: START,
        STOPS: STOPS,
        normalise: normalise,
        reverseComplement: reverseComplement,
        isStop: isStop,
        strandOf: strandOf,
        frameCodons: frameCodons,
        findOrfs: findOrfs,
        framesFor: framesFor,
        grade: grade,
        createRandom: createRandom,
        randomTask: randomTask
    };
});
