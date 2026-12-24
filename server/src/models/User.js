import mongoose from 'mongoose';

export const PROFICIENCY_LEVELS = ['Beginner', 'Intermediate', 'Fluent'];

export const ALLOWED_AVATAR_IDS = [
  'avatar-m1',
  'avatar-m2',
  'avatar-m3',
  'avatar-m4',
  'avatar-f1',
  'avatar-f2',
  'avatar-f3',
  'avatar-f4',
  'avatar-ai',
];

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [80, 'Name cannot exceed 80 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    passwordHash: {
      type: String,
      required: [true, 'Password hash is required'],
      select: false,
    },
    nativeLanguage: {
      type: String,
      trim: true,
      maxlength: [60, 'Native language cannot exceed 60 characters'],
      default: '',
    },
    proficiencyLevel: {
      type: String,
      enum: {
        values: PROFICIENCY_LEVELS,
        message: 'Proficiency level must be Beginner, Intermediate, or Fluent',
      },
      default: 'Beginner',
    },
    avatar: {
      type: String,
      enum: {
        values: ALLOWED_AVATAR_IDS,
        message: 'Invalid avatar preset ID',
      },
      default: 'avatar-m1',
    },
    topics: {
      type: [String],
      default: [],
      set: (values) =>
        Array.isArray(values)
          ? [...new Set(values.map((v) => String(v).trim()).filter(Boolean))]
          : [],
    },
    ratingAvg: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    ratingCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    reportCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    matchBanUntil: {
      type: Date,
      default: null,
    },
    earlyHangupCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    adGateRequired: {
      type: Boolean,
      default: false,
    },
    currentStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    longestStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalSpeakingMinutes: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastPracticeDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash;
        delete ret.password;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const User = mongoose.model('User', userSchema);

export default User;
