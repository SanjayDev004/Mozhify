import Report from '../models/Report.js';
import User from '../models/User.js';
import { AppError } from '../middleware/errorHandler.js';

const BAN_THRESHOLD = 3;
const BAN_DURATION_MS = 24 * 60 * 60 * 1000;

/**
 * Saves a user report, increments reportCount once per unique reporter,
 * and triggers an automatic 24-hour matchmaking ban at 3+ unique reports.
 */
export const createUserReport = async ({
  reporterId,
  reportedUserId,
  roomId,
  reason,
  details = '',
}) => {
  if (String(reporterId) === String(reportedUserId)) {
    throw new AppError('You cannot report yourself', 400);
  }

  const reportedUser = await User.findById(reportedUserId);
  if (!reportedUser) {
    throw new AppError('Reported user not found', 404);
  }

  const duplicateInRoom = await Report.findOne({
    reporterId,
    reportedUserId,
    roomId,
  });
  if (duplicateInRoom) {
    throw new AppError('You have already reported this call', 409);
  }

  const hasPriorReportFromSameReporter = Boolean(
    await Report.exists({ reporterId, reportedUserId })
  );

  const report = await Report.create({
    reporterId,
    reportedUserId,
    roomId,
    reason,
    details,
  });

  let reportCount = reportedUser.reportCount ?? 0;
  let matchBanUntil = reportedUser.matchBanUntil ?? null;

  if (!hasPriorReportFromSameReporter) {
    let updatedUser = await User.findByIdAndUpdate(
      reportedUserId,
      { $inc: { reportCount: 1 } },
      { new: true }
    );

    reportCount = updatedUser?.reportCount ?? reportCount + 1;

    if (reportCount >= BAN_THRESHOLD) {
      const nextBanUntil = new Date(Date.now() + BAN_DURATION_MS);
      if (
        !updatedUser?.matchBanUntil ||
        new Date(updatedUser.matchBanUntil) < nextBanUntil
      ) {
        updatedUser = await User.findByIdAndUpdate(
          reportedUserId,
          { $set: { matchBanUntil: nextBanUntil } },
          { new: true }
        );
      }
      matchBanUntil = updatedUser?.matchBanUntil ?? nextBanUntil;
    }
  }

  return {
    report,
    moderation: {
      reportCount,
      matchBanUntil,
    },
  };
};
