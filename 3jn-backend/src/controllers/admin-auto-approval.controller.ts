
// backend/src/controllers/admin-auto-approval.controller.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "@/middleware/auth.middleware";
import { adminDb } from "@/core/firebase";
import { createAuditLog } from "@/services/audit.service";

/**
 * @fileOverview Controller for AI Auto-Approval History.
 * Test 5: AI request logged and Admin sees provider cost.
 */

export const getAutoApprovalHistory = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb
            .collection("aiRequests")
            .orderBy("createdAt", "desc")
            .limit(50)
            .get();

        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        res.json(items);
    } catch (err) {
        next(err);
    }
};

export const getAutoApprovalStats = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb.collection("aiRequests").get();
        const stats = {
            total: snap.size,
            approved: 0,
            rejected: 0,
            escalated: 0,
            totalProviderCost: 0,
            totalAcuRevenue: 0
        };
        
        snap.forEach(doc => {
            const data = doc.data();
            if (data.status === 'SUCCESS') stats.approved++;
            if (data.status === 'FAILED') stats.rejected++;
            stats.totalProviderCost += (data.providerCost || 0);
            stats.totalAcuRevenue += (data.acuCharged || 0);
        });

        res.json(stats);
    } catch (err) {
        next(err);
    }
};
