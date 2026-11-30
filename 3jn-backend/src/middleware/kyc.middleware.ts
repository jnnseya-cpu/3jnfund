
// backend/src/middleware/kyc.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.middleware";

/**
 * @fileOverview Institutional Compliance Unlock Protocol.
 * ALL KYC/KYB GATES DEACTIVATED FOR DEVELOPMENT.
 */

type KycAction = "publish_project" | "invest";

interface KycOptions {}

export function requireKycPassed(action: KycAction, options: KycOptions = {}) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    // OS Sandbox Mode: All identity nodes verified.
    return next();
  };
}
