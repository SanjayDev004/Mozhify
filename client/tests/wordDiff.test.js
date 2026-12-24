import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeWordDiff } from '../src/lib/wordDiff.js';

describe('computeWordDiff', () => {
  it('ignores STT casing and trailing punctuation while highlighting tense error', () => {
    const ops = computeWordDiff('i go yesterday', 'I went yesterday.');

    assert.deepEqual(ops, [
      { type: 'same', original: 'i', improved: 'I' },
      { type: 'removed', original: 'go' },
      { type: 'added', improved: 'went' },
      { type: 'same', original: 'yesterday', improved: 'yesterday.' },
    ]);
  });

  it('highlights missing prepositions cleanly', () => {
    const ops = computeWordDiff('focus my stack', 'focus on my stack');

    assert.deepEqual(ops, [
      { type: 'same', original: 'focus', improved: 'focus' },
      { type: 'added', improved: 'on' },
      { type: 'same', original: 'my', improved: 'my' },
      { type: 'same', original: 'stack', improved: 'stack' },
    ]);
  });

  it('orders removed tokens before added tokens for multi-word fixes', () => {
    const ops = computeWordDiff(
      'I go a study home',
      "I'm going home to study"
    );

    const types = ops.map((op) => op.type);
    const firstAdded = types.indexOf('added');
    const firstRemoved = types.indexOf('removed');
    assert.ok(firstRemoved !== -1 && firstAdded !== -1);
    assert.ok(firstRemoved < firstAdded);
  });
});
