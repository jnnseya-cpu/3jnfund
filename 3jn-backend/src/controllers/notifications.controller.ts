// backend/src/controllers/notifications.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { adminDb } from '@/core/firebase';

/**
 * @fileOverview Notifications Telemetry Controller.
 * Ingests live notification nodes for the authenticated stakeholder.
 * Optimized: Performs in-memory sorting to avoid index-required latency nodes.
 */

export const getNotifications = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        
        // Query institutional notification ledger - Simplified to avoid index gate
        const snap = await adminDb.collection('notifications')
            .where('userId', '==', user.id)
            .limit(100) 
            .get();

        const notifications = snap.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));

        // In-memory sort (SIRR Protocol: Recency first)
        notifications.sort((a: any, b: any) => {
            const dateA = a.date ? new Date(a.date).getTime() : 0;
            const dateB = b.date ? new Date(b.date).getTime() : 0;
            return dateB - dateA;
        });

        res.status(200).json(notifications.slice(0, 20));
    } catch (err) {
        console.error("OS_NOTIF_CONTROLLER_FAULT:", err);
        next(err);
    }
};
