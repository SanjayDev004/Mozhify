import CallSession from '../models/CallSession.js';
import { AppError } from '../middleware/errorHandler.js';

const PARTICIPANT_SUMMARY_FIELDS =
  'name avatar nativeLanguage proficiencyLevel ratingAvg ratingCount';

/**
 * Explicitly saves a completed call session and its turns to MongoDB.
 */
export const saveCompletedSession = async (
  userId,
  { topic = 'General', mode, durationSec = 0, partnerId = null, turns = [] }
) => {
  if (!Array.isArray(turns) || turns.length === 0) {
    throw new AppError(
      'Cannot save a call session without any spoken turns',
      400
    );
  }

  const userIdStr = String(userId);
  const participants = [userId];
  if (partnerId && String(partnerId) !== userIdStr) {
    participants.push(partnerId);
  }

  const endedAt = new Date();
  const safeDuration = Math.max(0, Math.round(Number(durationSec) || 0));
  const startedAt = new Date(endedAt.getTime() - safeDuration * 1000);

  const session = await CallSession.create({
    participants,
    topic,
    mode,
    startedAt,
    endedAt,
    durationSec: safeDuration,
    turns,
  });

  return {
    sessionId: String(session._id),
    session,
  };
};

/**
 * Returns paginated call session history for a user, sorted newest-first.
 */
export const getUserSessionHistory = async (userId, { page = 1, limit = 10 }) => {
  const skip = (page - 1) * limit;
  const filter = { participants: userId, 'turns.0': { $exists: true } };

  const [rawSessions, total] = await Promise.all([
    CallSession.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select(
        'participants topic mode startedAt endedAt durationSec createdAt updatedAt turns.speakerId turns.aiFeedback.hasMistake'
      )
      .populate('participants', PARTICIPANT_SUMMARY_FIELDS)
      .lean(),
    CallSession.countDocuments(filter),
  ]);

  const userIdStr = String(userId);
  const sessions = rawSessions.map(({ turns = [], ...rest }) => {
    const mistakeCount = turns.filter(
      (turn) =>
        turn.speakerId &&
        String(turn.speakerId) === userIdStr &&
        turn.aiFeedback?.hasMistake === true
    ).length;

    return {
      ...rest,
      turnCount: turns.length,
      mistakeCount,
    };
  });

  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);

  return {
    sessions,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPrevPage: page > 1,
    },
  };
};

/**
 * Returns full session transcript and AI sentence suggestions for the requesting user.
 */
export const getSessionDetailForUser = async (sessionId, userId) => {
  const session = await CallSession.findById(sessionId)
    .populate('participants', PARTICIPANT_SUMMARY_FIELDS)
    .lean();

  if (!session) {
    throw new AppError('Call session not found', 404);
  }

  const userIdStr = String(userId);
  const isParticipant = (session.participants || []).some((participant) => {
    const participantId = participant?._id ?? participant;
    return String(participantId) === userIdStr;
  });

  if (!isParticipant) {
    throw new AppError('You do not have access to this call session', 403);
  }

  const aiSuggestions = (session.turns || [])
    .filter(
      (turn) =>
        turn.speakerId &&
        String(turn.speakerId) === userIdStr &&
        turn.aiFeedback?.hasMistake === true
    )
    .map((turn) => ({
      turnIndex: turn.turnIndex,
      timestampSec: turn.timestampSec,
      originalText: turn.originalText,
      correctedText: turn.aiFeedback?.correctedText || '',
      naturalVersion: turn.aiFeedback?.naturalVersion || '',
      explanation: turn.aiFeedback?.explanation || '',
      category: turn.aiFeedback?.category || '',
    }));

  return {
    session,
    aiSuggestions,
  };
};
