// backend/src/routes/admin-kyc.routes.ts
import { Router } from "express";
import { reviewKycApplication, getPendingKycApplications } from "@/controllers/admin-kyc.controller";
import { requireRole } from "@/middleware/rbac.middleware";

const router = Router();

/**
 * @fileOverview Institutional KYC Review Routes.
 * Restricted to ADMIN and SUPER_ADMIN roles.
 */

router.get(
    '/pending',
    requireRole('ADMIN', 'SUPER_ADMIN'),
    getPendingKycApplications
);

router.patch(
  "/applications/:applicationId/review",
  requireRole('ADMIN', 'SUPER_ADMIN'),
  reviewKycApplication
);

export default router;
