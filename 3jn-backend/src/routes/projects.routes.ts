// backend/src/routes/projects.routes.ts
import { Router } from 'express';
import { createProject, submitProject } from '@/controllers/project.controller';
import { requireRole } from '@/middleware/rbac.middleware';
import { requireKycPassed } from '@/middleware/kyc.middleware';

const router = Router();

// This router is for AUTHENTICATED project actions.

// Protected route to create a project
router.post(
    '/', 
    requireRole('PROJECT_OWNER', 'SUPER_ADMIN'), 
    requireKycPassed("publish_project"),
    createProject
);

// Protected route to submit for review
router.post(
    '/:projectId/submit',
    requireRole('PROJECT_OWNER', 'SUPER_ADMIN'),
    submitProject
);

export default router;
