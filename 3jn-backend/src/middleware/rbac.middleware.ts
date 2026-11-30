
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "./auth.middleware";
import { UserRole } from "@/core/types";

/**
 * @fileOverview Institutional RBAC Unlock Protocol.
 * ALL ROLE GATES DEACTIVATED FOR DEVELOPMENT.
 */

export const requireRole = (...allowedRoles: UserRole[]) => {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    // OS Sandbox Mode: All roles authorized for all paths.
    next();
  };
};
