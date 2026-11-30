
// backend/src/routes/checkout.routes.ts
import { Router } from 'express';
import { createInvestmentCheckoutSession } from '@/controllers/checkout.controller';
import { protect } from '@/middleware/auth.middleware';

const router = Router();

/**
 * @fileOverview Strategic Capital Transit Routes.
 */

router.post('/create-session', protect, createInvestmentCheckoutSession);

export default router;
