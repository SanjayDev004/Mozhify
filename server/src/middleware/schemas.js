import { z } from 'zod';
import { CALL_MODES } from '../models/CallSession.js';
import { REPORT_REASONS } from '../models/Report.js';
import { ALLOWED_AVATAR_IDS, PROFICIENCY_LEVELS } from '../models/User.js';

const objectIdSchema = z
  .string({ required_error: 'ID is required' })
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid MongoDB ObjectId');

const topicsSchema = z
  .array(z.string().trim().min(1, 'Topic cannot be empty').max(40))
  .max(20, 'Maximum 20 topics allowed');

export const registerSchema = {
  body: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z
      .string()
      .min(6, 'Password must be at least 6 characters')
      .max(128),
    nativeLanguage: z.string().trim().max(60).optional().default(''),
    proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional().default('Beginner'),
    avatar: z.enum(ALLOWED_AVATAR_IDS).optional().default('avatar-m1'),
    topics: topicsSchema.optional().default([]),
  }),
};

export const loginSchema = {
  body: z.object({
    email: z.string().trim().email('Valid email is required').toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  }),
};

export const updateProfileSchema = {
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, 'Name must be at least 2 characters')
        .max(80)
        .optional(),
      nativeLanguage: z.string().trim().max(60).optional(),
      proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional(),
      avatar: z.enum(ALLOWED_AVATAR_IDS).optional(),
      topics: topicsSchema.optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: 'Provide at least one profile field to update',
    }),
};

export const createReviewSchema = {
  body: z.object({
    sessionId: objectIdSchema.optional().nullable(),
    revieweeId: objectIdSchema,
    stars: z
      .number({ required_error: 'Stars rating is required' })
      .int('Stars must be a whole number')
      .min(1, 'Stars must be at least 1')
      .max(5, 'Stars cannot exceed 5'),
    tags: z
      .array(z.string().trim().min(1).max(30))
      .max(10, 'Maximum 10 tags allowed')
      .optional()
      .default([]),
    comment: z.string().trim().max(500).optional().default(''),
  }),
};

export const sessionHistoryQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(10),
  }),
};

export const sessionIdParamSchema = {
  params: z.object({
    id: objectIdSchema,
  }),
};

const turnFeedbackSchema = z
  .object({
    hasMistake: z.boolean().optional().default(false),
    correctedText: z.string().trim().max(1000).optional().default(''),
    naturalVersion: z.string().trim().max(1000).optional().default(''),
    explanation: z.string().trim().max(1000).optional().default(''),
    category: z.string().trim().max(40).optional().default('none'),
  })
  .optional()
  .default({});

const sessionTurnSchema = z.object({
  turnIndex: z.number().int().min(0),
  speakerId: objectIdSchema.optional().nullable().default(null),
  originalText: z.string().trim().min(1, 'Turn text cannot be empty'),
  timestampSec: z.number().min(0).optional().default(0),
  aiFeedback: turnFeedbackSchema,
});

export const saveSessionSchema = {
  body: z.object({
    topic: z.string().trim().min(1).max(120).optional().default('General'),
    mode: z.enum(CALL_MODES),
    durationSec: z.number().min(0).optional().default(0),
    partnerId: objectIdSchema.optional().nullable().default(null),
    turns: z
      .array(sessionTurnSchema)
      .min(1, 'Cannot save a call session without any spoken turns'),
  }),
};

export const createReportSchema = {
  body: z.object({
    reportedUserId: objectIdSchema,
    roomId: z.string().trim().min(1, 'Room ID is required').max(120),
    reason: z.enum(REPORT_REASONS),
    details: z.string().trim().max(500).optional().default(''),
  }),
};
