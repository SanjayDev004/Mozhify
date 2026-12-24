import './setupEnv.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { io as createClient } from 'socket.io-client';
import { registerCallSocketHandler } from '../src/sockets/callSocketHandler.js';

const onceEvent = (socket, event) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event "${event}"`));
    }, 4000);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

const connectClient = (url, token) =>
  new Promise((resolve, reject) => {
    const client = createClient(url, {
      auth: token ? { token } : undefined,
      transports: ['websocket'],
      reconnection: false,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => {
      client.close();
      reject(err);
    });
  });

describe('callSocketHandler (in-memory session flow)', () => {
  const cleanups = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      await fn();
    }
  });

  const setupServer = async (coachOverrides = {}, options = {}) => {
    const users = new Map();
    const UserModel = {
      async findById(id) {
        return users.get(String(id)) || null;
      },
    };

    const httpServer = http.createServer();
    const io = new Server(httpServer);

    const handlerState = registerCallSocketHandler(io, {
      UserModel,
      cacheTtlMs: options.cacheTtlMs,
      coachService: {
        analyzeSentence: async () => ({
          hasMistake: true,
          correctedText: 'I went home yesterday.',
          explanation: "Use past tense 'went' with 'yesterday'.",
          category: 'grammar',
        }),
        generateAiPartnerReply: async () =>
          'What did you do once you got home?',
        ...coachOverrides,
      },
    });

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    const url = `http://127.0.0.1:${port}`;

    cleanups.push(async () => {
      await new Promise((resolve) => io.close(() => resolve()));
    });

    return { url, users, handlerState };
  };

  const addUserAndToken = (users, name, avatar = 'avatar-m2') => {
    const _id = new mongoose.Types.ObjectId();
    const user = {
      _id,
      name,
      avatar,
      nativeLanguage: 'Tamil',
      proficiencyLevel: 'Intermediate',
      topics: ['Daily Life'],
      ratingAvg: 4.8,
      ratingCount: 5,
    };
    users.set(String(_id), user);
    const token = jwt.sign({ sub: String(_id) }, process.env.JWT_SECRET);
    return { user, token };
  };

  it('rejects unauthenticated socket connections', async () => {
    const { url } = await setupServer();

    await assert.rejects(() => connectClient(url), /Authentication error/);
    await assert.rejects(
      () => connectClient(url, 'invalid.jwt.token'),
      /Authentication error/
    );
  });

  it('emits empty turns and no_conversation without caching when call ends with 0 turns', async () => {
    const { url, users, handlerState } = await setupServer();
    const u1 = addUserAndToken(users, 'SoloUser');
    const client = await connectClient(url, u1.token);
    cleanups.push(async () => {
      client.close();
    });

    const matchPromise = onceEvent(client, 'match:found');
    client.emit('mode:demo', { topic: 'Travel' });
    const match = await matchPromise;

    assert.ok(match.roomId);
    assert.equal(handlerState.activeRooms.has(match.roomId), true);

    const endPromise = onceEvent(client, 'call:ended');
    client.emit('call:end', { roomId: match.roomId });
    const ended = await endPromise;

    assert.equal(ended.reason, 'no_conversation');
    assert.deepEqual(ended.turns, []);
    assert.equal(handlerState.activeRooms.has(match.roomId), false);
    assert.equal(handlerState.completedSessionsCache.has(match.roomId), false);
  });

  it('pairs two users, relays WebRTC signals, and emits full session summary with partnerId on call:end', async () => {
    const { url, users, handlerState } = await setupServer(
      {},
      { cacheTtlMs: 40 }
    );
    const u1 = addUserAndToken(users, 'Alice', 'avatar-f1');
    const u2 = addUserAndToken(users, 'Bob', 'avatar-m3');
    const outsider = addUserAndToken(users, 'Eve');

    const c1 = await connectClient(url, u1.token);
    const c2 = await connectClient(url, u2.token);
    const c3 = await connectClient(url, outsider.token);
    cleanups.push(async () => {
      c1.close();
      c2.close();
      c3.close();
    });

    const waitingPromise = onceEvent(c1, 'queue:waiting');
    c1.emit('queue:join', { topic: 'Technology' });
    await waitingPromise;

    const leftPromise = onceEvent(c1, 'queue:left');
    c1.emit('queue:leave');
    await leftPromise;

    const c1Waiting = onceEvent(c1, 'queue:waiting');
    c1.emit('queue:join', { topic: 'Travel' });
    await c1Waiting;

    const match1Promise = onceEvent(c1, 'match:found');
    const match2Promise = onceEvent(c2, 'match:found');
    c2.emit('queue:join', { topic: 'Travel' });

    const [match1, match2] = await Promise.all([match1Promise, match2Promise]);
    assert.equal(match1.roomId, match2.roomId);
    assert.equal(match1.isInitiator, true);
    assert.equal(match2.isInitiator, false);
    assert.equal(match1.partnerProfile.avatar, 'avatar-m3');
    assert.equal(match2.partnerProfile.avatar, 'avatar-f1');

    // WebRTC signaling relay strictly inside room
    let outsiderReceivedSignal = false;
    c3.on('webrtc:offer', () => {
      outsiderReceivedSignal = true;
    });

    const offerPromise = onceEvent(c2, 'webrtc:offer');
    c1.emit('webrtc:offer', {
      roomId: match1.roomId,
      offer: { type: 'offer', sdp: 'fake-offer-sdp' },
    });
    const relayedOffer = await offerPromise;
    assert.equal(relayedOffer.offer.sdp, 'fake-offer-sdp');

    const answerPromise = onceEvent(c1, 'webrtc:answer');
    c2.emit('webrtc:answer', {
      roomId: match2.roomId,
      answer: { type: 'answer', sdp: 'fake-answer-sdp' },
    });
    const relayedAnswer = await answerPromise;
    assert.equal(relayedAnswer.answer.sdp, 'fake-answer-sdp');

    const icePromise = onceEvent(c2, 'webrtc:ice-candidate');
    c1.emit('webrtc:ice-candidate', {
      roomId: match1.roomId,
      candidate: { candidate: 'candidate:1 1 udp 2122260223' },
    });
    const relayedIce = await icePromise;
    assert.equal(relayedIce.candidate.candidate, 'candidate:1 1 udp 2122260223');
    assert.equal(outsiderReceivedSignal, false);

    // Speak once so the in-memory session accumulates turns
    const suggestionPromise = onceEvent(c1, 'ai:suggestion');
    c1.emit('utterance:new', {
      roomId: match1.roomId,
      text: 'I go home yesterday',
      timestampSec: 5,
    });
    await suggestionPromise;

    const end1Promise = onceEvent(c1, 'call:ended');
    const end2Promise = onceEvent(c2, 'call:ended');
    c1.emit('call:end', { roomId: match1.roomId });
    const [end1, end2] = await Promise.all([end1Promise, end2Promise]);

    assert.equal(end1.roomId, match1.roomId);
    assert.equal(end1.partnerId, String(u2.user._id));
    assert.equal(end2.partnerId, String(u1.user._id));
    assert.equal(end1.turns.length, 1);
    assert.equal(end1.turns[0].aiFeedback.correctedText, 'I went home yesterday.');
    assert.equal(handlerState.completedSessionsCache.has(match1.roomId), true);

    // Verify cache TTL expiration cleans up
    await new Promise((resolve) => setTimeout(resolve, 65));
    assert.equal(handlerState.completedSessionsCache.has(match1.roomId), false);
  });

  it('tracks ai-demo turns in memory and returns full transcript on call:end', async () => {
    const { url, users } = await setupServer();
    const u1 = addUserAndToken(users, 'SoloLearner');
    const client = await connectClient(url, u1.token);
    cleanups.push(async () => {
      client.close();
    });

    const matchPromise = onceEvent(client, 'match:found');
    client.emit('mode:demo', { topic: 'Daily Life' });
    const match = await matchPromise;
    assert.equal(match.partnerProfile.avatar, 'avatar-ai');

    const analyzingPromise = onceEvent(client, 'ai:analyzing');
    const suggestionPromise = onceEvent(client, 'ai:suggestion');
    const replyPromise = onceEvent(client, 'ai:partner-reply');

    client.emit('utterance:new', {
      roomId: match.roomId,
      text: 'I go home yesterday',
      timestampSec: 15,
    });

    const [analyzing, suggestion, reply] = await Promise.all([
      analyzingPromise,
      suggestionPromise,
      replyPromise,
    ]);

    assert.equal(analyzing.turnIndex, 0);
    assert.equal(suggestion.turnIndex, 0);
    assert.equal(suggestion.aiFeedback.correctedText, 'I went home yesterday.');
    assert.equal(reply.turn.turnIndex, 1);
    assert.equal(reply.turn.speakerId, null);

    const endPromise = onceEvent(client, 'call:ended');
    client.emit('call:end', { roomId: match.roomId });
    const ended = await endPromise;

    assert.equal(ended.mode, 'ai-demo');
    assert.equal(ended.partnerId, null);
    assert.equal(ended.turns.length, 2);
  });
});
