/**
 * Translation of an mRNA reading frame with the standard genetic code
 * (NCBI translation table 1).
 *
 * The table below is written per amino acid, the way it is usually taught;
 * tests/logic.test.js checks it against the compact NCBI representation.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.CodonLogic = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var STOP = '*';
    var BASES = ['U', 'C', 'A', 'G'];

    /** One-letter code, three-letter code and codons of every amino acid. */
    var AMINO_ACIDS = [
        ['A', 'Ala', 'Alanine', 'GCU GCC GCA GCG'],
        ['R', 'Arg', 'Arginine', 'CGU CGC CGA CGG AGA AGG'],
        ['N', 'Asn', 'Asparagine', 'AAU AAC'],
        ['D', 'Asp', 'Aspartic acid', 'GAU GAC'],
        ['C', 'Cys', 'Cysteine', 'UGU UGC'],
        ['Q', 'Gln', 'Glutamine', 'CAA CAG'],
        ['E', 'Glu', 'Glutamic acid', 'GAA GAG'],
        ['G', 'Gly', 'Glycine', 'GGU GGC GGA GGG'],
        ['H', 'His', 'Histidine', 'CAU CAC'],
        ['I', 'Ile', 'Isoleucine', 'AUU AUC AUA'],
        ['L', 'Leu', 'Leucine', 'UUA UUG CUU CUC CUA CUG'],
        ['K', 'Lys', 'Lysine', 'AAA AAG'],
        ['M', 'Met', 'Methionine', 'AUG'],
        ['F', 'Phe', 'Phenylalanine', 'UUU UUC'],
        ['P', 'Pro', 'Proline', 'CCU CCC CCA CCG'],
        ['S', 'Ser', 'Serine', 'UCU UCC UCA UCG AGU AGC'],
        ['T', 'Thr', 'Threonine', 'ACU ACC ACA ACG'],
        ['W', 'Trp', 'Tryptophan', 'UGG'],
        ['Y', 'Tyr', 'Tyrosine', 'UAU UAC'],
        ['V', 'Val', 'Valine', 'GUU GUC GUA GUG'],
        [STOP, 'Stop', 'Stop codon', 'UAA UAG UGA']
    ];

    var CODE = {};
    var INFO = {};
    AMINO_ACIDS.forEach(function (row) {
        INFO[row[0]] = { one: row[0], three: row[1], name: row[2] };
        row[3].split(' ').forEach(function (codon) {
            CODE[codon] = row[0];
        });
    });

    /** Upper-case RNA: T becomes U, whitespace and digits (as in FASTA or GenBank text) are dropped. */
    function toRna(sequence) {
        var seq = String(sequence).toUpperCase().replace(/[\s0-9]/g, '').replace(/T/g, 'U');
        if (!/^[ACGU]*$/.test(seq)) {
            throw new Error('Only the bases A, C, G, T and U are allowed.');
        }
        return seq;
    }

    function toDna(rna) {
        return rna.replace(/U/g, 'T');
    }

    /** Codons of the first reading frame; an incomplete codon at the end is ignored. */
    function codons(sequence) {
        var rna = toRna(sequence);
        var result = [];
        for (var i = 0; i + 3 <= rna.length; i += 3) {
            result.push(rna.slice(i, i + 3));
        }
        return result;
    }

    function translateCodon(codon) {
        var aa = CODE[toRna(codon)];
        if (!aa) {
            throw new Error('Not a codon: ' + codon);
        }
        return aa;
    }

    /**
     * Translation from the first base. With stopAtStop (the default) the
     * reading frame ends with the first stop codon, which is included as '*'.
     */
    function translate(sequence, stopAtStop) {
        var result = [];
        var list = codons(sequence);
        for (var i = 0; i < list.length; i++) {
            var aa = CODE[list[i]];
            result.push({ codon: list[i], aa: aa });
            if (aa === STOP && stopAtStop !== false) {
                break;
            }
        }
        return result;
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

    /** AUG, then (count - 2) random sense codons, then a stop codon. */
    function randomOrf(count, random) {
        var sense = Object.keys(CODE).filter(function (c) {
            return CODE[c] !== STOP && c !== 'AUG';
        }).sort();
        var stops = ['UAA', 'UAG', 'UGA'];
        var parts = ['AUG'];
        for (var i = 0; i < count - 2; i++) {
            parts.push(sense[Math.floor(random() * sense.length)]);
        }
        parts.push(stops[Math.floor(random() * stops.length)]);
        return parts.join('');
    }

    /** Points for the answers: each correctly translated codon is worth maxScore / codons. */
    function score(expected, answers, maxScore) {
        var correct = 0;
        expected.forEach(function (aa, i) {
            if (answers[i] === aa) {
                correct++;
            }
        });
        var points = expected.length ? Math.round(correct / expected.length * maxScore * 100) / 100 : 0;
        return { correct: correct, total: expected.length, score: points };
    }

    /** The classic 4 x 4 codon table: rows by first base, columns by second base. */
    function table() {
        return BASES.map(function (first) {
            return BASES.map(function (second) {
                return BASES.map(function (third) {
                    var codon = first + second + third;
                    return { codon: codon, aa: CODE[codon] };
                });
            });
        });
    }

    return {
        STOP: STOP,
        BASES: BASES,
        CODE: CODE,
        INFO: INFO,
        AMINO_ACIDS: AMINO_ACIDS.map(function (row) { return row[0]; }),
        toRna: toRna,
        toDna: toDna,
        codons: codons,
        translateCodon: translateCodon,
        translate: translate,
        createRandom: createRandom,
        randomOrf: randomOrf,
        score: score,
        table: table
    };
});
