import { asyncHandler } from '../middleware/errorHandler.js';
import { loginUser, registerUser } from '../services/authService.js';

export const register = asyncHandler(async (req, res) => {
  const { token, user } = await registerUser(req.body);
  res.status(201).json({
    success: true,
    token,
    user,
  });
});

export const login = asyncHandler(async (req, res) => {
  const { token, user } = await loginUser(req.body);
  res.status(200).json({
    success: true,
    token,
    user,
  });
});

export const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    user: req.user,
  });
});
