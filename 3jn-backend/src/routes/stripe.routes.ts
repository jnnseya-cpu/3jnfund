import { Router } from 'express';
import express from 'express';
import { createConnectedAccount, createOnboardingLink, stripeWebhook, refreshStripeStatus } from '@/controllers/stripe.controller';
import { requireRole } from '@/middleware/rbac.middleware';
import { protect } from '@/middleware/auth.middleware';

const router = Router();

/**
 * @fileOverview Institutional Stripe Gateway Routes.
 */

// Protected Onboarding Nodes
router.post('/create-connected-account', protect, requireRole('PROJECT_OWNER', 'SUPER_ADMIN'), createConnectedAccount);
router.post('/create-onboarding-link', protect, requireRole('PROJECT_OWNER', 'SUPER_ADMIN'), createOnboardingLink);
router.get('/refresh-status', protect, refreshStripeStatus);

// Stripe webhook is called by Stripe. This route uses a raw body parser.
router.post('/webhook', express.raw({type: 'application/json'}), stripeWebhook);

export default router;
