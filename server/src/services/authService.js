import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';

const SALT_ROUNDS = 10;
const ALLOWED_PROFILE_FIELDS = [
  'name',
  'nativeLanguage',
  'proficiencyLevel',
  'avatar',
  'topics',
];

/**
 * Signs a JWT containing the user ID as the subject claim.
 */
export const signAuthToken = (userId) => {
  if (!env.jwtSecret) {
    throw new AppError('Server JWT configuration is missing', 500);
  }
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
};

/**
 * Registers a new user with bcrypt-hashed password and returns a JWT + user profile.
 */
export const registerUser = async ({
  name,
  email,
  password,
  nativeLanguage,
  proficiencyLevel,
  avatar,
  topics,
}) => {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    throw new AppError('An account with this email already exists', 409);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const user = await User.create({
    name,
    email: normalizedEmail,
    passwordHash,
    nativeLanguage,
    proficiencyLevel,
    ...(avatar ? { avatar } : {}),
    topics,
  });

  const token = signAuthToken(user._id);
  return { token, user };
};

/**
 * Authenticates an existing user by email and password and returns a JWT + user profile.
 */
export const loginUser = async ({ email, password }) => {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail }).select(
    '+passwordHash'
  );

  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  const token = signAuthToken(user._id);
  const safeUser = user.toJSON ? user.toJSON() : { ...user };
  delete safeUser.passwordHash;
  delete safeUser.password;
  if (!safeUser.avatar) {
    safeUser.avatar = 'avatar-m1';
  }
  safeUser.currentStreak ??= 0;
  safeUser.longestStreak ??= 0;
  safeUser.totalSpeakingMinutes ??= 0;
  safeUser.lastPracticeDate ??= null;

  return { token, user: safeUser };
};

/**
 * Updates allowlisted profile fields for the authenticated user.
 */
export const updateUserProfile = async (userId, updates) => {
  const sanitizedUpdates = {};
  for (const field of ALLOWED_PROFILE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(updates, field)) {
      sanitizedUpdates[field] = updates[field];
    }
  }

  const user = await User.findByIdAndUpdate(
    userId,
    { $set: sanitizedUpdates },
    { new: true, runValidators: true }
  );

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return user;
};

/**
 * Resets the ad-gate cooldown flags once the user finishes the 15s cooldown.
 */
export const completeUserAdGate = async (userId) => {
  const user = await User.findByIdAndUpdate(
    userId,
    { $set: { adGateRequired: false, earlyHangupCount: 0 } },
    { new: true }
  );

  if (!user) {
    throw new AppError('User not found', 404);
  }

  return user;
};

/**
 * Updates a user's UTC daily speaking streak and total practice minutes after a non-empty call.
 */
export const updateUserStreak = async (
  userId,
  durationSec,
  UserModel = User,
  now = new Date()
) => {
  if (
    !userId ||
    typeof UserModel?.findById !== 'function' ||
    typeof UserModel?.findByIdAndUpdate !== 'function'
  ) {
    return null;
  }

  const user = await UserModel.findById(userId);
  if (!user) return null;

  const todayKey = now.toISOString().slice(0, 10);
  const yesterdayUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1)
  );
  const yesterdayKey = yesterdayUtc.toISOString().slice(0, 10);

  const lastDate = user.lastPracticeDate ? new Date(user.lastPracticeDate) : null;
  const lastKey =
    lastDate && !Number.isNaN(lastDate.getTime())
      ? lastDate.toISOString().slice(0, 10)
      : null;

  let nextStreak;
  if (lastKey === yesterdayKey) {
    nextStreak = (user.currentStreak || 0) + 1;
  } else if (lastKey === todayKey) {
    nextStreak = user.currentStreak ?? 0;
  } else {
    nextStreak = 1;
  }

  const nextLongest = Math.max(user.longestStreak || 0, nextStreak);
  const addedMinutes = Math.max(1, Math.round((durationSec || 0) / 60));
  const nextTotalMinutes = (user.totalSpeakingMinutes || 0) + addedMinutes;

  return UserModel.findByIdAndUpdate(
    userId,
    {
      $set: {
        currentStreak: nextStreak,
        longestStreak: nextLongest,
        totalSpeakingMinutes: nextTotalMinutes,
        lastPracticeDate: now,
      },
    },
    { new: true }
  );
};
