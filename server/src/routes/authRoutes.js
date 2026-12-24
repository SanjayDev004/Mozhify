import { Router } from 'express';
import { getMe, login, register } from '../controllers/authController.js';
import { requireAuth } from '../middleware/authMiddleware.js';
import { loginSchema, registerSchema } from '../middleware/schemas.js';
import { validate } from '../middleware/validateMiddleware.js';

const router = Router();

router.post('/register', validate(registerSchema), register);
router.post('/login', validate(loginSchema), login);
router.get('/me', requireAuth, getMe);

export default router;
