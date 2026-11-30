
'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { Project } from '@/lib/types';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ArrowRight, Tag, Users, Landmark, MapPin } from 'lucide-react';
import { cn, formatCurrency } from '@/lib/utils';
import { getPlaceholderImage } from '@/lib/assets/placeholder-images';

/**
 * @fileOverview Institutional Asset Node Card V28 (Enforced).
 * Displays all 10 mandatory telemetry nodes for asset discovery.
 */

export function ProjectCard({ project }: { project: Project }) {
  const percentage = Math.round(((project.raisedAmount || 0) / (project.fundingTarget || 1)) * 100);
  const image = getPlaceholderImage(project.imageHint || 'asset-node-1');

  return (
    <Link href={`/projects/${project.slug}`} className="group block h-full">
        <Card className="h-full w-full flex flex-col overflow-hidden transition-all duration-300 hover:shadow-2xl border-2 border-border hover:border-primary/40 rounded-none bg-white">
            <CardHeader className="p-0 border-b">
                <div className="relative h-48 w-full overflow-hidden bg-[#020617]">
                    <Image
                        src={image.imageUrl}
                        alt={project.title}
                        fill
                        className="object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                        data-ai-hint={image.imageHint}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-transparent to-transparent"></div>
                    <Badge className="absolute top-4 right-4 text-[9px] font-black uppercase tracking-widest rounded-none h-6 px-3 bg-primary text-white border-none">
                        {project.type} Node
                    </Badge>
                    <div className="absolute top-4 left-4 bg-slate-950 border border-white/20 px-3 py-1">
                        <span className="text-[9px] font-black text-white uppercase tracking-widest flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-green-400" /> AI READINESS: {project.aiReadinessScore}/10
                        </span>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="pt-6 flex-grow space-y-6 px-6">
                <div className="space-y-1">
                    <div className="text-[9px] font-black text-primary uppercase tracking-[0.25em]">{project.category}</div>
                    <CardTitle className="text-xl font-black uppercase tracking-tighter leading-tight line-clamp-1">{project.title}</CardTitle>
                    <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest">by {project.ownerName || 'Sovereign Entity'}</p>
                </div>

                <p className="text-foreground font-bold text-xs leading-relaxed line-clamp-3 uppercase tracking-tight opacity-70">
                    {project.shortSummary}
                </p>
                
                <div className="grid grid-cols-2 gap-4 border-t pt-4">
                    <div className="space-y-1">
                        <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground block">Equity Pool</span>
                        <div className="font-black text-xs uppercase text-primary">{project.investorEquityPool}% Available</div>
                    </div>
                    <div className="space-y-1 text-right">
                        <span className="text-[8px] font-black uppercase tracking-widest text-muted-foreground block">Min Commit</span>
                        <div className="font-black text-xs uppercase">{formatCurrency(project.minimumInvestmentAmount, project.currency)}</div>
                    </div>
                </div>
            </CardContent>

            <CardFooter className="flex flex-col items-start pt-6 mt-auto border-t bg-slate-50 px-6 pb-6">
                <div className="w-full space-y-4">
                    <div className="space-y-2">
                        <div className="flex justify-between items-end">
                            <span className="text-[10px] font-black uppercase tracking-[0.25em] text-primary">{percentage}% Velocity</span>
                            <span className="font-black text-lg tracking-tighter font-mono">{formatCurrency(project.raisedAmount, project.currency)}</span>
                        </div>
                        <Progress value={percentage} className="h-1 rounded-none bg-border" indicatorClassName="bg-primary" />
                        <div className="flex justify-between items-center text-[9px] font-black uppercase text-muted-foreground opacity-60">
                            <span>Ingested Capital</span>
                            <span>Target: {formatCurrency(project.fundingTarget, project.currency)}</span>
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-border">
                        <div className="text-primary font-black text-[9px] uppercase tracking-widest flex items-center gap-2 group-hover:translate-x-1 transition-transform">
                            Access Technical Annex <ArrowRight className="w-4 h-4" />
                        </div>
                    </div>
                </div>
            </CardFooter>
      </Card>
    </Link>
  );
}
