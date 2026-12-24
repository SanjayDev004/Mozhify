import { asyncHandler } from '../middleware/errorHandler.js';
import {
  getSessionDetailForUser,
  getUserSessionHistory,
  saveCompletedSession,
} from '../services/sessionService.js';

export const saveSession = asyncHandler(async (req, res) => {
  const result = await saveCompletedSession(req.user._id, req.body);

  res.status(201).json({
    success: true,
    sessionId: result.sessionId,
    session: result.session,
  });
});

export const getSessionHistory = asyncHandler(async (req, res) => {
  const query = req.validatedQuery || req.query;
  const result = await getUserSessionHistory(req.user._id, query);

  res.status(200).json({
    success: true,
    sessions: result.sessions,
    pagination: result.pagination,
  });
});

export const getSessionById = asyncHandler(async (req, res) => {
  const result = await getSessionDetailForUser(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    session: result.session,
    aiSuggestions: result.aiSuggestions,
  });
});
