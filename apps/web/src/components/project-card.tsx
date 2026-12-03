
'use client';

import Link from 'next/link';
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import type { Project } from '@3jn/shared/types';
import { Badge } from '@/components/ui/badge';
import { ShieldCheck, ArrowRight, Tag, Users, Landmark, MapPin } from 'lucide-react';
import { cn, formatCurrency } from '@/lib/utils';
import { getPlaceholderImage } from '@/lib/assets/placeholder-images';
import { useT } from '@/lib/i18n';

/**
 * @fileOverview Institutional Asset Node Card V28 (Enforced).
 * Displays all 10 mandatory telemetry nodes for asset discovery.
 */

export function ProjectCard({ project }: { project: Project }) {
  const t = useT();
  const percentage = Math.round(((project.raisedAmount || 0) / (project.fundingTarget || 1)) * 100);
  const image = getPlaceholderImage(project.imageHint || 'asset-node-1');

  return (
    <Link href={`/projects/${project.slug}`} className="group block h-full">
        <Card className="h-full w-full flex flex-col overflow-hidden transition-all duration-300 hover:shadow-2xl border-2 border-border hover:border-primary/40 bg-card">
            <CardHeader className="p-0 border-b">
                <div className="relative h-48 w-full overflow-hidden bg-[#020617]">
                    {/* Founder uploads are served by this site, not an image CDN: loaded as is. */}
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={image.imageUrl}
                        alt={project.title}
                        loading="lazy"
                        className="absolute inset-0 h-full w-full object-cover opacity-80 group-hover:opacity-100 transition-opacity"
                        data-ai-hint={image.imageHint}
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#020617] via-transparent to-transparent"></div>
                    <Badge className="absolute top-4 right-4 text-xs font-bold h-6 px-3 bg-primary text-primary-foreground border-none">
                        {t('{type} Node', { type: t(project.type) })}
                    </Badge>
                    <div className="absolute top-4 left-4 bg-slate-950 border border-white/20 px-3 py-1">
                        <span className="text-xs font-bold text-white flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-green-400" /> {t('AI READINESS: {score}/10', { score: project.aiReadinessScore })}
                        </span>
                    </div>
                </div>
            </CardHeader>

            <CardContent className="pt-6 flex-grow space-y-6 px-6">
                <div className="space-y-1">
                    <div className="text-xs font-bold text-primary">{t(project.category)}</div>
                    <CardTitle className="text-xl font-bold leading-tight line-clamp-1">{project.title}</CardTitle>
                    <p className="text-xs font-bold text-muted-foreground">{t('by {name}', { name: project.ownerName || t('Entity') })}</p>
                </div>

                <p className="text-foreground font-bold text-xs leading-relaxed line-clamp-3 opacity-70">
                    {project.shortSummary}
                </p>
                
                <div className="grid grid-cols-2 gap-4 border-t pt-4">
                    <div className="space-y-1">
                        <span className="text-xs font-bold text-muted-foreground block">{t('Equity Pool')}</span>
                        <div className="font-bold text-xs text-primary">{t('{pct}% Available', { pct: project.investorEquityPool })}</div>
                    </div>
                    <div className="space-y-1 text-right">
                        <span className="text-xs font-bold text-muted-foreground block">{t('Min Commit')}</span>
                        <div className="font-bold text-xs">{formatCurrency(project.minimumInvestmentAmount, project.currency)}</div>
                    </div>
                </div>
            </CardContent>

            <CardFooter className="flex flex-col items-start pt-6 mt-auto border-t bg-secondary px-6 pb-6">
                <div className="w-full space-y-4">
                    <div className="space-y-2">
                        <div className="flex justify-between items-end">
                            <span className="text-xs font-bold text-primary">{t('{pct}% Velocity', { pct: percentage })}</span>
                            <span className="font-bold text-lg font-mono">{formatCurrency(project.raisedAmount, project.currency)}</span>
                        </div>
                        <Progress value={percentage} className="h-1 bg-border" indicatorClassName="bg-primary" />
                        <div className="flex justify-between items-center text-xs font-bold text-muted-foreground opacity-60">
                            <span>{t('Received Capital')}</span>
                            <span>{t('Target: {amount}', { amount: formatCurrency(project.fundingTarget, project.currency) })}</span>
                        </div>
                    </div>

                    <div className="flex items-center justify-between pt-4 border-t border-border">
                        <div className="text-primary font-bold text-xs flex items-center gap-2 group-hover:translate-x-1 transition-transform">
                            {t('Access Technical Annex')} <ArrowRight className="w-4 h-4" />
                        </div>
                    </div>
                </div>
            </CardFooter>
      </Card>
    </Link>
  );
}
