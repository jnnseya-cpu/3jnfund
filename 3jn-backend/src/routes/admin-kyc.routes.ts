// backend/src/routes/admin-kyc.routes.ts
import { Router } from "express";
import { setKycStatus, getPendingKycUsers } from "@/controllers/admin-kyc.controller";
import { requireRole } from "@/middleware/rbac.middleware";

const router = Router();

router.get(
    '/pending',
    requireRole('Admin'),
    getPendingKycUsers
)

/**
 * PATCH /admin/users/:userId/kyc
 * Body: { status: "passed"|"failed", reason?: string }
 */
router.patch(
  "/users/:userId/kyc",
  requireRole("Admin"), // Or a more specific 'ComplianceOfficer' role
  setKycStatus
);

export default router;
