import { Router } from 'express';
import { bulkMatchProjects, getAllUsers, getSubmittedProjects, decideProject, getPayoutReadyCampaigns } from '@/controllers/admin.controller';
import { requireRole } from '@/middleware/rbac.middleware';

const router = Router();

router.post('/match-projects/all', requireRole('Admin'), bulkMatchProjects);
router.get('/users', requireRole('Admin'), getAllUsers);
router.get('/projects/submitted', requireRole('Admin'), getSubmittedProjects);
router.post('/projects/:projectId/decision', requireRole('Admin'), decideProject);
router.get('/payouts/pending', requireRole('Admin', 'AccountingOperator'), getPayoutReadyCampaigns);


export default router;
