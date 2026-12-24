import mongoose from 'mongoose';

export const REPORT_REASONS = [
  'Abusive Language',
  'Spam / Troll',
  'Inappropriate',
];

const reportSchema = new mongoose.Schema(
  {
    reporterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter ID is required'],
    },
    reportedUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reported user ID is required'],
    },
    roomId: {
      type: String,
      required: [true, 'Room ID is required'],
      trim: true,
      maxlength: [120, 'Room ID cannot exceed 120 characters'],
    },
    reason: {
      type: String,
      enum: {
        values: REPORT_REASONS,
        message: 'Invalid report reason',
      },
      required: [true, 'Report reason is required'],
    },
    details: {
      type: String,
      trim: true,
      maxlength: [500, 'Details cannot exceed 500 characters'],
      default: '',
    },
    createdAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

// Prevent duplicate spam reports for the same pair in the same call room.
reportSchema.index(
  { reporterId: 1, reportedUserId: 1, roomId: 1 },
  { unique: true }
);
reportSchema.index({ reportedUserId: 1, reporterId: 1 });

const Report = mongoose.model('Report', reportSchema);

export default Report;
