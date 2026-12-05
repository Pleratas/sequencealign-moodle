/**
 * Pure logic of the module (no DOM access), so it can be unit-tested with
 * Node.js (node --test) and reused by the user interface in game.js.
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.ModuleLogic = factory();
    }
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    /** Deterministic pseudo-random generator (mulberry32) so tasks can be reproduced from a seed. */
    function createRandom(seed) {
        var state = seed >>> 0;
        return function () {
            state = (state + 0x6D2B79F5) >>> 0;
            var t = state;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function randomSequence(length, random) {
        var bases = 'ACGT';
        var result = '';
        for (var i = 0; i < length; i++) {
            result += bases.charAt(Math.floor(random() * 4));
        }
        return result;
    }

    function gcContent(sequence) {
        if (!sequence.length) {
            return 0;
        }
        var gc = sequence.replace(/[^GC]/gi, '').length;
        return (gc / sequence.length) * 100;
    }

    /** Score from 0 to maxScore: full marks within the tolerance, linear decrease after it. */
    function scoreAnswer(answer, correct, tolerance, maxScore) {
        var error = Math.abs(answer - correct);
        if (error <= tolerance) {
            return maxScore;
        }
        return Math.max(0, maxScore * (1 - (error - tolerance) / 50));
    }

    return {
        createRandom: createRandom,
        randomSequence: randomSequence,
        gcContent: gcContent,
        scoreAnswer: scoreAnswer
    };
});
