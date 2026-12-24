import { Router } from 'express';
import { createReport } from '../controllers/reportController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { createReportSchema } from '../middleware/schemas.js';
import { validate } from '../middleware/validateMiddleware.js';

const router = Router();

router.post('/', requireAuth, validate(createReportSchema), createReport);

export default router;
