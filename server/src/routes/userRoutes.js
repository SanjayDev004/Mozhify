import { Router } from 'express';
import {
  completeAdGate,
  updateProfile,
} from '../controllers/userController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { updateProfileSchema } from '../middleware/schemas.js';
import { validate } from '../middleware/validateMiddleware.js';

const router = Router();

router.patch('/profile', requireAuth, validate(updateProfileSchema), updateProfile);
router.post('/complete-ad-gate', requireAuth, completeAdGate);

export default router;
