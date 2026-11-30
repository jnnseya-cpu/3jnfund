// backend/src/routes/admin.routes.ts
import { Router } from 'express';
import { 
    getAllUsers, 
    getSubmittedProjects, 
    decideProject, 
    getGlobalTelemetry,
    getInvestmentLedger,
    getStripeAccountsTelemetry,
    getCapTableDetails,
    getAiMetrics,
    getGlobalAuditLogs,
    getSystemHealthTelemetry
} from '@/controllers/admin.controller';
import { requireRole } from '@/middleware/rbac.middleware';

const router = Router();

/**
 * @fileOverview Intelligence OS Admin Routes V23.
 * Mounting high-alpha administrative command nodes.
 */

router.get('/telemetry', requireRole('ADMIN', 'SUPER_ADMIN'), getGlobalTelemetry);
router.get('/users', requireRole('ADMIN', 'SUPER_ADMIN'), getAllUsers);
router.get('/projects/submitted', requireRole('ADMIN', 'SUPER_ADMIN'), getSubmittedProjects);
router.post('/projects/:projectId/decision', requireRole('ADMIN', 'SUPER_ADMIN'), decideProject);

// --- Institutional Command Node Routes ---
router.get('/investments/ledger', requireRole('ADMIN', 'SUPER_ADMIN'), getInvestmentLedger);
router.get('/stripe/monitor', requireRole('ADMIN', 'SUPER_ADMIN'), getStripeAccountsTelemetry);
router.get('/projects/:projectId/cap-table', requireRole('ADMIN', 'SUPER_ADMIN'), getCapTableDetails);
router.get('/ai/metrics', requireRole('ADMIN', 'SUPER_ADMIN'), getAiMetrics);
router.get('/audit/logs', requireRole('ADMIN', 'SUPER_ADMIN'), getGlobalAuditLogs);
router.get('/health', requireRole('ADMIN', 'SUPER_ADMIN'), getSystemHealthTelemetry);

export default router;
