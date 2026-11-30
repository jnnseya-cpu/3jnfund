// backend/src/middleware/kyc.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.middleware";

type KycAction = "publish_project" | "invest";

interface KycOptions {}

// KYC middleware is now a passthrough.
export function requireKycPassed(action: KycAction, options: KycOptions = {}) {
  return async (
    req: AuthenticatedRequest,
    res: Response,
    next: NextFunction
  ) => {
    return next();
  };
}
