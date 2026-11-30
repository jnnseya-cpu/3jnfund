// backend/src/controllers/investment.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { adminDb } from '@/core/firebase';

export const createInvestment = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const { projectId, amount } = req.body;
        const userId = req.user!.id;

        // Basic validation
        if (!projectId || !amount || amount <= 0) {
            return res.status(400).json({ error: 'Missing projectId or invalid amount' });
        }

        const projectRef = adminDb.collection('projects').doc(projectId);
        const projectDoc = await projectRef.get();

        if (!projectDoc.exists) {
            return res.status(404).json({ error: 'Project not found' });
        }
        const project = projectDoc.data();

        const investment = {
            userId,
            projectId,
            amount: parseFloat(amount),
            project: { // Denormalize some project data for easier display
                title: project?.title,
                slug: project?.slug,
                type: project?.type,
                imageUrl: project?.imageUrl,
                imageHint: project?.imageHint,
                repaymentMultiple: project?.repaymentMultiple,
            },
            status: "pending", // Will be updated to 'Active' by webhook upon successful payment
            date: new Date().toISOString(),
            roi: 0,
            ownership: 0,
            repaid: 0,
        };

        const ref = await adminDb.collection("investments").add(investment);
        await ref.update({ id: ref.id });

        res.status(201).json({ id: ref.id, ...investment });
    } catch (err) {
        next(err);
    }
};