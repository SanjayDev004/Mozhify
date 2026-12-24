import mongoose from 'mongoose';

const peerReviewSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CallSession',
      required: false,
      default: null,
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reviewer ID is required'],
    },
    revieweeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reviewee ID is required'],
    },
    stars: {
      type: Number,
      required: [true, 'Star rating is required'],
      min: [1, 'Stars must be between 1 and 5'],
      max: [5, 'Stars must be between 1 and 5'],
      validate: {
        validator: Number.isInteger,
        message: 'Stars must be an integer between 1 and 5',
      },
    },
    tags: {
      type: [String],
      default: [],
      set: (values) =>
        Array.isArray(values)
          ? [...new Set(values.map((v) => String(v).trim()).filter(Boolean))]
          : [],
    },
    comment: {
      type: String,
      trim: true,
      maxlength: [500, 'Comment cannot exceed 500 characters'],
      default: '',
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

// Prevent duplicate reviews from the same reviewer for the same reviewee within a saved session.
peerReviewSchema.index(
  { sessionId: 1, reviewerId: 1, revieweeId: 1 },
  {
    unique: true,
    partialFilterExpression: { sessionId: { $type: 'objectId' } },
  }
);
peerReviewSchema.index({ revieweeId: 1, createdAt: -1 });

const PeerReview = mongoose.model('PeerReview', peerReviewSchema);

export default PeerReview;
