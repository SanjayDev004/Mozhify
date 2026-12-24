import './setupEnv.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../src/models/User.js';
import { updateUserStreak } from '../src/services/authService.js';

function createMockUserModel(initialUser) {
  let stored = { ...initialUser };
  return {
    findById: async (id) => (id === stored._id ? { ...stored } : null),
    findByIdAndUpdate: async (id, update) => {
      if (id !== stored._id) return null;
      stored = { ...stored, ...update.$set };
      return { ...stored };
    },
    getStored: () => stored,
  };
}

test('User schema defines streak and speaking minutes defaults', () => {
  const doc = new User({
    name: 'Streak Tester',
    email: 'streak@example.com',
    passwordHash: 'hashed',
  });
  assert.equal(doc.currentStreak, 0);
  assert.equal(doc.longestStreak, 0);
  assert.equal(doc.totalSpeakingMinutes, 0);
  assert.equal(doc.lastPracticeDate, null);
});

test('updateUserStreak starts streak at 1 when lastPracticeDate is null and adds >= 1 min', async () => {
  const mockModel = createMockUserModel({
    _id: 'u1',
    currentStreak: 0,
    longestStreak: 0,
    totalSpeakingMinutes: 0,
    lastPracticeDate: null,
  });

  const now = new Date('2026-04-10T14:00:00.000Z');
  const updated = await updateUserStreak('u1', 20, mockModel, now);

  assert.equal(updated.currentStreak, 1);
  assert.equal(updated.longestStreak, 1);
  assert.equal(updated.totalSpeakingMinutes, 1);
  assert.equal(updated.lastPracticeDate.toISOString(), now.toISOString());
});

test('updateUserStreak increments streak when lastPracticeDate was yesterday UTC', async () => {
  const mockModel = createMockUserModel({
    _id: 'u1',
    currentStreak: 3,
    longestStreak: 3,
    totalSpeakingMinutes: 12,
    lastPracticeDate: new Date('2026-04-09T23:30:00.000Z'),
  });

  const now = new Date('2026-04-10T01:00:00.000Z');
  const updated = await updateUserStreak('u1', 180, mockModel, now);

  assert.equal(updated.currentStreak, 4);
  assert.equal(updated.longestStreak, 4);
  assert.equal(updated.totalSpeakingMinutes, 15);
});

test('updateUserStreak keeps currentStreak unchanged when already practiced today UTC', async () => {
  const mockModel = createMockUserModel({
    _id: 'u1',
    currentStreak: 4,
    longestStreak: 6,
    totalSpeakingMinutes: 15,
    lastPracticeDate: new Date('2026-04-10T08:00:00.000Z'),
  });

  const now = new Date('2026-04-10T20:00:00.000Z');
  const updated = await updateUserStreak('u1', 120, mockModel, now);

  assert.equal(updated.currentStreak, 4);
  assert.equal(updated.longestStreak, 6);
  assert.equal(updated.totalSpeakingMinutes, 17);
});

test('updateUserStreak resets currentStreak to 1 when lastPracticeDate is older than yesterday', async () => {
  const mockModel = createMockUserModel({
    _id: 'u1',
    currentStreak: 5,
    longestStreak: 5,
    totalSpeakingMinutes: 30,
    lastPracticeDate: new Date('2026-04-07T12:00:00.000Z'),
  });

  const now = new Date('2026-04-10T12:00:00.000Z');
  const updated = await updateUserStreak('u1', 90, mockModel, now);

  assert.equal(updated.currentStreak, 1);
  assert.equal(updated.longestStreak, 5);
  assert.equal(updated.totalSpeakingMinutes, 32);
});
