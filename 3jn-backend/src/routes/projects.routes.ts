// backend/src/routes/projects.routes.ts
import { Router } from 'express';
import { createProject } from '@/controllers/project.controller';
import { requireRole } from '@/middleware/rbac.middleware';
import { requireKycPassed } from '@/middleware/kyc.middleware';

const router = Router();

// This router is for AUTHENTICATED project actions.
// Public fetching is handled in api.ts

// Protected route to create a project
router.post(
    '/', 
    requireRole('ProjectOwner'), 
    requireKycPassed("publish_project"),
    createProject
);


export default router;

