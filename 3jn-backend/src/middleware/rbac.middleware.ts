
// backend/src/middleware/rbac.middleware.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.middleware";
import { UserRole } from "@/core/types";

const BYPASS_AUTH = process.env.BYPASS_AUTH === 'true';

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    // In sandbox mode, all role checks are bypassed.
    if (BYPASS_AUTH) {
        return next();
    }
    
    const userRole = req.user?.role;
    if (!userRole || !allowedRoles.includes(userRole)) {
      return res.status(403).json({ error: "Forbidden: Insufficient permissions" });
    }
    next();
  };
};
