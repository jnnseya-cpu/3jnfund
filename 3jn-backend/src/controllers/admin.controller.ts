// backend/src/controllers/admin.controller.ts
import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '@/middleware/auth.middleware';
import { adminDb } from '@/core/firebase';
import type { User, Project } from '@/core/types';
import { suggestProjects } from '@/ai/flows/suggest-projects';

async function fetchInvestors(): Promise<User[]> {
    const usersRef = adminDb.collection('users');
    const q = usersRef.where('role', '==', 'Investor').where('ai_recommendation_opt_in', '!=', false);
    const snapshot = await q.get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as User));
}

async function fetchLiveProjects(): Promise<Project[]> {
    const projectsRef = adminDb.collection('projects');
    const q = projectsRef.where('status', '==', 'live');
    const snapshot = await q.get();
    return snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Project));
}

export const getAllUsers = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const listUsersResult = await adminDb.collection('users').get();
        const users = listUsersResult.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        res.status(200).json({ users });
    } catch (err) {
        next(err);
    }
};

export const getSubmittedProjects = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const snapshot = await adminDb.collection('projects').get();
        const projects = snapshot.docs
            .map(doc => ({ id: doc.id, ...doc.data() }))
            .filter((p: any) => p.status === 'submitted');
        res.status(200).json({ projects });
    } catch (err) {
        next(err);
    }
};

export const decideProject = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const { projectId } = req.params;
        const { decision } = req.body; // 'live' or 'rejected'

        if (!['live', 'rejected'].includes(decision)) {
            return res.status(400).json({ error: 'Invalid decision' });
        }

        const projectRef = adminDb.collection('projects').doc(projectId);
        await projectRef.update({ status: decision });

        res.status(200).json({ message: `Project ${decision}` });
    } catch (err) {
        next(err);
    }
};

export const getPayoutReadyCampaigns = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
     try {
        const snapshot = await adminDb.collection('projects').where('status', '==', 'funded_documents_sent').get();
        const campaigns = snapshot.docs.map(doc => doc.data());
        res.status(200).json({ campaigns });
    } catch (err) {
        next(err);
    }
}

export const bulkMatchProjects = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
        const investors = await fetchInvestors();
        const activeProjects = await fetchLiveProjects();
        
        let totalMatches = 0;
        const projectResults: Record<string, number> = {};

        for (const project of activeProjects) {
            let projectMatchCount = 0;
            for (const investor of investors) {
                 const investmentsSnapshot = await adminDb.collection('investments').where('userId', '==', investor.id).get();
                 const portfolio = investmentsSnapshot.docs.map(doc => {
                    const investment = doc.data();
                    const investedProject = activeProjects.find(p => p.id === investment.projectId);
                    return {
                        id: investedProject?.id || '',
                        title: investedProject?.title || 'Unknown Project',
                        category: investedProject?.category || 'Unknown',
                        type: investedProject?.type || 'Equity',
                        location: investedProject?.location || 'Unknown',
                        shortDescription: investedProject?.shortDescription || '',
                    }
                 });


                const investorProfile = {
                    riskAppetite: investor.risk_tolerance,
                    preferredCategories: investor.preferred_categories,
                    preferredCountries: investor.preferred_countries,
                    portfolio: portfolio,
                    preferredInvestmentTypes: investor.preferred_investment_types,
                };

                const input = {
                    investorProfile,
                    availableProjects: [project]
                };

                const result = await suggestProjects(input);

                if (result.suggestions.length > 0 && result.suggestions[0].projectId === project.id) {
                    projectMatchCount++;
                }
            }
            projectResults[project.title] = projectMatchCount;
            totalMatches += projectMatchCount;
        }
        
        res.status(200).json({ 
            message: `Matching complete for ${activeProjects.length} projects. Found ${totalMatches} total potential matches.`,
            details: projectResults 
        });

    } catch (err) {
        next(err);
    }
};