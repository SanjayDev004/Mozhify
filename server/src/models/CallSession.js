import mongoose from 'mongoose';

export const CALL_MODES = ['random-peer', 'ai-demo'];

const aiFeedbackSchema = new mongoose.Schema(
  {
    hasMistake: {
      type: Boolean,
      default: false,
    },
    correctedText: {
      type: String,
      trim: true,
      default: '',
    },
    naturalVersion: {
      type: String,
      trim: true,
      default: '',
    },
    explanation: {
      type: String,
      trim: true,
      default: '',
    },
    category: {
      type: String,
      trim: true,
      default: '',
    },
  },
  { _id: false }
);

const turnSchema = new mongoose.Schema(
  {
    turnIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    speakerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null, // Null represents the AI partner in ai-demo mode
    },
    originalText: {
      type: String,
      required: true,
      trim: true,
    },
    timestampSec: {
      type: Number,
      default: 0,
      min: 0,
    },
    aiFeedback: {
      type: aiFeedbackSchema,
      default: () => ({}),
    },
  },
  { _id: false }
);

const callSessionSchema = new mongoose.Schema(
  {
    participants: {
      type: [
        {
          type: mongoose.Schema.Types.ObjectId,
          ref: 'User',
          required: true,
        },
      ],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length > 0,
        message: 'Call session must have at least one participant',
      },
    },
    topic: {
      type: String,
      trim: true,
      maxlength: [120, 'Topic cannot exceed 120 characters'],
      default: 'General',
    },
    mode: {
      type: String,
      enum: {
        values: CALL_MODES,
        message: 'Mode must be random-peer or ai-demo',
      },
      required: [true, 'Call mode is required'],
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
    endedAt: {
      type: Date,
      default: null,
    },
    durationSec: {
      type: Number,
      default: 0,
      min: 0,
    },
    turns: {
      type: [turnSchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Compound index for fast paginated per-user session history lookups sorted newest-first.
callSessionSchema.index({ participants: 1, createdAt: -1 });

const CallSession = mongoose.model('CallSession', callSessionSchema);

export default CallSession;
