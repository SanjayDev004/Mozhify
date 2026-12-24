import mongoose from 'mongoose';
import CallSession from '../models/CallSession.js';
import PeerReview from '../models/PeerReview.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Saves a peer review (optionally linked to a saved CallSession)
 * and recalculates the reviewee's ratingAvg and ratingCount.
 */
export const createReviewAndRecalculate = async ({
  sessionId = null,
  reviewerId,
  revieweeId,
  stars,
  tags,
  comment,
}) => {
  const reviewerIdStr = String(reviewerId);
  const revieweeIdStr = String(revieweeId);

  if (reviewerIdStr === revieweeIdStr) {
    throw new AppError('You cannot review yourself', 400);
  }

  if (sessionId) {
    const session = await CallSession.findById(sessionId);
    if (!session) {
      throw new AppError('Call session not found', 404);
    }

    const participantIds = (session.participants || []).map((id) =>
      String(id)
    );
    if (!participantIds.includes(reviewerIdStr)) {
      throw new AppError(
        'You can only submit reviews for sessions you participated in',
        403
      );
    }
    if (!participantIds.includes(revieweeIdStr)) {
      throw new AppError(
        'Reviewee must be a participant of the referenced call session',
        400
      );
    }

    const existingReview = await PeerReview.findOne({
      sessionId,
      reviewerId,
      revieweeId,
    });
    if (existingReview) {
      throw new AppError(
        'You have already reviewed this participant for this session',
        409
      );
    }
  } else {
    const reviewee = await User.findById(revieweeId);
    if (!reviewee) {
      throw new AppError('Reviewee user not found', 404);
    }
  }

  const review = await PeerReview.create({
    ...(sessionId ? { sessionId } : { sessionId: null }),
    reviewerId,
    revieweeId,
    stars,
    tags,
    comment,
  });

  const stats = await PeerReview.aggregate([
    {
      $match: {
        revieweeId: new mongoose.Types.ObjectId(revieweeIdStr),
      },
    },
    {
      $group: {
        _id: '$revieweeId',
        ratingAvg: { $avg: '$stars' },
        ratingCount: { $sum: 1 },
      },
    },
  ]);

  const ratingAvg =
    stats.length > 0 ? Math.round(stats[0].ratingAvg * 100) / 100 : stars;
  const ratingCount = stats.length > 0 ? stats[0].ratingCount : 1;

  await User.findByIdAndUpdate(
    revieweeId,
    { $set: { ratingAvg, ratingCount } },
    { new: true }
  );

  return {
    review,
    revieweeRating: { ratingAvg, ratingCount },
  };
};
