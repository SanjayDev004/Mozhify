import { Router } from 'express';
import { createReview } from '../controllers/reviewController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { createReviewSchema } from '../middleware/schemas.js';
import { validate } from '../middleware/validateMiddleware.js';

const router = Router();

router.post('/', requireAuth, validate(createReviewSchema), createReview);

export default router;
