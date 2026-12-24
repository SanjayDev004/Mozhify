import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import User from '../models/User.js';
import {
  analyzeSentence,
  generateAiPartnerReply,
} from '../services/groqCoachService.js';
import { updateUserStreak } from '../services/authService.js';

const COMPLETED_CACHE_TTL_MS = 10 * 60 * 1000;
const EARLY_HANGUP_THRESHOLD_SEC = 15;
const EARLY_HANGUP_LIMIT = 3;

const AI_DEMO_PARTNER_PROFILE = Object.freeze({
  _id: null,
  name: 'AI Demo Partner',
  avatar: 'avatar-ai',
  nativeLanguage: 'English',
  proficiencyLevel: 'Fluent',
  isAi: true,
});

const toPartnerProfile = (user) => ({
  _id: String(user._id),
  name: user.name,
  avatar: user.avatar || 'avatar-m1',
  nativeLanguage: user.nativeLanguage || '',
  proficiencyLevel: user.proficiencyLevel || 'Beginner',
  topics: Array.isArray(user.topics) ? user.topics : [],
  ratingAvg: user.ratingAvg ?? 0,
  ratingCount: user.ratingCount ?? 0,
});

const extractToken = (socket) => {
  const raw = socket.handshake?.auth?.token;
  if (!raw || typeof raw !== 'string') return '';
  return raw.startsWith('Bearer ') ? raw.slice(7).trim() : raw.trim();
};

const normalizeFeedback = (feedback) => ({
  hasMistake: Boolean(feedback?.hasMistake),
  correctedText: String(feedback?.correctedText || ''),
  naturalVersion: String(feedback?.naturalVersion || ''),
  explanation: String(feedback?.explanation || ''),
  category: String(feedback?.category || 'none'),
});

/**
 * Registers Socket.io auth, matchmaking, WebRTC signaling, AI coaching, and in-memory call lifecycle handlers.
 */
