import { asyncHandler } from '../middleware/errorHandler.js';
import { createReviewAndRecalculate } from '../services/reviewService.js';

export const createReview = asyncHandler(async (req, res) => {
  const { sessionId, revieweeId, stars, tags, comment } = req.body;
  const result = await createReviewAndRecalculate({
    sessionId,
    revieweeId,
    stars,
    tags,
    comment,
    reviewerId: req.user._id,
  });

  res.status(201).json({
    success: true,
    review: result.review,
    revieweeRating: result.revieweeRating,
  });
});
