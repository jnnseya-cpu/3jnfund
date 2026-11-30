// backend/src/controllers/project.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { createProject as createProjectService, submitProject as submitProjectService } from '@/services/project.service';
import { adminDb } from '@/core/firebase';
import { createAuditLog } from '@/services/audit.service';
import type { Project } from '@/core/types';

/**
 * @fileOverview Asset Discovery Controller (V24 Instrumented).
 */

export const getProjects = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const projectsRef = adminDb.collection('projects');
        const querySnapshot = await projectsRef.where('status', '==', 'LIVE').get();
        const projects = querySnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
        res.status(200).json(projects);
    } catch (err) {
        next(err);
    }
};

export const createProject = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const user = req.user!;
        const body = req.body;
        
        const projectData: Partial<Project> = {
            ...body,
            ownerId: user.id
        };
        
        const project = await createProjectService(projectData);

        // 1. Etch Asset Initialization Node
        await createAuditLog({
            req,
            actorId: user.id,
            actorRole: user.role || 'PROJECT_OWNER',
            action: 'PROJECT_CREATED',
            targetCollection: 'projects',
            targetId: project.id,
            metadata: { title: project.title, target: project.fundingTarget }
        });

        res.status(201).json(project);
    } catch (err) {
        next(err);
    }
};

export const submitProject = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const { projectId } = req.params;
        const user = req.user!;
        await submitProjectService(projectId, user.id);

        // 1. Etch Deployment Authorization Node
        await createAuditLog({
            req,
            actorId: user.id,
            actorRole: user.role || 'PROJECT_OWNER',
            action: 'PROJECT_SUBMITTED',
            targetCollection: 'projects',
            targetId: projectId,
            metadata: { submittedAt: new Date().toISOString() }
        });

        res.status(200).json({ status: 'SUBMITTED' });
    } catch (err) {
        next(err);
    }
};

export const getProjectBySlug = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const { slug } = req.params;
        const projectsRef = adminDb.collection('projects');
        const q = projectsRef.where('slug', '==', slug).limit(1);
        const querySnapshot = await q.get();

        if (querySnapshot.empty) {
            return res.status(404).json({ error: 'ASSET_NOT_FOUND' });
        }

        const projectDoc = querySnapshot.docs[0];
        res.status(200).json({ id: projectDoc.id, ...projectDoc.data() });
    } catch (err) {
        next(err);
    }
};
