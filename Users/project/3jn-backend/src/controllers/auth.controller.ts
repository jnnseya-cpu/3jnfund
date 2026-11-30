
// backend/src/controllers/auth.controller.ts
import { Request, Response } from "express";

// All functions are now no-ops as authentication is removed.

export const signup = (req: Request, res: Response) => {
  res.status(200).json({ status: "success", message: "Auth disabled." });
};

export const login = (req: Request, res: Response) => {
  res.status(200).json({ status: "success", message: "Auth disabled." });
};

export const logout = (req: Request, res: Response) => {
  res.clearCookie("session");
  res.status(200).json({ status: "success", message: "Auth disabled." });
};
