
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "@/middleware/auth.middleware";
import { adminDb } from "@/core/firebase";

/**
 * @fileOverview Controller for SuperAdmin manual overrides.
 */

export const manualOverride = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const { type, entityId, newStatus, reason } = req.body;
        const actor = req.user!;

        const collection = 
            type === "project" ? "projects" 
            : type === "payout" ? "payouts" 
            : type === "kyc" ? "users"
            : null;

        if (!collection) return res.status(400).json({ error: "Unsupported override type" });

        const ref = adminDb.collection(collection).doc(entityId);
        await ref.set({
            status: newStatus,
            override: {
                by: actor.id,
                role: actor.role,
                reason,
                at: new Date()
            }
        }, { merge: true });

        res.json({ success: true });
    } catch (err) {
        next(err);
    }
};
