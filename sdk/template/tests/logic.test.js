// Run with: node --test
const test = require('node:test');
const assert = require('node:assert');
const logic = require('../logic.js');

test('gcContent counts G and C', () => {
    assert.strictEqual(logic.gcContent('GGCC'), 100);
    assert.strictEqual(logic.gcContent('ATGC'), 50);
    assert.strictEqual(logic.gcContent(''), 0);
});

test('randomSequence is reproducible from a seed', () => {
    const a = logic.randomSequence(20, logic.createRandom(42));
    const b = logic.randomSequence(20, logic.createRandom(42));
    assert.strictEqual(a, b);
    assert.match(a, /^[ACGT]{20}$/);
});

test('scoreAnswer gives full marks within tolerance', () => {
    assert.strictEqual(logic.scoreAnswer(48, 50, 2, 10), 10);
    assert.ok(logic.scoreAnswer(30, 50, 2, 10) < 10);
    assert.strictEqual(logic.scoreAnswer(0, 100, 0, 10), 0);
});
