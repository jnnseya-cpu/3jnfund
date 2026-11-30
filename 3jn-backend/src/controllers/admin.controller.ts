
// backend/src/controllers/admin.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { adminDb } from '@/core/firebase';
import * as admin from 'firebase-admin';
import { createAuditLog } from '@/services/audit.service';
import { getHealthTelemetry } from '@/services/system-health.service';
import type { AdminTelemetry, Project, User } from '@/core/types';
import { roundToOSStandard } from '../core/utils';

/**
 * @fileOverview Intelligence OS Admin Command Node V24.
 * Instrumented with high-fidelity forensic audit logging and real-time telemetry.
 */

export const getGlobalTelemetry = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const usersSnap = await adminDb.collection('users').get();
        const projectsSnap = await adminDb.collection('projects').get();
        const kycSnap = await adminDb.collection('kycApplications').where('status', '==', 'SUBMITTED').get();
        
        const investmentsSnap = await adminDb.collection('investments').where('status', '==', 'PAID').get();
        let totalVolume = 0;
        investmentsSnap.forEach(doc => totalVolume += (doc.data().investmentAmount || 0));

        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const aiSnap = await adminDb.collection('aiRequests')
            .where('createdAt', '>=', admin.firestore.Timestamp.fromDate(startOfDay))
            .get();

        let aiCostToday = 0;
        let acuConsumedToday = 0;
        aiSnap.forEach(doc => {
            const data = doc.data();
            aiCostToday += (data.providerCost || 0);
            acuConsumedToday += (data.acuCharged || 0);
        });

        const telemetry: AdminTelemetry = {
            totalUsers: usersSnap.size,
            totalProjectOwners: usersSnap.docs.filter(d => d.data().role === 'PROJECT_OWNER').length,
            totalInvestors: usersSnap.docs.filter(d => d.data().role === 'INVESTOR').length,
            pendingKycCount: kycSnap.size,
            pendingProjectCount: projectsSnap.docs.filter(d => d.data().status === 'SUBMITTED').length,
            totalInvestmentVolume: totalVolume,
            aiCostToday: Math.round(aiCostToday * 100) / 100,
            acuConsumedToday: Math.round(acuConsumedToday),
            totalAum: totalVolume, 
            commissionRevenue: roundToOSStandard(totalVolume * 0.05),
            activeAssets: projectsSnap.docs.filter(d => d.data().status === 'LIVE').length,
            verifiedStakeholders: usersSnap.docs.filter(d => d.data().kycStatus === 'passed' || d.data().kycStatus === 'APPROVED').length,
            aiProviderCostCents: Math.round(aiCostToday * 100),
            acuRevenue: Math.round(acuConsumedToday * 0.01)
        };

        res.json(telemetry);
    } catch (err) {
        next(err);
    }
};

export const getSystemHealthTelemetry = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const telemetry = await getHealthTelemetry();
        res.json(telemetry);
    } catch (err) {
        next(err);
    }
};

export const decideProject = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const { projectId } = req.params;
        const { decision, notes } = req.body;

        if (!['LIVE', 'REJECTED'].includes(decision)) {
            return res.status(400).json({ error: 'INVALID_OS_DECISION_NODE' });
        }

        const projectRef = adminDb.collection('projects').doc(projectId);
        const timestamp = new Date().toISOString();
        
        await projectRef.update({ 
            status: decision,
            'adminReview.decision': decision,
            'adminReview.reviewedBy': user.id,
            'adminReview.reviewedAt': timestamp,
            'adminReview.notes': notes || '',
            updatedAt: timestamp,
            liveAt: decision === 'LIVE' ? timestamp : null
        });

        await createAuditLog({
            req,
            actorId: user.id,
            actorRole: user.role || 'ADMIN',
            action: decision === 'LIVE' ? 'PROJECT_APPROVED' : 'PROJECT_REJECTED',
            targetCollection: 'projects',
            targetId: projectId,
            metadata: { notes }
        });

        res.status(200).json({ message: `Node authorized: ${decision}` });
    } catch (err) {
        next(err);
    }
};

export const getAllUsers = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb.collection('users').orderBy('createdAt', 'desc').limit(200).get();
        const users = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        res.status(200).json({ users });
    } catch (err) {
        next(err);
    }
};

export const getSubmittedProjects = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snapshot = await adminDb.collection('projects')
            .where('status', '==', 'SUBMITTED')
            .orderBy('submittedAt', 'desc')
            .get();
        const projects = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        res.status(200).json({ projects });
    } catch (err) {
        next(err);
    }
};

export const getInvestmentLedger = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb.collection('investments').orderBy('createdAt', 'desc').limit(100).get();
        const items = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        res.json({ investments: items });
    } catch (err) {
        next(err);
    }
};

export const getAiMetrics = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb.collection('aiRequests').orderBy('createdAt', 'desc').limit(100).get();
        const requests = snap.docs.map(d => d.data());
        res.json({ requests });
    } catch (err) {
        next(err);
    }
};

export const getGlobalAuditLogs = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb.collection('auditLogs').orderBy('createdAt', 'desc').limit(100).get();
        const logs = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        res.json({ logs });
    } catch (err) {
        next(err);
    }
};

export const getStripeAccountsTelemetry = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snap = await adminDb.collection('users').where('stripeConnectedAccountId', '!=', null).get();
        const accounts = snap.docs.map(doc => {
            const d = doc.data();
            return {
                userId: d.id,
                email: d.email,
                accountId: d.stripeConnectedAccountId,
                status: d.stripeConnectStatus,
                payoutBlocked: d.payoutBlocked
            };
        });
        res.json({ accounts });
    } catch (err) {
        next(err);
    }
};
