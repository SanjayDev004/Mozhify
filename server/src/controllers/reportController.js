import { asyncHandler } from '../middleware/errorHandler.js';
import { createUserReport } from '../services/reportService.js';

export const createReport = asyncHandler(async (req, res) => {
  const { reportedUserId, roomId, reason, details } = req.body;
  const result = await createUserReport({
    reportedUserId,
    roomId,
    reason,
    details,
    reporterId: req.user._id,
  });

  res.status(201).json({
    success: true,
    report: result.report,
    moderation: result.moderation,
  });
});
