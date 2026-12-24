import './setupEnv.js';
import http from 'node:http';
import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { io as createClientSocket } from 'socket.io-client';
import request from 'supertest';
import app, { createRateLimiter } from '../src/app.js';
import { env } from '../src/config/env.js';
import { errorHandler } from '../src/middleware/errorHandler.js';
import { registerCallSocketHandler } from '../src/sockets/callSocketHandler.js';

const makeId = () => String(new mongoose.Types.ObjectId());

describe('Security Hardening & Socket Isolation', () => {
  const originalClientUrl = process.env.CLIENT_URL;
  const originalNodeEnv = env.nodeEnv;

  afterEach(() => {
    process.env.CLIENT_URL = originalClientUrl;
    env.nodeEnv = originalNodeEnv;
  });

  it('sets Helmet security headers and strict rate-limit headers', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.ok(res.headers['ratelimit-limit']);

    const authRes = await request(app).post('/api/auth/login').send({
      email: 'bad-format',
      password: '123',
    });
    assert.equal(authRes.status, 400);
    assert.equal(authRes.headers['ratelimit-limit'], '20');
  });

  it('enforces 100kb JSON body limit and strips stack traces in production', async () => {
    env.nodeEnv = 'production';
    const oversized = 'a'.repeat(120 * 1024);

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'user@example.com', password: oversized });

    assert.equal(res.status, 413);
    assert.equal(res.body.success, false);
    assert.equal(res.body.stack, undefined);

    const testApp = express();
    testApp.get('/boom', (_req, _res, next) => {
      next(new Error('Sensitive DB host details'));
    });
    testApp.use(errorHandler);

    const errRes = await request(testApp).get('/boom');
    assert.equal(errRes.status, 500);
    assert.equal(errRes.body.message, 'Internal server error');
    assert.equal(errRes.body.stack, undefined);
  });

  it('allows comma-separated CLIENT_URL origins and blocks others', async () => {
    process.env.CLIENT_URL = 'http://localhost:5173, https://mozhify.vercel.app/';

    const localRes = await request(app)
      .get('/api/health')
      .set('Origin', 'http://localhost:5173');
    assert.equal(localRes.status, 200);
    assert.equal(
      localRes.headers['access-control-allow-origin'],
      'http://localhost:5173'
    );

    const vercelRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://mozhify.vercel.app');
    assert.equal(vercelRes.status, 200);
    assert.equal(
      vercelRes.headers['access-control-allow-origin'],
      'https://mozhify.vercel.app'
    );

    const evilRes = await request(app)
      .get('/api/health')
      .set('Origin', 'https://attacker.example.com');
    assert.equal(evilRes.status, 403);
  });

  it('sanitizes MongoDB operator payloads and enforces rate limiter 429', async () => {
    const nosqlRes = await request(app)
      .post('/api/auth/login')
      .send({ email: { $gt: '' }, password: 'password123' });
    assert.equal(nosqlRes.status, 400);

    const limitedApp = express();
    limitedApp.use(createRateLimiter({ windowMs: 60000, limit: 2 }));
    limitedApp.get('/ping', (_req, res) => res.json({ ok: true }));

    assert.equal((await request(limitedApp).get('/ping')).status, 200);
    assert.equal((await request(limitedApp).get('/ping')).status, 200);
    const blocked = await request(limitedApp).get('/ping');
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.success, false);
  });

  it('socket reads userId from verified JWT only and emits ai:suggestion only to speaker', async () => {
    const userA = { _id: makeId(), name: 'Speaker A', proficiencyLevel: 'Beginner', topics: ['Travel'] };
    const userB = { _id: makeId(), name: 'Peer B', proficiencyLevel: 'Intermediate', topics: ['Travel'] };
    const users = new Map([
      [userA._id, userA],
      [userB._id, userB],
    ]);

    const httpServer = http.createServer();
    const io = new Server(httpServer);
    registerCallSocketHandler(io, {
      UserModel: {
        findById: async (id) => users.get(String(id)) || null,
        findByIdAndUpdate: async (id) => users.get(String(id)) || null,
      },
      coachService: {
        analyzeSentence: async () => ({
          hasMistake: true,
          correctedText: 'I went home.',
          naturalVersion: 'I headed home.',
          explanation: 'Use past tense.',
          category: 'grammar',
        }),
        generateAiPartnerReply: async () => null,
      },
    });

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    const url = `http://127.0.0.1:${port}`;

    const tokenA = jwt.sign({ sub: userA._id }, env.jwtSecret);
    const tokenB = jwt.sign({ sub: userB._id }, env.jwtSecret);
    const clientA = createClientSocket(url, { auth: { token: tokenA }, transports: ['websocket'] });
    const clientB = createClientSocket(url, { auth: { token: tokenB }, transports: ['websocket'] });

    try {
      await Promise.all([
        new Promise((r) => clientA.on('connect', r)),
        new Promise((r) => clientB.on('connect', r)),
      ]);

      const matchPromiseA = new Promise((r) => clientA.once('match:found', r));
      const matchPromiseB = new Promise((r) => clientB.once('match:found', r));
      clientA.emit('queue:join', { topic: 'Travel' });
      clientB.emit('queue:join', { topic: 'Travel' });
      const [matchA] = await Promise.all([matchPromiseA, matchPromiseB]);

      let peerReceivedAiSuggestion = false;
      clientB.on('ai:suggestion', () => {
        peerReceivedAiSuggestion = true;
      });

      const speakerSuggestionPromise = new Promise((r) =>
        clientA.once('ai:suggestion', r)
      );
      const peerTranscriptPromise = new Promise((r) =>
        clientB.once('utterance:peer', r)
      );

      clientA.emit('utterance:new', {
        roomId: matchA.roomId,
        speakerId: userB._id, // forged payload field must be ignored
        userId: userB._id,
        text: 'I go home yesterday',
      });

      const [speakerSuggestion, peerUtterance] = await Promise.all([
        speakerSuggestionPromise,
        peerTranscriptPromise,
      ]);

      assert.equal(peerUtterance.speakerId, userA._id);
      assert.equal(speakerSuggestion.aiFeedback.hasMistake, true);
      assert.equal(peerReceivedAiSuggestion, false);
    } finally {
      clientA.disconnect();
      clientB.disconnect();
      await new Promise((resolve) => io.close(resolve));
    }
  });
});
