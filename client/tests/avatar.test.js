import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  AI_AVATAR,
  ALLOWED_AVATAR_IDS,
  AVATARS,
  getAvatarById,
} from '../src/lib/avatar.js';

describe('avatar preset registry', () => {
  it('exports 4 male, 4 female, AI_AVATAR, ALLOWED_AVATAR_IDS, and SVG DiceBear URLs', () => {
    assert.equal(AVATARS.length, 8);
    assert.equal(AVATARS.filter((a) => a.category === 'male').length, 4);
    assert.equal(AVATARS.filter((a) => a.category === 'female').length, 4);
    assert.equal(AI_AVATAR.id, 'avatar-ai');
    assert.equal(ALLOWED_AVATAR_IDS.length, 9);

    for (const preset of [...AVATARS, AI_AVATAR]) {
      assert.ok(preset.src.includes('/svg?seed='));
    }
  });

  it('getAvatarById resolves presets and falls back safely to the first avatar', () => {
    assert.equal(getAvatarById('avatar-f3').id, 'avatar-f3');
    assert.equal(getAvatarById('avatar-ai').id, 'avatar-ai');
    assert.equal(getAvatarById(undefined).id, AVATARS[0].id);
    assert.equal(getAvatarById('nonexistent').id, AVATARS[0].id);
  });
});
