
'use client';

import { useState, useMemo, useEffect } from 'react';
import { ProjectCard } from '@/components/project-card';
import type { Project } from '@/lib/types';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Input } from '@/components/ui/input';
import { Search, Loader2 } from 'lucide-react';
import { projectCategories } from '@/lib/data';
import { MultiSelect } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import { getPublicProjects } from '@/lib/api-frontend-services';

/**
 * @fileOverview Intelligence OS Marketplace Node.
 * Hardened to query only LIVE status nodes for capital discovery.
 */

export default function MarketplacePage() {
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchProjects() {
        setLoading(true);
        try {
            const data = await getPublicProjects();
            // Server-authoritative filtering for status == LIVE
            setAllProjects(Array.isArray(data) ? data.filter(p => p.status === 'LIVE' || p.status === 'live') : []);
        } catch (error) {
            console.error("OS_MARKETPLACE_FAULT:", error);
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

  const categoryOptions = projectCategories.map(cat => ({ label: cat, value: cat }));

  return (
    <div className="flex flex-col min-h-screen bg-background">
      <Header />
      <main className="flex-grow container mx-auto px-6 py-16">
        <div className="text-center mb-16 space-y-4">
          <h1 className="text-5xl font-black font-headline uppercase tracking-tighter text-primary">Asset Marketplace</h1>
          <p className="text-muted-foreground font-bold uppercase tracking-widest text-xs opacity-60">Authorized Capital Discovery | Live Decision Nodes</p>
        </div>

        <div className="grid gap-6 mb-12 p-8 bg-white border-2 border-primary/5 shadow-2xl rounded-none md:grid-cols-2 lg:grid-cols-4">
          <div className="relative flex-grow lg:col-span-2">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="SEARCH PROJECT NODES..."
              className="pl-12 h-14 rounded-none border-2 border-secondary bg-secondary/10 text-xs font-black uppercase tracking-widest"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <div className="lg:col-span-2">
            <MultiSelect
              options={categoryOptions}
              selected={categories}
              onChange={setCategories}
              placeholder="SECTOR FOCUS"
              className="w-full h-14 rounded-none border-2 border-secondary bg-secondary/10"
            />
          </div>
        </div>

        {loading ? (
           <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10">
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[500px] rounded-none" />)}
          </div>
        ) : filteredProjects.length > 0 ? (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10">
            {filteredProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        ) : (
          <div className="text-center py-40 border-2 border-dashed border-primary/10 bg-secondary/5 rounded-none">
            <h3 className="text-2xl font-black uppercase tracking-tighter">No Active Nodes Detected</h3>
            <p className="text-muted-foreground font-bold uppercase tracking-widest text-[10px] mt-4">Adjust focus parameters to re-scan the intelligence layer.</p>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
