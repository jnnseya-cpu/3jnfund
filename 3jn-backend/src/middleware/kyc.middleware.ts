// backend/src/middleware/kyc.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.middleware";
import { adminDb } from "@/core/firebase";

type KycAction = "publish_project" | "invest";

interface KycOptions {}

export function requireKycPassed(action: KycAction, options: KycOptions = {}) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    const user = req.user;
    if (!user) {
        return res.status(401).json({ error: "Unauthorized" });
    }

    // This is a temporary bypass for sandbox mode.
    // In production, this should be removed or behind a feature flag.
    if (process.env.BYPASS_AUTH === 'true') {
        return next();
    }
    
    // Fetch the user's latest KYC status from Firestore
    const userDoc = await adminDb.collection('users').doc(user.id).get();
    const kycStatus = userDoc.data()?.kycStatus;

    if (!kycStatus || kycStatus !== 'passed') {
        return res.status(403).json({
            error: "KYC verification is required for this action.",
            code: "KYC_REQUIRED",
        });
    }

    return next();
  };
}
