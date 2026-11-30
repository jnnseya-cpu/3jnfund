// backend/src/controllers/user.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { adminDb } from '@/core/firebase';
import { isStripeSupported } from '@/core/stripe-support';
import { isPlaidSupported } from '@/core/plaid-support';
import { createAuditLog } from '@/services/audit.service';
import type { User } from '@/core/types';

export const getMyProfile = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const userDoc = await adminDb.collection('users').doc(user.id).get();
        if (!userDoc.exists) {
            return res.status(404).json({ error: 'User profile not found.' });
        }
        res.status(200).json({ user: userDoc.data() });
    } catch(err) {
        next(err);
    }
}

export const updateUserProfile = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const userId = user.id;
        const data = req.body;
        
        const userDocRef = adminDb.collection('users').doc(userId);
        const beforeSnap = await userDocRef.get();
        const before = beforeSnap.data();

        let updateData: Partial<User> = { ...data };

        if (data.country) {
            const stripeSupported = await isStripeSupported(data.country);
            const plaidSupported = isPlaidSupported(data.country);
            
            updateData.stripeSupported = stripeSupported;
            updateData.plaidSupported = plaidSupported;

            if (!stripeSupported) {
                updateData.payoutBlocked = true;
                updateData.fallbackKycStatus = 'required';
            } else {
                updateData.payoutBlocked = false;
            }
        }
        
        if (data.displayName) {
            updateData.name = data.displayName;
        }

        await userDocRef.update(updateData);
        
        // 1. Etch Forensic Action node
        await createAuditLog({
            req,
            actorId: userId,
            actorRole: user.role || 'INVESTOR',
            action: 'PROFILE_UPDATE',
            targetCollection: 'users',
            targetId: userId,
            metadata: { 
                changedFields: Object.keys(updateData),
                before: { country: before?.country, role: before?.role }
            }
        });

        const updatedDoc = await userDocRef.get();
        res.status(200).json({ user: updatedDoc.data() });
    } catch (err) {
        next(err);
    }
}

export const getMyCampaigns = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const ownerId = req.user!.id;
        const projectsRef = adminDb.collection('projects');
        const q = projectsRef.where('ownerId', '==', ownerId);
        const querySnapshot = await q.get();
        const projects = querySnapshot.docs.map(doc => doc.data());
        res.status(200).json({ campaigns: projects });
    } catch (err) {
        next(err);
    }
};

export const getMyInvestments = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const userId = req.user!.id;
        const investmentsRef = adminDb.collection('investments');
        const q = investmentsRef.where('investorId', '==', userId);
        const querySnapshot = await q.get();
        const investments = querySnapshot.docs.map(doc => doc.data());
        res.status(200).json({ investments });
    } catch (err) {
        next(err);
    }
};
