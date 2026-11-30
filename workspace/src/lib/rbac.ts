// src/lib/rbac.ts
import type { UserRole } from "./types";

/**
 * @fileOverview Institutional Role Hierarchy (Integer Core).
 * Defines the strategic priority of user roles.
 */

const ROLE_HIERARCHY: Record<UserRole, number> = {
  INVESTOR: 1,
  PROJECT_OWNER: 1,
  SUPPORT: 2,
  ACCOUNTING_OPERATOR: 2,
  COMPLIANCE_OFFICER: 2,
  ADMIN: 3,
  SUPER_ADMIN: 4,
};

/**
 * Determines if a user node has the required authority for a strategic component.
 */
export function hasRole(
  user: { role?: UserRole | string | null } | null,
  requiredRole: UserRole
): boolean {
  if (!user?.role) return false;
  
  const userRole = user.role.toUpperCase() as UserRole;
  const userLevel = ROLE_HIERARCHY[userRole] || 0;
  const requiredLevel = ROLE_HIERARCHY[requiredRole] || 99;
  
  return userLevel >= requiredLevel;
}
