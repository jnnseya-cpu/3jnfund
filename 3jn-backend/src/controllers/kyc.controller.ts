// backend/src/controllers/kyc.controller.ts
import { Response, NextFunction } from "express";
import { AuthenticatedRequest } from "@/middleware/auth.middleware";
import { adminDb } from "@/core/firebase";
import { createAuditLog } from "@/services/audit.service";
import { logHealthEvent } from "@/services/system-health.service";
import { KycApplication } from "@/core/types";

/**
 * @fileOverview User KYC Ingestion Controller (V24 Instrumented).
 * Enforces atomic creation of compliance ledger nodes and audit etching.
 */

export const submitKycApplication = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const { 
            firstName, 
            lastName, 
            dateOfBirth, 
            address, 
            country, 
            documentType, 
            documentFrontUrl, 
            documentBackUrl, 
            proofOfAddressUrl, 
            selfieUrl 
        } = req.body;

        if (!firstName || !lastName || !documentFrontUrl || !selfieUrl) {
            return res.status(400).json({ error: "MISSING_MANDATORY_KYC_NODES" });
        }

        const kycId = `kyc_${Date.now()}`;
        const timestamp = new Date().toISOString();

        const application: KycApplication = {
            kycId,
            userId: user.id,
            userRole: user.role || 'INVESTOR',
            status: "SUBMITTED",
            firstName,
            lastName,
            dateOfBirth: dateOfBirth || '',
            address: address || '',
            country: country || '',
            documentType: documentType || 'PASSPORT',
            documentFrontUrl,
            documentBackUrl: documentBackUrl || '',
            proofOfAddressUrl: proofOfAddressUrl || '',
            selfieUrl,
            adminNotes: null,
            reviewedBy: null,
            submittedAt: timestamp,
            reviewedAt: null,
            createdAt: timestamp,
            updatedAt: timestamp,
        };

        const start = Date.now();

        await adminDb.runTransaction(async (transaction) => {
            const appRef = adminDb.collection("kycApplications").doc(kycId);
            transaction.set(appRef, application);

            const userRef = adminDb.collection("users").doc(user.id);
            transaction.update(userRef, {
                kycStatus: "SUBMITTED",
                updatedAt: timestamp
            });

            const taskRef = adminDb.collection("adminTasks").doc();
            transaction.set(taskRef, {
                id: taskRef.id,
                type: 'KYC_REVIEW',
                entityId: kycId,
                userId: user.id,
                title: `Compliance Review: ${firstName} ${lastName}`,
                status: 'PENDING',
                priority: 'HIGH',
                createdAt: timestamp
            });
        });

        // 1. Etch Institutional Forensic Node
        await createAuditLog({
            req,
            actorId: user.id,
            actorRole: user.role || 'INVESTOR',
            action: 'KYC_SUBMITTED',
            targetCollection: 'kycApplications',
            targetId: kycId,
            metadata: { documentType, country }
        });

        // 2. Log Binary Transit Health
        await logHealthEvent({
            category: 'STORAGE',
            status: 'SUCCESS',
            latencyMs: Date.now() - start,
            metadata: { type: 'KYC_UPLOAD', kycId }
        });

        res.status(201).json(application);
    } catch (err: any) {
        await logHealthEvent({
            category: 'STORAGE',
            status: 'FAILURE',
            message: `KYC transit failure: ${err.message}`,
            metadata: { userId: req.user?.id }
        });
        next(err);
    }
};

export const getMyKycStatus = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const snap = await adminDb
            .collection("kycApplications")
            .where("userId", "==", user.id)
            .orderBy("submittedAt", "desc")
            .limit(1)
            .get();

        if (snap.empty) {
            return res.json({ status: "NOT_STARTED" });
        }

        res.json(snap.docs[0].data());
    } catch (err) {
        next(err);
    }
};

export const createKycSession = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    res.status(200).json({ message: "Legacy node" });
};

export const kycWebhook = async (req: Request, res: Response, next: NextFunction) => {
    res.status(200).json({ received: true });
};
