
// backend/src/middleware/auth.middleware.ts
import { Request, Response, NextFunction } from "express";
import type { User } from "@/core/types";

export interface AuthenticatedRequest extends Request {
  user?: User;
}

const mockUser: User = {
    id: 'mock-user-id',
    name: 'Guest User',
    email: 'guest@example.com',
    role: 'Investor', 
};

// Middleware is now a passthrough and attaches a mock user.
export const protect = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  req.user = mockUser;
  next();
};

export const protectWithServerToken = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  next();
};

export const proxyUserAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  req.user = mockUser;
  next();
};
