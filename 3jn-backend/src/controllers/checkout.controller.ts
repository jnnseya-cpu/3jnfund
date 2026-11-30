// backend/src/controllers/checkout.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { getStripe } from '@/core/stripe';
import { adminDb } from '@/core/firebase';
import { createAuditLog } from '@/services/audit.service';
import { InvestmentNode, Project, User } from '@/core/types';
import { roundToOSStandard } from '../core/utils';

/**
 * @fileOverview Strategic Checkout Orchestrator (V24 Instrumented).
 */

export const createInvestmentCheckoutSession = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const { projectId, investmentAmount } = req.body;

        const userDoc = await adminDb.collection('users').doc(user.id).get();
        const userData = userDoc.data() as User;

        if (!userData || userData.role !== 'INVESTOR') {
            return res.status(403).json({ error: 'FORBIDDEN: Institutional Investor role required.' });
        }

        if (userData.kycStatus !== 'APPROVED' && userData.kycStatus !== 'passed') {
            return res.status(403).json({ error: 'COMPLIANCE_LOCK: KYC verification node must be APPROVED.' });
        }

        const projectRef = adminDb.collection('projects').doc(projectId);
        const projectDoc = await projectRef.get();
        if (!projectDoc.exists) return res.status(404).json({ error: 'ASSET_NOT_FOUND.' });
        const project = projectDoc.data() as Project;

        if (project.status !== 'LIVE') {
            return res.status(403).json({ error: 'ASSET_LOCKED: Discovery node is not in LIVE status.' });
        }

        const commitPrincipal = roundToOSStandard(parseFloat(investmentAmount));
        const processingFee = roundToOSStandard(commitPrincipal * 0.02);
        const totalCharge = commitPrincipal + processingFee;
        const equityAlpha = roundToOSStandard((commitPrincipal / project.fundingTarget) * 49);

        const investmentId = `inv_${Date.now()}`;
        const investment: InvestmentNode = {
            id: investmentId,
            investmentId,
            investorId: user.id,
            projectId,
            projectOwnerId: project.ownerId,
            investmentAmount: commitPrincipal,
            investorProcessingFeeRate: 0.02,
            investorProcessingFeeAmount: processingFee,
            totalInvestorCharge: totalCharge,
            equityPercentagePurchased: equityAlpha,
            status: 'PAYMENT_PENDING',
            stripeCheckoutSessionId: null,
            stripePaymentIntentId: null,
            createdAt: new Date(),
            paidAt: null, failedAt: null, refundedAt: null, releasedAt: null,
            project: { title: project.title, slug: project.slug, type: project.type, imageUrl: project.imageUrl, imageHint: project.imageHint }
        };

        const stripe = await getStripe();
        const session = await stripe.checkout.sessions.create({
            mode: 'payment',
            payment_method_types: ['card'],
            customer_email: user.email,
            line_items: [{
                price_data: {
                    currency: project.currency.toLowerCase() || 'gbp',
                    product_data: { name: `Capital Node Commitment: ${project.title}` },
                    unit_amount: totalCharge * 100,
                },
                quantity: 1,
            }],
            metadata: { investmentId, projectId, investorId: user.id, amount: String(commitPrincipal), equity: String(equityAlpha) },
            success_url: `${process.env.FRONTEND_URL}/success?investmentId=${investmentId}`,
            cancel_url: `${process.env.FRONTEND_URL}/projects/${project.slug}`,
        });

        investment.stripeCheckoutSessionId = session.id;
        await adminDb.collection('investments').doc(investmentId).set(investment);

        // 1. Etch Capital Intent node
        await createAuditLog({
            req,
            actorId: user.id,
            actorRole: 'INVESTOR',
            action: 'INVESTMENT_CREATED',
            targetCollection: 'investments',
            targetId: investmentId,
            metadata: { amount: commitPrincipal, projectId }
        });

        res.json({ id: session.id, url: session.url });

    } catch (err) {
        next(err);
    }
};
