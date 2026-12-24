import { Router } from 'express';
import {
  getSessionById,
  getSessionHistory,
  saveSession,
} from '../controllers/sessionController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import {
  saveSessionSchema,
  sessionHistoryQuerySchema,
  sessionIdParamSchema,
} from '../middleware/schemas.js';
import { validate } from '../middleware/validateMiddleware.js';

const router = Router();

router.use(requireAuth);

router.post('/', validate(saveSessionSchema), saveSession);

// Keep /history before /:id so Express does not treat "history" as a session ID.
router.get('/history', validate(sessionHistoryQuerySchema), getSessionHistory);
router.get('/:id', validate(sessionIdParamSchema), getSessionById);

export default router;