export const registerCallSocketHandler = (io, deps = {}) => {
  const UserModel = deps.UserModel || User;
  const coachService = deps.coachService || {
    analyzeSentence,
    generateAiPartnerReply,
  };
  const jwtLib = deps.jwtLib || jwt;
  const cacheTtlMs = deps.cacheTtlMs ?? COMPLETED_CACHE_TTL_MS;

  const waitingQueue = [];
  const activeRooms = new Map();
  const completedSessionsCache = new Map();
  const socketToRoom = new Map();

  const removeFromQueueBySocket = (socketId) => {
    for (let i = waitingQueue.length - 1; i >= 0; i -= 1) {
      if (waitingQueue[i].socketId === socketId) {
        waitingQueue.splice(i, 1);
      }
    }
  };

  const removeFromQueueByUser = (userId) => {
    for (let i = waitingQueue.length - 1; i >= 0; i -= 1) {
      if (waitingQueue[i].userId === userId) {
        waitingQueue.splice(i, 1);
      }
    }
  };

  const popNextAvailablePeer = (excludeUserId) => {
    while (waitingQueue.length > 0) {
      const candidate = waitingQueue[0];
      const peerSocket = io.sockets.sockets.get(candidate.socketId);
      if (!peerSocket || !peerSocket.connected) {
        waitingQueue.shift();
        continue;
      }
      if (candidate.userId === excludeUserId) {
        const otherIndex = waitingQueue.findIndex((entry) => {
          const s = io.sockets.sockets.get(entry.socketId);
          return s && s.connected && entry.userId !== excludeUserId;
        });
        if (otherIndex === -1) return null;
        const [matched] = waitingQueue.splice(otherIndex, 1);
        return {
          ...matched,
          socket: io.sockets.sockets.get(matched.socketId),
        };
      }
      waitingQueue.shift();
      return { ...candidate, socket: peerSocket };
    }
    return null;
  };

  const enqueueRoomTask = (room, taskFn) => {
    const next = room.queuePromise.then(taskFn, taskFn);
    room.queuePromise = next.catch(() => {});
    return next;
  };

  const cacheCompletedSession = (room, endedAt, durationSec) => {
    if (room.turns.length === 0) return;

    const existing = completedSessionsCache.get(room.roomId);
    if (existing?.cleanupTimer) {
      clearTimeout(existing.cleanupTimer);
    }

    const cleanupTimer = setTimeout(() => {
      completedSessionsCache.delete(room.roomId);
    }, cacheTtlMs);
    cleanupTimer.unref?.();

    completedSessionsCache.set(room.roomId, {
      roomId: room.roomId,
      participants: [...room.participants],
      topic: room.topic,
      mode: room.mode,
      startedAt: room.startedAt,
      endedAt,
      durationSec,
      turns: room.turns.map((turn) => ({
        ...turn,
        aiFeedback: { ...turn.aiFeedback },
      })),
      cleanupTimer,
    });
  };

  const endCallRoom = async (roomId, { endedBy, reason = 'ended' } = {}) => {
    const room = activeRooms.get(roomId);
    if (!room || room.ended) return null;

    room.ended = true;
    await room.queuePromise;

    const endedAt = new Date();
    const elapsedSec = Math.max(
      0,
      Math.round((endedAt.getTime() - room.startedAt.getTime()) / 1000)
    );
    const hasTurns = room.turns.length > 0;
    const durationSec = hasTurns ? elapsedSec : 0;
    const finalReason = hasTurns ? reason : 'no_conversation';

    if (
      room.mode === 'random-peer' &&
      reason === 'ended_by_user' &&
      endedBy &&
      elapsedSec < EARLY_HANGUP_THRESHOLD_SEC &&
      typeof UserModel.findByIdAndUpdate === 'function'
    ) {
      try {
        const updatedUser = await UserModel.findByIdAndUpdate(
          endedBy,
          { $inc: { earlyHangupCount: 1 } },
          { new: true }
        );
        if (
          updatedUser &&
          updatedUser.earlyHangupCount >= EARLY_HANGUP_LIMIT &&
          !updatedUser.adGateRequired
        ) {
          await UserModel.findByIdAndUpdate(
            endedBy,
            { $set: { adGateRequired: true } },
            { new: true }
          );
        }
      } catch (err) {
        console.error('[Socket] Failed to update earlyHangupCount:', err);
      }
    }

    if (hasTurns) {
      cacheCompletedSession(room, endedAt, durationSec);
      await Promise.all(
        room.participants.map(async (participantId) => {
          try {
            await updateUserStreak(participantId, durationSec, UserModel);
          } catch (err) {
            console.error('[Socket] Failed to update user streak:', err);
          }
        })
      );
    }

    for (const participantSocketId of room.socketIds) {
      const participantSocket = io.sockets.sockets.get(participantSocketId);
      const recipientUserId = participantSocket?.userId || null;
      const partnerId =
        room.mode === 'ai-demo'
          ? null
          : room.participants.find((id) => id !== recipientUserId) || null;

      participantSocket?.emit('call:ended', {
        roomId,
        topic: room.topic,
        mode: room.mode,
        durationSec,
        partnerId,
        turns: room.turns,
        endedAt: endedAt.toISOString(),
        endedBy,
        reason: finalReason,
      });

      socketToRoom.delete(participantSocketId);
      participantSocket?.leave(roomId);
    }

    activeRooms.delete(roomId);
    return {
      roomId,
      topic: room.topic,
      mode: room.mode,
      durationSec,
      turns: room.turns,
      endedAt,
      reason: finalReason,
    };
  };

  const relayWebRTCSignal = (socket, eventName, payload = {}) => {
    const { roomId, offer, answer, candidate } = payload;
    if (!roomId || !activeRooms.has(roomId) || !socket.rooms.has(roomId)) {
      socket.emit('call:error', {
        message: 'Unauthorized or inactive room for WebRTC signaling',
      });
      return;
    }

    socket.to(roomId).emit(eventName, {
      roomId,
      ...(offer !== undefined ? { offer } : {}),
      ...(answer !== undefined ? { answer } : {}),
      ...(candidate !== undefined ? { candidate } : {}),
      fromUserId: socket.userId,
    });
  };

  const checkQueueEligibility = async (userId) => {
    const freshUser = await UserModel.findById(userId);
    if (!freshUser) {
      return {
        allowed: false,
        payload: { type: 'banned', until: null },
      };
    }

    if (
      freshUser.matchBanUntil &&
      new Date(freshUser.matchBanUntil).getTime() > Date.now()
    ) {
      return {
        allowed: false,
        payload: {
          type: 'banned',
          until: new Date(freshUser.matchBanUntil).toISOString(),
        },
      };
    }

    if (freshUser.adGateRequired === true) {
      return {
        allowed: false,
        payload: { type: 'ad_gate' },
      };
    }

    return { allowed: true };
  };

  // JWT authentication middleware for every incoming Socket.io handshake
  io.use(async (socket, next) => {
    try {
      const token = extractToken(socket);
      if (!token) {
        return next(new Error('Authentication error: token required'));
      }
      if (!env.jwtSecret) {
        return next(new Error('Authentication error: server misconfigured'));
      }

      const decoded = jwtLib.verify(token, env.jwtSecret);
      const user = await UserModel.findById(decoded.sub);
      if (!user) {
        return next(new Error('Authentication error: user not found'));
      }

      socket.userId = String(user._id);
      socket.userProfile = toPartnerProfile(user);
      return next();
    } catch {
      return next(new Error('Authentication error: invalid token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('queue:check', async (_payload = {}, ack) => {
      try {
        const eligibility = await checkQueueEligibility(socket.userId);
        if (!eligibility.allowed) {
          socket.emit('queue:blocked', eligibility.payload);
          ack?.({ ok: false, blocked: true, ...eligibility.payload });
          return;
        }
        ack?.({ ok: true, blocked: false });
      } catch (err) {
        console.error('[Socket] queue:check error:', err);
        ack?.({ ok: false, message: 'Failed to check queue eligibility' });
      }
    });

    socket.on('queue:join', async (payload = {}, ack) => {
      try {
        if (socketToRoom.has(socket.id)) {
          ack?.({ ok: false, message: 'Already in an active call room' });
          return;
        }

        const eligibility = await checkQueueEligibility(socket.userId);
        if (!eligibility.allowed) {
          socket.emit('queue:blocked', eligibility.payload);
          ack?.({ ok: false, blocked: true, ...eligibility.payload });
          return;
        }

        removeFromQueueByUser(socket.userId);
        const requestedTopic =
          String(payload?.topic || '').trim() ||
          socket.userProfile.topics?.[0] ||
          'General';

        const peer = popNextAvailablePeer(socket.userId);
        if (!peer) {
          waitingQueue.push({
            socketId: socket.id,
            userId: socket.userId,
            userProfile: socket.userProfile,
            topic: requestedTopic,
          });
          socket.emit('queue:waiting', { topic: requestedTopic });
          ack?.({ ok: true, status: 'waiting' });
          return;
        }

        const roomId = `room_${crypto.randomUUID()}`;
        const topic = requestedTopic || peer.topic || 'General';
        const startedAt = new Date();

        await Promise.all([peer.socket.join(roomId), socket.join(roomId)]);

        activeRooms.set(roomId, {
          roomId,
          participants: [peer.userId, socket.userId],
          topic,
          mode: 'random-peer',
          startedAt,
          socketIds: [peer.socketId, socket.id],
          turns: [],
          recentTurns: [],
          turnCounter: 0,
          ended: false,
          queuePromise: Promise.resolve(),
        });
        socketToRoom.set(peer.socketId, roomId);
        socketToRoom.set(socket.id, roomId);

        peer.socket.emit('match:found', {
          roomId,
          mode: 'random-peer',
          topic,
          partnerProfile: socket.userProfile,
          isInitiator: true,
        });

        socket.emit('match:found', {
          roomId,
          mode: 'random-peer',
          topic,
          partnerProfile: peer.userProfile,
          isInitiator: false,
        });

        ack?.({ ok: true, status: 'matched', roomId });
      } catch (err) {
        console.error('[Socket] queue:join error:', err);
        socket.emit('call:error', { message: 'Failed to join matchmaking queue' });
        ack?.({ ok: false, message: 'Failed to join matchmaking queue' });
      }
    });

    socket.on('queue:leave', (ack) => {
      removeFromQueueBySocket(socket.id);
      socket.emit('queue:left');
      ack?.({ ok: true });
    });

    socket.on('mode:demo', async (payload = {}, ack) => {
      try {
        if (socketToRoom.has(socket.id)) {
          ack?.({ ok: false, message: 'Already in an active call room' });
          return;
        }

        removeFromQueueByUser(socket.userId);
        const roomId = `demo_${crypto.randomUUID()}`;
        const topic =
          String(payload?.topic || '').trim() ||
          socket.userProfile.topics?.[0] ||
          'General';
        const startedAt = new Date();

        await socket.join(roomId);
        activeRooms.set(roomId, {
          roomId,
          participants: [socket.userId],
          topic,
          mode: 'ai-demo',
          startedAt,
          socketIds: [socket.id],
          turns: [],
          recentTurns: [],
          turnCounter: 0,
          ended: false,
          queuePromise: Promise.resolve(),
        });
        socketToRoom.set(socket.id, roomId);

        socket.emit('match:found', {
          roomId,
          mode: 'ai-demo',
          topic,
          partnerProfile: {
            ...AI_DEMO_PARTNER_PROFILE,
            topics: [topic],
          },
          isInitiator: false,
        });

        ack?.({ ok: true, roomId });
      } catch (err) {
        console.error('[Socket] mode:demo error:', err);
        socket.emit('call:error', { message: 'Failed to start AI demo session' });
        ack?.({ ok: false, message: 'Failed to start AI demo session' });
      }
    });

    socket.on('webrtc:offer', (payload) =>
      relayWebRTCSignal(socket, 'webrtc:offer', payload)
    );
    socket.on('webrtc:answer', (payload) =>
      relayWebRTCSignal(socket, 'webrtc:answer', payload)
    );
    socket.on('webrtc:ice-candidate', (payload) =>
      relayWebRTCSignal(socket, 'webrtc:ice-candidate', payload)
    );

    socket.on('utterance:new', (payload = {}, ack) => {
      const roomId = payload.roomId || socketToRoom.get(socket.id);
      const text = String(payload.text || '').trim();
      const room = activeRooms.get(roomId);

      if (!room || room.ended || !socket.rooms.has(roomId)) {
        ack?.({ ok: false, message: 'Active call room not found' });
        return;
      }
      if (!text) {
        ack?.({ ok: false, message: 'Utterance text cannot be empty' });
        return;
      }
      if (text.length > 1000) {
        ack?.({ ok: false, message: 'Utterance text is too long' });
        return;
      }

      const timestampSec = Math.max(
        0,
        Number.isFinite(Number(payload.timestampSec))
          ? Number(payload.timestampSec)
          : Math.round((Date.now() - room.startedAt.getTime()) / 1000)
      );

      enqueueRoomTask(room, async () => {
        if (room.ended) return;

        const turnIndex = room.turnCounter;
        room.turnCounter += 1;

        const turnEntry = {
          turnIndex,
          speakerId: socket.userId,
          originalText: text,
          timestampSec,
          aiFeedback: {
            hasMistake: false,
            correctedText: '',
            naturalVersion: '',
            explanation: '',
            category: 'none',
          },
        };

        room.turns.push(turnEntry);
        room.recentTurns.push({
          role: 'user',
          speakerId: socket.userId,
          originalText: text,
        });

        socket.emit('ai:analyzing', {
          roomId,
          turnIndex,
          originalText: text,
        });

        socket.to(roomId).emit('utterance:peer', {
          roomId,
          turnIndex,
          speakerId: socket.userId,
          originalText: text,
          timestampSec,
        });

        const analyzeFn =
          coachService.analyzeSentence || coachService.analyzeUtterance;
        const rawFeedback = await analyzeFn(text, { topic: room.topic });
        const aiFeedback = normalizeFeedback(rawFeedback);
        turnEntry.aiFeedback = aiFeedback;

        socket.emit('ai:suggestion', {
          roomId,
          turnIndex,
          originalText: text,
          aiFeedback,
        });

        if (room.mode === 'ai-demo' && !room.ended) {
          const replyText = await coachService.generateAiPartnerReply({
            topic: room.topic,
            proficiencyLevel:
              socket.userProfile?.proficiencyLevel || 'Intermediate',
            recentTurns: room.recentTurns.slice(-6),
          });

          if (!room.ended && replyText) {
            const aiTurnIndex = room.turnCounter;
            room.turnCounter += 1;
            const aiTurn = {
              turnIndex: aiTurnIndex,
              speakerId: null,
              originalText: replyText,
              timestampSec: Math.max(
                0,
                Math.round((Date.now() - room.startedAt.getTime()) / 1000)
              ),
              aiFeedback: {
                hasMistake: false,
                correctedText: '',
                explanation: '',
                category: 'none',
              },
            };

            room.turns.push(aiTurn);
            room.recentTurns.push({
              role: 'assistant',
              speakerId: null,
              originalText: replyText,
            });

            socket.emit('ai:partner-reply', {
              roomId,
              turn: aiTurn,
            });
          }
        }

        ack?.({ ok: true, turnIndex });
      }).catch((err) => {
        console.error('[Socket] utterance:new pipeline error:', err);
        socket.emit('call:error', {
          message: 'Failed to process utterance',
        });
        ack?.({ ok: false, message: 'Failed to process utterance' });
      });
    });

    socket.on('call:end', async (payload = {}, ack) => {
      const roomId = payload.roomId || socketToRoom.get(socket.id);
      if (!roomId || !socket.rooms.has(roomId)) {
        ack?.({ ok: false, message: 'Not in an active call room' });
        return;
      }

      const result = await endCallRoom(roomId, {
        endedBy: socket.userId,
        reason: 'ended_by_user',
      });
      ack?.({ ok: true, ...result });
    });

    socket.on('disconnect', async () => {
      removeFromQueueBySocket(socket.id);
      const roomId = socketToRoom.get(socket.id);
      if (roomId) {
        await endCallRoom(roomId, {
          endedBy: socket.userId,
          reason: 'peer_disconnected',
        });
      }
    });
  });

  return {
    waitingQueue,
    activeRooms,
    completedSessionsCache,
  };
};
