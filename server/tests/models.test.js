import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import mongoose from 'mongoose';
import CallSession, { CALL_MODES } from '../src/models/CallSession.js';
import PeerReview from '../src/models/PeerReview.js';
import User, {
  ALLOWED_AVATAR_IDS,
  PROFICIENCY_LEVELS,
} from '../src/models/User.js';

describe('Mongoose Models & Indexes', () => {
  it('User model matches spec fields and strips passwordHash on JSON serialization', () => {
    assert.deepEqual(PROFICIENCY_LEVELS, ['Beginner', 'Intermediate', 'Fluent']);
    assert.equal(User.schema.path('passwordHash').options.select, false);

    const user = new User({
      name: 'Asha',
      email: 'ASHA@Example.com',
      passwordHash: '$2a$10$hashedvalue',
      nativeLanguage: 'Tamil',
      proficiencyLevel: 'Intermediate',
      topics: ['Travel', 'Travel', 'Tech'],
    });

    const err = user.validateSync();
    assert.equal(err, undefined);

    const json = user.toJSON();
    assert.equal(json.email, 'asha@example.com');
    assert.deepEqual(json.topics, ['Travel', 'Tech']);
    assert.equal(json.passwordHash, undefined);
    assert.equal(json.avatar, 'avatar-m1');
    assert.equal(json.ratingAvg, 0);
    assert.equal(json.ratingCount, 0);

    assert.ok(ALLOWED_AVATAR_IDS.includes('avatar-f4'));
    const invalidAvatarUser = new User({
      name: 'Asha',
      email: 'asha2@example.com',
      passwordHash: '$2a$10$hashedvalue',
      avatar: 'avatar-invalid',
    });
    assert.ok(invalidAvatarUser.validateSync()?.errors?.avatar);
  });

  it('CallSession model defines turns schema and compound index (participants, createdAt)', () => {
    assert.deepEqual(CALL_MODES, ['random-peer', 'ai-demo']);

    const indexes = CallSession.schema.indexes();
    const hasParticipantsCreatedAtIndex = indexes.some(
      ([fields]) => fields.participants === 1 && fields.createdAt === -1
    );
    assert.equal(hasParticipantsCreatedAtIndex, true);

    const userId = new mongoose.Types.ObjectId();
    const session = new CallSession({
      participants: [userId],
      topic: 'Job Interview',
      mode: 'ai-demo',
      durationSec: 180,
      turns: [
        {
          turnIndex: 0,
          speakerId: userId,
          originalText: 'I am go to office yesterday.',
          timestampSec: 12,
          aiFeedback: {
            hasMistake: true,
            correctedText: 'I went to the office yesterday.',
            explanation: 'Use past tense "went" for yesterday.',
            category: 'verb-tense',
          },
        },
      ],
    });

    const err = session.validateSync();
    assert.equal(err, undefined);
    assert.equal(session.turns[0].aiFeedback.hasMistake, true);
  });

  it('PeerReview model allows optional sessionId, enforces 1-5 integer stars, and defines partial unique index', () => {
    const indexes = PeerReview.schema.indexes();
    const hasUniqueIndex = indexes.some(
      ([fields, options]) =>
        fields.sessionId === 1 &&
        fields.reviewerId === 1 &&
        fields.revieweeId === 1 &&
        options?.unique === true &&
        Boolean(options?.partialFilterExpression)
    );
    assert.equal(hasUniqueIndex, true);

    const reviewWithoutSession = new PeerReview({
      reviewerId: new mongoose.Types.ObjectId(),
      revieweeId: new mongoose.Types.ObjectId(),
      stars: 5,
      tags: ['Friendly'],
    });
    assert.equal(reviewWithoutSession.validateSync(), undefined);

    const invalidReview = new PeerReview({
      sessionId: new mongoose.Types.ObjectId(),
      reviewerId: new mongoose.Types.ObjectId(),
      revieweeId: new mongoose.Types.ObjectId(),
      stars: 4.5,
    });
    const validationError = invalidReview.validateSync();
    assert.ok(validationError?.errors?.stars);
  });
});
