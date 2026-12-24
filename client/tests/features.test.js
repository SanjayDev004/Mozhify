import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ICEBREAKERS,
  ICEBREAKERS_BY_TOPIC,
  getRandomIcebreaker,
} from '../src/lib/icebreakers.js';
import { computeFluencySummary } from '../src/lib/fluency.js';

test('icebreakers has 12 grouped prompts and shuffles without immediate repeat', () => {
  assert.equal(ALL_ICEBREAKERS.length, 12);
  assert.equal(ICEBREAKERS_BY_TOPIC['Daily Life'].length, 4);
  assert.equal(ICEBREAKERS_BY_TOPIC['Job Interviews'].length, 4);
  assert.equal(ICEBREAKERS_BY_TOPIC['Free Talk'].length, 4);

  const first = ICEBREAKERS_BY_TOPIC['Daily Life'][0];
  for (let i = 0; i < 10; i += 1) {
    const next = getRandomIcebreaker('Daily Life', first);
    assert.notEqual(next, first);
    assert.ok(ICEBREAKERS_BY_TOPIC['Daily Life'].includes(next));
  }
});

test('computeFluencySummary calculates user turns, mistakes, and top focus area', () => {
  const turns = [
    {
      speakerId: 'u1',
      aiFeedback: { hasMistake: true, category: 'grammar' },
    },
    {
      speakerId: 'u2',
      aiFeedback: { hasMistake: true, category: 'vocabulary' },
    },
    {
      speakerId: 'u1',
      aiFeedback: { hasMistake: true, category: 'vocabulary' },
    },
    {
      speakerId: 'u1',
      aiFeedback: { hasMistake: true, category: 'vocabulary' },
    },
    {
      speakerId: 'u1',
      aiFeedback: { hasMistake: false, category: 'none' },
    },
  ];

  const summary = computeFluencySummary(turns, 'u1');
  assert.deepEqual(summary, {
    sentencesSpoken: 4,
    correctionsCaught: 3,
    topFocusArea: 'Vocabulary',
  });
});

test('computeFluencySummary returns Great job! when user has 0 mistakes', () => {
  const turns = [
    {
      speakerId: 'u1',
      aiFeedback: { hasMistake: false, category: 'none' },
    },
  ];

  const summary = computeFluencySummary(turns, 'u1');
  assert.deepEqual(summary, {
    sentencesSpoken: 1,
    correctionsCaught: 0,
    topFocusArea: 'Great job!',
  });
});
