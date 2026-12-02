'use client';

import { useState, useMemo, useEffect } from 'react';
import { ProjectCard } from '@/components/project-card';
import type { Project } from '@3jn/shared/types';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Input } from '@/components/ui/input';
import { Search, Zap } from 'lucide-react';
import { projectCategories } from '@/lib/data';
import { MultiSelect } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import { getPublicProjects } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';

/**
 * @fileOverview Sovereign Marketplace Node.
 * Strictly filters for status === 'LIVE' as per institutional requirement.
 */

export default function ExplorePage() {
  const t = useT();
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchProjects() {
        setLoading(true);
        try {
            const data = await getPublicProjects();
            // Mandatory Filter: status === 'LIVE' or 'live'
            const liveNodes = Array.isArray(data) ? data.filter(p => p.status?.toUpperCase() === 'LIVE') : [];
            setAllProjects(liveNodes);
        } catch (error) {
            console.error("OS_EXPLORE_FAULT:", error);
            setAllProjects([]);
        } finally {
            setLoading(false);
        }
    }
    fetchProjects();
  }, []);

  const filteredProjects = useMemo(() => {
    return allProjects.filter((project) => {
      const isCategoryMatch = categories.length === 0 || categories.some(cat => project.category?.includes(cat));
      const isSearchMatch = project.title.toLowerCase().includes(searchTerm.toLowerCase());
      return isCategoryMatch && isSearchMatch;
    });
  }, [allProjects, searchTerm, categories]);

  const categoryOptions = projectCategories.map(cat => ({ label: t(cat), value: cat }));

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-grow container mx-auto px-6 py-16">
        <div className="text-center mb-16 space-y-4">
          <h1 className="text-5xl font-bold font-headline text-primary">{t('Asset Discovery')}</h1>
          <p className="text-muted-foreground font-bold text-xs opacity-60">{t('Verified LIVE | Discovery Protocol')}</p>
        </div>

        <div className="grid gap-6 mb-12 p-8 bg-card border-2 border-primary/5 shadow-2xl md:grid-cols-2 lg:grid-cols-4">
          <div className="relative flex-grow lg:col-span-2">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t('SEARCH ASSET NODES...')}
              className="pl-12 h-14 border-2 border-secondary bg-secondary/10 text-xs font-bold"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="lg:col-span-2">
            <MultiSelect
              options={categoryOptions}
              selected={categories}
              onChange={setCategories}
              placeholder={t('SECTOR FOCUS')}
              className="w-full h-14 border-2 border-secondary bg-secondary/10"
            />
          </div>
        </div>

        {loading ? (
           <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[500px]" />)}
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10">
            {filteredProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        ) : (
          <div className="text-center py-40 border-2 border-dashed border-primary/10 bg-secondary/5">
            <Zap size={48} className="mx-auto text-primary opacity-20 mb-4" />
            <h3 className="text-2xl font-bold">{t('No Active Detected')}</h3>
            <p className="text-muted-foreground font-bold text-xs mt-4">{t('Operational status gate: LIVE assets only.')}</p>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
