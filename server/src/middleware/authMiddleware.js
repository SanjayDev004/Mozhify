import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import User from '../models/User.js';
import { AppError, asyncHandler } from './errorHandler.js';

/**
 * Verifies the Bearer JWT and attaches the authenticated User document to req.user.
 */
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication token is required', 401);
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    throw new AppError('Authentication token is required', 401);
  }

  if (!env.jwtSecret) {
    throw new AppError('Server JWT configuration is missing', 500);
  }

  const decoded = jwt.verify(token, env.jwtSecret);
  const user = await User.findById(decoded.sub, '-passwordHash -password');
  if (!user) {
    throw new AppError('Authenticated user no longer exists', 401);
  }

  req.user = user;
  next();
});
