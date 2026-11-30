// backend/src/routes/kyc.routes.ts
import { Router } from "express";
import { submitKycApplication, getMyKycStatus, createKycSession, kycWebhook } from "@/controllers/kyc.controller";
import { protect } from "@/middleware/auth.middleware";

const router = Router();

/**
 * @fileOverview User KYC Ingestion Routes.
 */

// Protected Submission Nodes
router.get("/status", protect, getMyKycStatus);
router.post("/submit", protect, submitKycApplication);
router.post("/session", protect, createKycSession);

// Public Webhook Node
router.post("/webhook/:provider", kycWebhook);

export default router;
