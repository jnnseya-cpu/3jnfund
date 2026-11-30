
// backend/src/controllers/auth.controller.ts
import { Request, Response, NextFunction } from 'express';

/**
 * @fileOverview Sandbox Authentication Logic.
 * DEACTIVATED: Returns SUCCESS nodes without Firebase validation.
 */

export const signup = async (req: Request, res: Response, next: NextFunction) => {
    res.status(201).json({ status: 'success', message: 'Sandbox node authorized.' });
}

export const login = async (req: Request, res: Response, next: NextFunction) => {
    res.status(200).json({ status: 'success', message: 'Sandbox node authorized.' });
};

export const logout = (req: Request, res: Response, next: NextFunction) => {
    res.status(200).json({ status: 'success' });
};
