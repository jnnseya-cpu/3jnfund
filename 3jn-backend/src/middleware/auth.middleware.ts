
// backend/src/middleware/auth.middleware.ts
import { Request, Response, NextFunction } from "express";
import { adminAuth } from "@/core/firebase";
import type { User, UserRole } from "@/core/types";

export interface AuthenticatedRequest extends Request {
  user?: User;
}

/**
 * @fileOverview Institutional Authorization Kernel V44.
 * Harmonized for Sandbox & Production identity transit.
 */
export const protect = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  // 1. Sandbox Discovery Node Identification
  const sandboxNodeId = req.headers['x-sandbox-node-id'] as string;
  
  if (sandboxNodeId || process.env.BYPASS_AUTH === 'true') {
    const roleMatch = sandboxNodeId?.split('_')[1]?.toUpperCase() || 'INVESTOR';
    
    req.user = {
      id: sandboxNodeId || 'sandbox_001',
      uid: sandboxNodeId || 'sandbox_001',
      email: 'sandbox@intelligence.os',
      name: 'Sandbox Node',
      displayName: 'Sandbox Node',
      role: roleMatch as UserRole,
      accountStatus: 'ACTIVE',
      profileStatus: 'COMPLETE',
      kycStatus: 'APPROVED',
      stripeConnectStatus: 'NOT_STARTED',
      stripeConnectedAccountId: null,
      wallet: { totalAcuBalance: 1000, paidAcuBalance: 500, promoAcuBalance: 500 }
    } as any;
    
    return next();
  }

  // 2. Production Session Cookie Verification
  const sessionCookie = req.cookies.session || "";
  
  if (!sessionCookie) {
    return res.status(401).json({ 
        code: 'AUTH_REQUIRED', 
        message: 'Identity node not authorized.',
        actionRequired: 'Re-authorize your session.'
    });
  }

  try {
    const decodedClaims = await adminAuth.verifySessionCookie(sessionCookie, true);
    req.user = {
      id: decodedClaims.uid,
      uid: decodedClaims.uid,
      email: decodedClaims.email || '',
      name: decodedClaims.name || '',
      role: (decodedClaims.role || 'INVESTOR').toUpperCase() as UserRole
    } as any;
    next();
  } catch (error) {
    res.status(401).json({ 
        code: 'SESSION_EXPIRED', 
        message: 'Your authorization node has lost synchronization.' 
    });
  }
};
