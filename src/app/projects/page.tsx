
'use client';

import { Suspense } from 'react';
import { useState, useMemo, useEffect } from 'react';
import { ProjectCard } from '@/components/project-card';
import type { Project } from '@/lib/types';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Search, Loader2 } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { projectCategories as categoryOptionsData } from '@/lib/data';
import { MultiSelect } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import { getPublicProjects } from '@/lib/api-frontend-services';

const investmentStages = [
    "Concept / Idea Stage",
    "Prototype / MVP Stage",
    "Seed / Validation Stage",
    "Early Growth Stage",
    "Expansion / Scale-Up Stage",
    "Operating / Revenue Stage",
    "Mature / Established Stage",
    "Turnaround / Recovery Stage",
    "Exit / Secondary Opportunity",
];


function ProjectsPageContent() {
  const searchParams = useSearchParams();
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [categories, setCategories] = useState<string[]>([]);
  const [stage, setStage] = useState('all');
  const [type, setType] = useState(searchParams.get('type') || 'all');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchProjects() {
        setLoading(true);
        try {
            const data = await getPublicProjects();
            setAllProjects(data || []);
        } catch (error) {
            console.error("TELEMETRY_INGESTION_FAULT:", error);
            // OS continues with cached or empty set
            setAllProjects([]);
        } finally {
            setLoading(false);
        }
    }
    fetchProjects();
  }, []);

  const filteredProjects = useMemo(() => {
    const min = parseFloat(minAmount);
    const max = parseFloat(maxAmount);

    return allProjects.filter((project) => {
      const isLive = project.status === 'LIVE';
      if (!isLive) return false;

      const isCategoryMatch = categories.length === 0 || categories.some(cat => project.category.includes(cat));
      const isTypeMatch = type === 'all' || project.type === type;
      const isStageMatch = stage === 'all' || project.investmentStage === stage;
      const isSearchMatch = project.title.toLowerCase().includes(searchTerm.toLowerCase());
      const isMinMatch = !min || project.fundingTarget >= min;
      const isMaxMatch = !max || project.fundingTarget <= max;

      return isCategoryMatch && isTypeMatch && isStageMatch && isSearchMatch && isMinMatch && isMaxMatch;
    });
  }, [allProjects, searchTerm, categories, type, stage, minAmount, maxAmount]);

  const categoryOptions = useMemo(() => {
    return categoryOptionsData.map(cat => ({ label: cat, value: cat }));
  }, []);


  return (
    <div className="flex flex-col min-h-screen">
      <Header />
      <main className="flex-grow">
        <div className="container mx-auto px-4 py-12">
          <div className="text-center mb-12">
            <h1 className="text-4xl md:text-5xl font-bold font-headline uppercase tracking-tighter">Asset Discovery</h1>
            <p className="text-muted-foreground max-w-2xl mx-auto mt-2 text-sm font-medium">
              Access the global deals pipeline. Every asset node is pre-vetted by the Intelligence Compliance Agent.
            </p>
          </div>

          <div className="grid gap-4 mb-8 p-4 bg-card/50 backdrop-blur-md border rounded-lg md:grid-cols-2 lg:grid-cols-3">
            <div className="relative flex-grow lg:col-span-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground opacity-50" />
              <Input
                placeholder="Search OS project nodes..."
                className="pl-10 text-xs font-bold uppercase h-10 bg-background/50 border-none"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="lg:col-span-3">
              <MultiSelect
                options={categoryOptions}
                selected={categories}
                onChange={setCategories}
                placeholder="Sector focus..."
                className="w-full"
              />
            </div>
            <Select value={stage} onValueChange={setStage}>
                <SelectTrigger className="bg-background/50 border-none text-xs font-bold uppercase">
                  <SelectValue placeholder="All Stages" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Stages</SelectItem>
                  {investmentStages.map(s => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
            </Select>
            <Select value={type} onValueChange={setType}>
                <SelectTrigger className="bg-background/50 border-none text-xs font-bold uppercase">
                  <SelectValue placeholder="All Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="Equity">Equity</SelectItem>
                  <SelectItem value="Royalty">Royalty</SelectItem>
                </SelectContent>
            </Select>
            <Input
                type="number"
                placeholder="Min Target"
                className="bg-background/50 border-none text-xs font-bold h-10"
                value={minAmount}
                onChange={(e) => setMinAmount(e.target.value)}
            />
          </div>

          {loading ? (
             <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
                {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[450px]" />)}
            </div>
          ) : filteredProjects.length > 0 ? (
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
              {filteredProjects.map((project) => (
                <ProjectCard key={project.id} project={project} />
              ))}
            </div>
          ) : (
            <div className="text-center py-20 bg-card/30 rounded-lg border-2 border-dashed">
              <h3 className="text-xl font-bold uppercase tracking-tight">No Asset Nodes Detected</h3>
              <p className="text-muted-foreground mt-2 text-sm">Adjust operational filters to re-scan the intelligence layer.</p>
            </div>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}


export default function ProjectsPage() {
  return (
    <Suspense>
      <ProjectsPageContent />
    </Suspense>
  );
}
