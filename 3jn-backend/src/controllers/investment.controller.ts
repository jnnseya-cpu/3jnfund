// backend/src/controllers/investment.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { adminDb } from '@/core/firebase';
import { InvestmentNode, Project, User } from '@/core/types';

/**
 * @fileOverview Sovereign Investment Engine V10.
 * Enforces server-authoritative integer math and institutional guardrails.
 */

export const createInvestment = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const { projectId, amount } = req.body;
        const actor = req.user!;

        // --- 1. Stakeholder Validation Node ---
        const userDoc = await adminDb.collection('users').doc(actor.id).get();
        if (!userDoc.exists) return res.status(404).json({ error: 'USER_NODE_NOT_FOUND' });
        const userData = userDoc.data() as User;

        if (userData.profileStatus !== 'COMPLETE') {
            return res.status(403).json({ error: 'GOVERNANCE_LOCK: Profile completion node required.' });
        }

        if (userData.kycStatus !== 'APPROVED') {
            return res.status(403).json({ error: 'COMPLIANCE_LOCK: KYC verification node must be APPROVED.' });
        }

        // --- 2. Asset Validation Node ---
        if (!projectId || !amount || amount <= 0) {
            return res.status(400).json({ error: 'INVALID_COMMITMENT: Missing or zero node capital.' });
        }

        const projectRef = adminDb.collection('projects').doc(projectId);
        const projectDoc = await projectRef.get();

        if (!projectDoc.exists) {
            return res.status(404).json({ error: 'ASSET_NOT_FOUND' });
        }
        const project = projectDoc.data() as Project;

        if (project.status !== 'LIVE') {
            return res.status(403).json({ error: 'ASSET_LOCKED: Discovery node is not in LIVE status.' });
        }

        // --- 3. Institutional Math Engine (Integer Core V5) ---
        const investmentAmount = Math.round(parseFloat(amount));
        const fundingTarget = project.fundingTarget || 1;
        
        // investorProcessingFeeAmount = investmentAmount * 0.02
        const investorProcessingFeeAmount = Math.round(investmentAmount * 0.02);
        
        // totalInvestorCharge = investmentAmount + investorProcessingFeeAmount
        const totalInvestorCharge = investmentAmount + investorProcessingFeeAmount;

        // equityPercentagePurchased = (investmentAmount / fundingTarget) * 49 (Integer Only)
        const equityPercentagePurchased = Math.round((investmentAmount / fundingTarget) * 49);

        // --- 4. Sovereignty Guardrails ---
        if (investmentAmount < project.minimumInvestmentAmount) {
            return res.status(403).json({ error: `GOVERNANCE_VIOLATION: Minimum commitment node is ${project.minimumInvestmentAmount}.` });
        }

        if (equityPercentagePurchased < 1) {
            return res.status(403).json({ error: 'GOVERNANCE_VIOLATION: Investment too small for 1% equity node.' });
        }

        if (equityPercentagePurchased > 15) {
            return res.status(403).json({ error: 'GOVERNANCE_VIOLATION: Single investor cap 15% exceeded.' });
        }

        const currentRaisedEquity = project.raisedEquity || 0;
        if (currentRaisedEquity + equityPercentagePurchased > 49) {
             return res.status(403).json({ error: 'GOVERNANCE_VIOLATION: Collective investor ceiling of 49% reached.' });
        }

        // --- 5. Lifecycle Initialization ---
        const timestamp = new Date();
        const investmentId = `inv_${Date.now()}`;
        
        const investment: InvestmentNode = {
            id: investmentId,
            investmentId,
            investorId: actor.id,
            projectId,
            projectOwnerId: project.ownerId,
            investmentAmount,
            investorProcessingFeeRate: 0.02,
            investorProcessingFeeAmount,
            totalInvestorCharge,
            equityPercentagePurchased,
            status: "CREATED",
            stripeCheckoutSessionId: null,
            stripePaymentIntentId: null,
            createdAt: timestamp,
            paidAt: null,
            failedAt: null,
            refundedAt: null,
            releasedAt: null,
            project: { 
                title: project.title,
                slug: project.slug,
                type: project.type,
                imageUrl: project.imageUrl,
                imageHint: project.imageHint,
            }
        };

        await adminDb.collection("investments").doc(investmentId).set(investment);

        // --- 6. Forensic Audit Log ---
        await adminDb.collection('auditLogs').add({
            action: 'INVESTMENT_INTENT_CREATED',
            actorUid: actor.id,
            entityId: investmentId,
            entityType: 'INVESTMENT',
            riskLevel: 'LOW',
            timestamp: timestamp.toISOString(),
            metadata: { investmentAmount, equityPercentagePurchased }
        });

        res.status(201).json(investment);
    } catch (err) {
        next(err);
    }
};
