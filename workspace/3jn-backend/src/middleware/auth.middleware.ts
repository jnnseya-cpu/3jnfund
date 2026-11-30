// backend/src/middleware/auth.middleware.ts
import { Request, Response, NextFunction } from "express";
import { adminAuth } from "@/core/firebase";
import type { User } from "@/core/types";

export interface AuthenticatedRequest extends Request {
  user?: User;
}

const MOCK_USER: User = {
    id: 'mock-user-id',
    name: 'Mock User',
    email: 'mock@example.com',
    role: 'Investor', 
};

// When running in a bypass-auth environment, this middleware will simply
// attach a mock user to every request.
const BYPASS_AUTH = process.env.BYPASS_AUTH === 'true';

export const protect = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  if (BYPASS_AUTH) {
    req.user = MOCK_USER;
    return next();
  }

  const sessionCookie = req.cookies.session || "";
  if (!sessionCookie) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const decodedClaims = await adminAuth.verifySessionCookie(sessionCookie, true);
    req.user = {
      id: decodedClaims.uid,
      email: decodedClaims.email || '',
      name: decodedClaims.name || '',
      role: decodedClaims.role || 'Investor'
    };
    next();
  } catch (error) {
    res.status(401).json({ error: "Unauthorized" });
  }
};

export const protectWithServerToken = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const serverToken = req.headers['x-server-token'] as string;
  if (serverToken !== process.env.BACKEND_TO_BACKEND_SECRET) {
     return res.status(401).json({ error: 'Unauthorized server access' });
  }

  // The caller can provide a mock user ID for testing purposes
  const userId = req.body.userId || 'mock-server-user';
  req.user = {
    id: userId,
    email: `${userId}@server.com`,
    name: 'Server Process',
    role: 'SuperAdmin' // Server processes have the highest privilege
  }

  next();
};

export const proxyUserAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  // This middleware is designed for Firebase Functions to proxy user auth.
  // The function verifies the user token and passes the UID in the body.
  const { userId } = req.body;
  if (!userId) {
     return res.status(400).json({ error: 'Missing userId in proxied request' });
  }

  req.user = {
    id: userId,
    email: 'proxied@user.com', // This info isn't passed, can be looked up if needed
    name: 'Proxied User',
    role: 'Investor', // Role would need to be looked up
  };
  next();
};
