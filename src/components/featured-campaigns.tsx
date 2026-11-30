'use client';
import { ProjectCard } from '@/components/project-card';
import type { Project } from '@/lib/types';
import { Button } from './ui/button';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/**
 * @fileOverview Featured Asset Grid Node.
 * Pack V50: Synchronized for 6 recommended high-growth opportunities.
 */

export function FeaturedCampaigns({ projects }: { projects: Project[] }) {
    const { t } = useTranslation();
    const loading = !projects || projects.length === 0;

    return (
        <section id="explore" className="py-24 md:py-32 bg-white dark:bg-slate-950">
          <div className="container mx-auto px-6">
            <div className="text-center mb-16 space-y-4">
              <h2 className="text-4xl md:text-5xl font-black font-headline uppercase tracking-tighter text-primary">Featured Campaigns</h2>
              <p className="text-muted-foreground max-w-2xl mx-auto font-bold uppercase tracking-widest text-xs opacity-60">AI-powered recommendations showcasing opportunities with high growth potential.</p>
            </div>
            
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-10">
              {loading ? (
                // Pack V50: Extended skeleton buffer to 6 nodes
                Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-[500px] bg-secondary/20 rounded-none animate-pulse border border-primary/5" />
                ))
              ) : (
                projects?.map((project) => (
                  <ProjectCard key={project.id} project={project} />
                ))
              )}
            </div>
            
            <div className="text-center mt-20">
              <Button asChild variant="outline" className="rounded-none border-2 border-primary/20 h-14 px-10 font-black text-xs uppercase tracking-widest hover:bg-primary hover:text-white transition-all">
                <Link href="/projects">Scan All Active Nodes <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
            </div>
          </div>
        </section>
    )
}
