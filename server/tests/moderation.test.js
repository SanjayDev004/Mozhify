import './setupEnv.js';
import assert from 'node:assert/strict';
import http from 'node:http';
import { afterEach, describe, it, mock } from 'node:test';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { Server } from 'socket.io';
import { io as createClient } from 'socket.io-client';
import request from 'supertest';
import app from '../src/app.js';
import Report from '../src/models/Report.js';
import User from '../src/models/User.js';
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
      auth: { token },
      transports: ['websocket'],
      reconnection: false,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => {
      client.close();
      reject(err);
    });
  });

describe('Trust & Safety: Reporting, Auto-Moderation & Cooldown Gate', () => {
  const cleanups = [];

  afterEach(async () => {
    mock.restoreAll();
    while (cleanups.length > 0) {
      const fn = cleanups.pop();
      await fn();
    }
  });

  it('Report model enforces reason enum and unique composite index (reporterId, reportedUserId, roomId)', () => {
    const indexes = Report.schema.indexes();
    const hasUniqueIndex = indexes.some(
      ([fields, options]) =>
        fields.reporterId === 1 &&
        fields.reportedUserId === 1 &&
        fields.roomId === 1 &&
        options?.unique === true
    );
    assert.equal(hasUniqueIndex, true);

    const invalid = new Report({
      reporterId: new mongoose.Types.ObjectId(),
      reportedUserId: new mongoose.Types.ObjectId(),
      roomId: 'room_123',
      reason: 'Not A Valid Reason',
    });
    assert.ok(invalid.validateSync()?.errors?.reason);
  });

  it('POST /api/reports increments reportCount only for unique reporters and bans at 3+ reports', async () => {
    const reporter1 = new mongoose.Types.ObjectId();
    const reporter2 = new mongoose.Types.ObjectId();
    const reporter3 = new mongoose.Types.ObjectId();
    const targetId = new mongoose.Types.ObjectId();

    const users = new Map([
      [
        String(reporter1),
        { _id: reporter1, name: 'R1', reportCount: 0, matchBanUntil: null },
      ],
      [
        String(reporter2),
        { _id: reporter2, name: 'R2', reportCount: 0, matchBanUntil: null },
      ],
      [
        String(reporter3),
        { _id: reporter3, name: 'R3', reportCount: 0, matchBanUntil: null },
      ],
      [
        String(targetId),
        { _id: targetId, name: 'Target', reportCount: 0, matchBanUntil: null },
      ],
    ]);
    const reports = [];

    mock.method(User, 'findById', async (id) => users.get(String(id)) || null);
    mock.method(User, 'findByIdAndUpdate', async (id, update) => {
      const doc = users.get(String(id));
      if (!doc) return null;
      if (update.$inc?.reportCount) {
        doc.reportCount += update.$inc.reportCount;
      }
      if (update.$set) {
        Object.assign(doc, update.$set);
      }
      return doc;
    });
    mock.method(Report, 'findOne', async (filter) =>
      reports.find(
        (r) =>
          String(r.reporterId) === String(filter.reporterId) &&
          String(r.reportedUserId) === String(filter.reportedUserId) &&
          r.roomId === filter.roomId
      ) || null
    );
    mock.method(Report, 'exists', async (filter) =>
      reports.some(
        (r) =>
          String(r.reporterId) === String(filter.reporterId) &&
          String(r.reportedUserId) === String(filter.reportedUserId)
      )
        ? { _id: new mongoose.Types.ObjectId() }
        : null
    );
    mock.method(Report, 'create', async (payload) => {
      const doc = { _id: new mongoose.Types.ObjectId(), ...payload };
      reports.push(doc);
      return doc;
    });

    const token1 = jwt.sign({ sub: String(reporter1) }, process.env.JWT_SECRET);
    const token2 = jwt.sign({ sub: String(reporter2) }, process.env.JWT_SECRET);
    const token3 = jwt.sign({ sub: String(reporter3) }, process.env.JWT_SECRET);

    // 1st unique reporter
    const r1 = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        reportedUserId: String(targetId),
        roomId: 'room_1',
        reason: 'Abusive Language',
      });
    assert.equal(r1.status, 201);
    assert.equal(r1.body.moderation.reportCount, 1);
    assert.equal(r1.body.moderation.matchBanUntil, null);

    // Duplicate in same room -> 409
    const dupRoom = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        reportedUserId: String(targetId),
        roomId: 'room_1',
        reason: 'Abusive Language',
      });
    assert.equal(dupRoom.status, 409);

    // Same reporter in a different room -> does NOT increment reportCount again
    const sameReporterDiffRoom = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${token1}`)
      .send({
        reportedUserId: String(targetId),
        roomId: 'room_2',
        reason: 'Spam / Troll',
      });
    assert.equal(sameReporterDiffRoom.status, 201);
    assert.equal(sameReporterDiffRoom.body.moderation.reportCount, 1);

    // 2nd unique reporter
    const r2 = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${token2}`)
      .send({
        reportedUserId: String(targetId),
        roomId: 'room_3',
        reason: 'Inappropriate',
      });
    assert.equal(r2.status, 201);
    assert.equal(r2.body.moderation.reportCount, 2);
    assert.equal(r2.body.moderation.matchBanUntil, null);

    // 3rd unique reporter -> triggers 24h matchBanUntil
    const r3 = await request(app)
      .post('/api/reports')
      .set('Authorization', `Bearer ${token3}`)
      .send({
        reportedUserId: String(targetId),
        roomId: 'room_4',
        reason: 'Abusive Language',
      });
    assert.equal(r3.status, 201);
    assert.equal(r3.body.moderation.reportCount, 3);
    assert.ok(new Date(r3.body.moderation.matchBanUntil).getTime() > Date.now());
  });

  it('POST /api/users/complete-ad-gate resets adGateRequired and earlyHangupCount', async () => {
    const userId = new mongoose.Types.ObjectId();
    const userDoc = {
      _id: userId,
      name: 'User',
      earlyHangupCount: 3,
      adGateRequired: true,
    };
    const token = jwt.sign({ sub: String(userId) }, process.env.JWT_SECRET);

    mock.method(User, 'findById', async () => userDoc);
    mock.method(User, 'findByIdAndUpdate', async (_id, update) => {
      Object.assign(userDoc, update.$set);
      return userDoc;
    });

    const res = await request(app)
      .post('/api/users/complete-ad-gate')
      .set('Authorization', `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.user.adGateRequired, false);
    assert.equal(res.body.user.earlyHangupCount, 0);
  });

  it('Socket handler tracks <15s early hangups, triggers queue:blocked, and keeps mode:demo open', async () => {
    const users = new Map();
    const UserModel = {
      async findById(id) {
        return users.get(String(id)) || null;
      },
      async findByIdAndUpdate(id, update) {
        const doc = users.get(String(id));
        if (!doc) return null;
        if (update.$inc?.earlyHangupCount) {
          doc.earlyHangupCount += update.$inc.earlyHangupCount;
        }
        if (update.$set) {
          Object.assign(doc, update.$set);
        }
        return doc;
      },
    };

    const httpServer = http.createServer();
    const io = new Server(httpServer);
    registerCallSocketHandler(io, { UserModel });

    await new Promise((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
    const { port } = httpServer.address();
    const url = `http://127.0.0.1:${port}`;
    cleanups.push(async () => {
      await new Promise((resolve) => io.close(() => resolve()));
    });

    const makeUser = (name) => {
      const _id = new mongoose.Types.ObjectId();
      const doc = {
        _id,
        name,
        avatar: 'avatar-m1',
        earlyHangupCount: 0,
        adGateRequired: false,
        matchBanUntil: null,
      };
      users.set(String(_id), doc);
      const token = jwt.sign({ sub: String(_id) }, process.env.JWT_SECRET);
      return { doc, token };
    };

    const u1 = makeUser('HangupUser');
    const u2 = makeUser('PeerUser');
    const c1 = await connectClient(url, u1.token);
    const c2 = await connectClient(url, u2.token);
    cleanups.push(async () => {
      c1.close();
      c2.close();
    });

    // Simulate 3 quick <15s random-peer hang-ups by u1
    for (let i = 0; i < 3; i += 1) {
      const w1 = onceEvent(c1, 'queue:waiting');
      c1.emit('queue:join', { topic: 'Daily Life' });
      await w1;

      const m1p = onceEvent(c1, 'match:found');
      const m2p = onceEvent(c2, 'match:found');
      c2.emit('queue:join', { topic: 'Daily Life' });
      const [m1] = await Promise.all([m1p, m2p]);

      const e1p = onceEvent(c1, 'call:ended');
      const e2p = onceEvent(c2, 'call:ended');
      c1.emit('call:end', { roomId: m1.roomId });
      await Promise.all([e1p, e2p]);
    }

    assert.equal(u1.doc.earlyHangupCount, 3);
    assert.equal(u1.doc.adGateRequired, true);

    // Next queue:join by u1 emits queue:blocked { type: 'ad_gate' }
    const adBlockPromise = onceEvent(c1, 'queue:blocked');
    c1.emit('queue:join', { topic: 'Daily Life' });
    const adBlocked = await adBlockPromise;
    assert.deepEqual(adBlocked, { type: 'ad_gate' });

    // Banned user receives queue:blocked { type: 'banned', until } on queue:join, but mode:demo still works
    u1.doc.adGateRequired = false;
    u1.doc.matchBanUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const banBlockPromise = onceEvent(c1, 'queue:blocked');
    c1.emit('queue:join', { topic: 'Daily Life' });
    const banBlocked = await banBlockPromise;
    assert.equal(banBlocked.type, 'banned');
    assert.ok(banBlocked.until);

    const demoMatchPromise = onceEvent(c1, 'match:found');
    c1.emit('mode:demo', { topic: 'Daily Life' });
    const demoMatch = await demoMatchPromise;
    assert.equal(demoMatch.mode, 'ai-demo');
  });
});
