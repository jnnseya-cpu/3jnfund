// backend/src/controllers/admin-kyc.controller.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "@/middleware/auth.middleware";
import { adminDb } from "@/core/firebase";
import { createAuditLog } from "@/services/audit.service";
import { KycApplication } from "@/core/types";

/**
 * @fileOverview Institutional Compliance Review Logic (V24 Instrumented).
 * Synchronizes identity nodes and triggers stakeholder audit logs.
 */

export const getPendingKycApplications = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb
            .collection("kycApplications")
            .where("status", "==", "SUBMITTED")
            .orderBy("submittedAt", "asc")
            .limit(100)
            .get();

        const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        res.json({ applications: items });
    } catch (err) {
        next(err);
    }
};

export const reviewKycApplication = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const { applicationId } = req.params;
        const { status, adminNotes } = req.body as {
            status: "APPROVED" | "REJECTED";
            adminNotes?: string;
        };

        if (!["APPROVED", "REJECTED"].includes(status)) {
            return res.status(400).json({ error: "INVALID_REVIEW_STATUS" });
        }

        const appRef = adminDb.collection("kycApplications").doc(applicationId);
        const appSnap = await appRef.get();

        if (!appSnap.exists) {
            return res.status(404).json({ error: "KYC_NODE_NOT_FOUND" });
        }

        const appData = appSnap.data() as KycApplication;
        const userId = appData.userId;
        const timestamp = new Date().toISOString();
        const reviewerId = user.id;

        await adminDb.runTransaction(async (transaction) => {
            transaction.update(appRef, {
                status: status,
                reviewedBy: reviewerId,
                reviewedAt: timestamp,
                adminNotes: adminNotes || "",
                updatedAt: timestamp
            });

            const userRef = adminDb.collection("users").doc(userId);
            transaction.update(userRef, {
                kycStatus: status === 'APPROVED' ? 'passed' : 'failed',
                updatedAt: timestamp
            });

            const notifRef = adminDb.collection("notifications").doc();
            transaction.set(notifRef, {
                userId,
                title: status === 'APPROVED' ? 'Identity Node Verified' : 'Identity Verification Flagged',
                description: status === 'APPROVED' 
                    ? 'Compliance run complete. Capital deployment nodes authorized.' 
                    : `Identity node flagged for review. Notes: ${adminNotes || 'Institutional standard breach.'}`,
                date: timestamp,
                read: false
            });
        });

        // 1. Etch Institutional Review Node
        await createAuditLog({
            req,
            actorId: reviewerId,
            actorRole: user.role || 'ADMIN',
            action: status === 'APPROVED' ? 'KYC_APPROVED' : 'KYC_REJECTED',
            targetCollection: 'kycApplications',
            targetId: applicationId,
            metadata: { 
                stakeholderId: userId,
                notes: adminNotes 
            }
        });

        res.json({ ok: true, status });
    } catch (err) {
        next(err);
    }
};
