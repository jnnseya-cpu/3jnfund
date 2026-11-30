// backend/src/routes/api.ts
import { Router } from 'express';
import authRouter from './auth.routes';
import projectsRouter from './projects.routes';
import userRouter from './user.routes';
import adminRouter from './admin.routes';
import notificationsRouter from './notifications.routes';
import stripeRouter from './stripe.routes';
import plaidRouter from './plaid.routes';
import checkoutRouter from './checkout.routes';
import adminKycRouter from './admin-kyc.routes';
import adminNewslettersRouter from './admin-newsletters.routes';
import fallbackKycRouter from './fallback-kyc.routes';
import adminFallbackKycRouter from './admin-fallback-kyc.routes';
import kycRouter from './kyc.routes';
import { protect } from '@/middleware/auth.middleware';
import { getProjects, getProjectBySlug } from '@/controllers/project.controller';
import adminOverridesRouter from './admin-overrides.routes';
import retrainFeedbackRouter from './retrain-feedback.routes';
import complianceSummaryRouter from './compliance-summary.routes';
import adminAutoApprovalRouter from './admin-auto-approval.routes';
import investmentsRouter from './investments.routes';

const router = Router();

// --- PUBLIC ROUTES ---
// Publicly accessible endpoints for general data.
router.get('/projects', getProjects);
router.get('/projects/:slug', getProjectBySlug);


// --- WEBHOOK ROUTES ---
// Webhooks need special handling for raw body parsing. This router is used before the main JSON parser.
// Note: The body parser is now applied in the specific router file (e.g., stripe.routes.ts)
// to avoid conflicts.
router.use('/webhooks/stripe', stripeRouter);
router.use('/webhooks/kyc', kycRouter);


// --- AUTHENTICATION ROUTES ---
// Handles login, signup, and session management.
router.use('/auth', authRouter);


// --- USER-FACING PROTECTED ROUTES ---
// All routes below this require a valid user session.
router.use(protect);

router.use('/user', userRouter);
router.use('/investments', investmentsRouter);
router.use('/kyc/fallback', fallbackKycRouter);
router.use('/notifications', notificationsRouter);
router.use('/plaid', plaidRouter);
router.use('/checkout', checkoutRouter);
// This must come after the public '/projects' routes
router.use('/projects', projectsRouter); 

// --- ADMIN PROTECTED ROUTES ---
// All routes in this section require a valid user session and appropriate admin roles.
router.use('/admin', adminRouter);
router.use('/admin/kyc', adminKycRouter);
router.use('/admin/newsletters', adminNewslettersRouter);
router.use('/admin/fallback-kyc', adminFallbackKycRouter);
router.use('/admin/overrides', adminOverridesRouter);
router.use('/admin/retrain-feedback', retrainFeedbackRouter);
router.use('/admin/compliance-summary', complianceSummaryRouter);
router.use('/admin/auto-approval', adminAutoApprovalRouter);


export default router;
