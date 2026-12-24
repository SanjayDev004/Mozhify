import './setupEnv.js';
import assert from 'node:assert/strict';
import { afterEach, describe, it, mock } from 'node:test';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app.js';
import CallSession from '../src/models/CallSession.js';
import PeerReview from '../src/models/PeerReview.js';
import User from '../src/models/User.js';

const makeObjectId = () => new mongoose.Types.ObjectId();

const makeUserDoc = (overrides = {}) => {
  const _id = overrides._id || makeObjectId();
  const base = {
    _id,
    name: 'Test Learner',
    email: 'learner@example.com',
    nativeLanguage: 'Hindi',
    proficiencyLevel: 'Intermediate',
    topics: ['Daily Life'],
    ratingAvg: 0,
    ratingCount: 0,
    ...overrides,
  };
  return {
    ...base,
    toJSON() {
      const copy = { ...base };
      delete copy.passwordHash;
      return copy;
    },
  };
};

describe('Backend REST API Endpoints', () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it('GET /api/health returns 200 and applies CLIENT_URL CORS rules', async () => {
    const allowedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.body.status, 'ok');
    assert.equal(
      allowedRes.headers['access-control-allow-origin'],
      'http://localhost:5173'
    );

    const blockedRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://untrusted.example.com');
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.body.success, false);
  });

  it('POST /api/auth/register hashes password and returns JWT', async () => {
    mock.method(User, 'findOne', async () => null);
    let savedPasswordHash = '';
    mock.method(User, 'create', async (payload) => {
      savedPasswordHash = payload.passwordHash;
      return makeUserDoc({
        name: payload.name,
        email: payload.email,
        nativeLanguage: payload.nativeLanguage,
        proficiencyLevel: payload.proficiencyLevel,
        topics: payload.topics,
      });
    });

    const res = await request(app).post('/api/auth/register').send({
      name: 'Priya',
      email: 'Priya@Example.com',
      password: 'password123',
      nativeLanguage: 'Tamil',
      proficiencyLevel: 'Beginner',
      topics: ['Travel'],
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'priya@example.com');
    assert.equal(res.body.user.passwordHash, undefined);
    assert.ok(savedPasswordHash.startsWith('$2'));
    assert.equal(await bcrypt.compare('password123', savedPasswordHash), true);
  });

  it('POST /api/auth/login verifies password and rejects wrong password', async () => {
    const passwordHash = await bcrypt.hash('secret123', 4);
    const userDoc = makeUserDoc({ passwordHash });

    mock.method(User, 'findOne', () => ({
      select: async () => userDoc,
    }));

    const okRes = await request(app).post('/api/auth/login').send({
      email: 'learner@example.com',
      password: 'secret123',
    });
    assert.equal(okRes.status, 200);
    assert.ok(okRes.body.token);
    assert.equal(okRes.body.user.passwordHash, undefined);

    const badRes = await request(app).post('/api/auth/login').send({
      email: 'learner@example.com',
      password: 'wrong-password',
    });
    assert.equal(badRes.status, 401);
  });

  it('GET /api/auth/me and PATCH /api/users/profile enforce auth and allowlist', async () => {
    const user = makeUserDoc();
    const token = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET);

    const unauthRes = await request(app).get('/api/auth/me');
    assert.equal(unauthRes.status, 401);

    mock.method(User, 'findById', async () => user);
    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.user.email, user.email);

    const rejectedMassAssign = await request(app)
      .patch('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ ratingAvg: 5 });
    assert.equal(rejectedMassAssign.status, 400);

    const invalidAvatarRes = await request(app)
      .patch('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({ avatar: 'avatar-999' });
    assert.equal(invalidAvatarRes.status, 400);

    mock.method(User, 'findByIdAndUpdate', async (_id, update) =>
      makeUserDoc({ ...user, ...update.$set })
    );
    const updatedRes = await request(app)
      .patch('/api/users/profile')
      .set('Authorization', `Bearer ${token}`)
      .send({
        name: 'Updated Name',
        proficiencyLevel: 'Fluent',
        avatar: 'avatar-f2',
        topics: ['Career', 'Tech'],
      });
    assert.equal(updatedRes.status, 200);
    assert.equal(updatedRes.body.user.name, 'Updated Name');
    assert.equal(updatedRes.body.user.proficiencyLevel, 'Fluent');
    assert.equal(updatedRes.body.user.avatar, 'avatar-f2');
  });

  it('POST /api/reviews allows optional sessionId, validates participants when provided, and recalculates rating', async () => {
    const reviewer = makeUserDoc();
    const reviewee = makeUserDoc({ email: 'peer@example.com' });
    const sessionId = makeObjectId();
    const token = jwt.sign(
      { sub: String(reviewer._id) },
      process.env.JWT_SECRET
    );

    mock.method(User, 'findById', async (id) =>
      String(id) === String(reviewee._id) ? reviewee : reviewer
    );
    mock.method(CallSession, 'findById', async () => ({
      _id: sessionId,
      participants: [reviewer._id, reviewee._id],
    }));
    mock.method(PeerReview, 'findOne', async () => null);
    mock.method(PeerReview, 'create', async (payload) => ({
      _id: makeObjectId(),
      ...payload,
    }));
    mock.method(PeerReview, 'aggregate', async () => [
      { _id: reviewee._id, ratingAvg: 4.5, ratingCount: 2 },
    ]);

    let updatedRatingPayload = null;
    mock.method(User, 'findByIdAndUpdate', async (_id, update) => {
      updatedRatingPayload = update.$set;
      return { ...reviewee, ...update.$set };
    });

    const selfReviewRes = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        sessionId: String(sessionId),
        revieweeId: String(reviewer._id),
        stars: 5,
      });
    assert.equal(selfReviewRes.status, 400);

    const unsavedSessionReviewRes = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        revieweeId: String(reviewee._id),
        stars: 4,
        tags: ['Friendly'],
      });
    assert.equal(unsavedSessionReviewRes.status, 201);

    const res = await request(app)
      .post('/api/reviews')
      .set('Authorization', `Bearer ${token}`)
      .send({
        sessionId: String(sessionId),
        revieweeId: String(reviewee._id),
        stars: 5,
        tags: ['Helpful', 'Patient'],
        comment: 'Great conversation practice!',
      });

    assert.equal(res.status, 201);
    assert.deepEqual(res.body.revieweeRating, {
      ratingAvg: 4.5,
      ratingCount: 2,
    });
    assert.deepEqual(updatedRatingPayload, {
      ratingAvg: 4.5,
      ratingCount: 2,
    });
  });

  it('POST /api/sessions validates non-empty turns and saves a CallSession', async () => {
    const user = makeUserDoc();
    const partner = makeUserDoc({ email: 'partner@example.com' });
    const token = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET);

    mock.method(User, 'findById', async () => user);

    const emptyRes = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        topic: 'Travel',
        mode: 'ai-demo',
        durationSec: 45,
        turns: [],
      });
    assert.equal(emptyRes.status, 400);

    const createdId = makeObjectId();
    mock.method(CallSession, 'create', async (payload) => ({
      _id: createdId,
      ...payload,
    }));

    const okRes = await request(app)
      .post('/api/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        topic: 'Travel',
        mode: 'random-peer',
        durationSec: 120,
        partnerId: String(partner._id),
        turns: [
          {
            turnIndex: 0,
            speakerId: String(user._id),
            originalText: 'I go home yesterday',
            timestampSec: 10,
            aiFeedback: {
              hasMistake: true,
              correctedText: 'I went home yesterday.',
              explanation: 'Use past tense went.',
              category: 'grammar',
            },
          },
        ],
      });

    assert.equal(okRes.status, 201);
    assert.equal(okRes.body.sessionId, String(createdId));
    assert.equal(okRes.body.session.turns.length, 1);
  });

  it('GET /api/sessions/history returns paginated sessions and GET /api/sessions/:id returns transcript + user AI suggestions', async () => {
    const user = makeUserDoc();
    const peer = makeUserDoc({ email: 'peer@example.com' });
    const sessionId = makeObjectId();
    const token = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET);

    mock.method(User, 'findById', async () => user);

    const sessionList = [
      {
        _id: sessionId,
        participants: [user, peer],
        topic: 'Travel',
        mode: 'random-peer',
        durationSec: 240,
        turns: [
          { speakerId: user._id, aiFeedback: { hasMistake: true } },
          { speakerId: peer._id, aiFeedback: { hasMistake: true } },
        ],
      },
    ];

    let capturedFilter = null;
    mock.method(CallSession, 'find', (filter) => {
      capturedFilter = filter;
      return {
        sort: () => ({
          skip: () => ({
            limit: () => ({
              select: () => ({
                populate: () => ({
                  lean: async () => sessionList,
                }),
              }),
            }),
          }),
        }),
      };
    });
    mock.method(CallSession, 'countDocuments', async () => 3);

    const historyRes = await request(app)
      .get('/api/sessions/history?page=1&limit=1')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(historyRes.status, 200);
    assert.deepEqual(capturedFilter['turns.0'], { $exists: true });
    assert.equal(historyRes.body.sessions.length, 1);
    assert.equal(historyRes.body.sessions[0].turnCount, 2);
    assert.equal(historyRes.body.sessions[0].mistakeCount, 1);
    assert.equal(historyRes.body.sessions[0].turns, undefined);
    assert.deepEqual(historyRes.body.pagination, {
      page: 1,
      limit: 1,
      total: 3,
      totalPages: 3,
      hasNextPage: true,
      hasPrevPage: false,
    });

    const fullSession = {
      _id: sessionId,
      participants: [user, peer],
      topic: 'Travel',
      mode: 'random-peer',
      turns: [
        {
          turnIndex: 0,
          speakerId: user._id,
          originalText: 'I go to Paris last year.',
          timestampSec: 10,
          aiFeedback: {
            hasMistake: true,
            correctedText: 'I went to Paris last year.',
            explanation: 'Use past simple "went".',
            category: 'verb-tense',
          },
        },
        {
          turnIndex: 1,
          speakerId: peer._id,
          originalText: 'That sounds funs!',
          timestampSec: 18,
          aiFeedback: {
            hasMistake: true,
            correctedText: 'That sounds fun!',
            explanation: '"Fun" is uncountable here.',
            category: 'word-form',
          },
        },
      ],
    };

    mock.method(CallSession, 'findById', () => ({
      populate: () => ({
        lean: async () => fullSession,
      }),
    }));

    const detailRes = await request(app)
      .get(`/api/sessions/${sessionId}`)
      .set('Authorization', `Bearer ${token}`);

    assert.equal(detailRes.status, 200);
    assert.equal(detailRes.body.session.turns.length, 2);
    assert.equal(detailRes.body.aiSuggestions.length, 1);
    assert.equal(
      detailRes.body.aiSuggestions[0].correctedText,
      'I went to Paris last year.'
    );
  });

  it('Unknown routes return 404 via centralized error handler', async () => {
    const res = await request(app).get('/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });
});
