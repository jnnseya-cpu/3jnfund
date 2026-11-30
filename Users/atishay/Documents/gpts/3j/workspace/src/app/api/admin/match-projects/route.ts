
import { NextResponse } from 'next/server';
import { suggestProjects } from '@/ai/flows/suggest-projects';
import { adminDb } from '@/lib/firebase-admin';
import type { User, Project } from '@/lib/types';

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

export async function POST() {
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
        
        return NextResponse.json({ 
            message: `Matching complete for ${activeProjects.length} projects. Found ${totalMatches} total potential matches.`,
            details: projectResults 
        });

    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
