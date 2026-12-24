import { asyncHandler } from '../middleware/errorHandler.js';
import {
  completeUserAdGate,
  updateUserProfile,
} from '../services/authService.js';

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await updateUserProfile(req.user._id, req.body);
  res.status(200).json({
    success: true,
    user,
  });
});

export const completeAdGate = asyncHandler(async (req, res) => {
  const user = await completeUserAdGate(req.user._id);
  res.status(200).json({
    success: true,
    user,
  });
});
