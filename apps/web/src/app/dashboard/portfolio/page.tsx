
'use client';

import { useState, useMemo, useEffect } from "react";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { useAuth } from "@/lib/auth";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { 
    Briefcase, 
    PlusCircle, 
    Zap, 
    CheckCircle2, 
    Share2, 
    Target, 
    Globe, 
    Bot,
    Copy,
    Link as LinkIcon,
    ArrowUpRight,
    Loader2,
    Activity,
    Landmark
} from "lucide-react";
import type { Project, InvestmentNode, User as AppUser, ShareAssets } from "@3jn/shared/types";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHeader, TableRow, TableHead } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { getPlaceholderImage } from "@/lib/assets/placeholder-images";
import { getUserCampaigns, getUserInvestments } from "@/lib/api-frontend-services";
import { formatCurrency } from "@/lib/utils";
import { motion } from "framer-motion";

import { useToast } from "@/hooks/use-toast";
import { runAiFeature } from '@/lib/api-frontend-services';
import { useT } from '@/lib/i18n';
import { DeleteRaiseButton } from '@/components/delete-raise';

function ShareWarRoom({ project }: { project: Project }) {
    const t = useT();
    const [assets, setAssets] = useState<ShareAssets | null>(null);
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    const loadAssets = async () => {
        setLoading(true);
        try {
            const result = await runAiFeature<any>('SHARE_ASSETS', {
                projectTitle: project.title,
                shortSummary: project.shortSummary,
                fundingType: project.type as any,
                targetAmount: project.fundingTarget,
                ownerName: project.ownerName || ''
            });
            setAssets(result);
            toast({ title: t('Growth Agents Activated'), description: t('share pack generated.') });
        } catch (e) {
            toast({ variant: 'destructive', title: t('Agent Offline') });
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        toast({ title: t('Cached'), description: t('Content copied to clipboard.') });
    };

    return (
        <Card className="border-2 border-primary/10 shadow-2xl bg-card overflow-hidden mt-10">
            <CardHeader className="bg-[#020617] text-white py-8 px-10 border-b border-white/10">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <Zap className="text-primary h-4 w-4" />
                            <CardTitle className="text-xs font-bold text-primary">{t('Distribution War Room')}</CardTitle>
                        </div>
                        <CardDescription className="text-xs font-bold text-white/40">{t('Global Asset Propagation & Conversion Analytics.')}</CardDescription>
                    </div>
                    {!assets && (
                        <Button onClick={loadAssets} disabled={loading} className="h-12 px-8 font-bold text-xs bg-primary hover:bg-primary/90 shadow-xl shadow-primary/20">
                            {loading ? <Loader2 className="animate-spin h-4 w-4" /> : <Bot className="mr-2 h-4 w-4" />}
                            {t('Deploy Growth Agents')}
                        </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent className="p-10">
                {!assets ? (
                    <div className="text-center py-32 border-2 border-dashed border-primary/10 opacity-30 flex flex-col items-center justify-center space-y-6">
                        <Bot size={64} className="text-primary" />
                        <p className="text-xs font-bold">{t('Initialize growth cycle to generate trackable capital.')}</p>
                    </div>
                ) : (
                    <div className="space-y-16">
                        <div className="grid md:grid-cols-3 gap-10">
                             <Card className="border-primary/5 bg-secondary p-8 space-y-6 shadow-sm">
                                <h4 className="text-xs font-bold text-primary flex items-center gap-2"><Target size={14}/> {t('Channel ROI Alpha')}</h4>
                                <div className="space-y-6">
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center text-xs font-bold"><span>LinkedIn</span><span className="text-primary">{t('{x}x Alpha', { x: 3.4 })}</span></div>
                                        <Progress value={85} className="h-1 bg-primary/10" indicatorClassName="bg-primary" />
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center text-xs font-bold"><span>WhatsApp</span><span className="text-primary">{t('{x}x Alpha', { x: 1.2 })}</span></div>
                                        <Progress value={45} className="h-1 bg-primary/10" indicatorClassName="bg-primary" />
                                    </div>
                                </div>
                             </Card>
                             <Card className="border-primary/5 bg-secondary p-8 space-y-6 shadow-sm">
                                <h4 className="text-xs font-bold text-primary flex items-center gap-2"><Globe size={14}/> {t('Discovery')}</h4>
                                <div className="grid grid-cols-2 gap-8">
                                    <div className="space-y-1"><p className="text-xs font-bold opacity-40">{t('Direct Views')}</p><p className="text-3xl font-bold">{project.trafficStats?.direct || 1240}</p></div>
                                    <div className="space-y-1"><p className="text-xs font-bold opacity-40">{t('Conversions')}</p><p className="text-3xl font-bold text-green-600">4.2%</p></div>
                                </div>
                             </Card>
                             <Card className="border-none bg-[#020617] text-white p-8 space-y-6 shadow-2xl relative overflow-hidden">
                                <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                                <p className="text-xs font-bold text-primary relative z-10">{t('AI suggestion')}</p>
                                <p className="text-xs font-bold leading-loose text-white/80 relative z-10">&quot;{t('Professional investor density is peaking on LinkedIn. Redirect high-alpha messaging pack 03 for maximum conversion velocity.')}&quot;</p>
                             </Card>
                        </div>

                        <Tabs defaultValue="whatsapp" className="w-full">
                            <TabsList className="bg-secondary/30 h-14 p-1 border-b-2 border-primary/10 w-full justify-start gap-6 px-4">
                                <TabsTrigger value="whatsapp" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">WhatsApp</TabsTrigger>
                                <TabsTrigger value="linkedin" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">LinkedIn</TabsTrigger>
                                <TabsTrigger value="email" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground font-bold text-xs h-full px-8">{t('Email Infrastructure')}</TabsTrigger>
                            </TabsList>
                            
                            <TabsContent value="whatsapp" className="pt-12 space-y-8">
                                {assets.whatsapp.map((msg, i) => (
                                    <div key={i} className="group relative p-8 bg-card border-2 border-primary/5 hover:border-primary/20 transition-all shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                                        <div className="flex-1 space-y-4">
                                            <div className="flex items-center gap-3">
                                                <Badge className="bg-primary/10 text-primary font-bold text-xs h-5">{t('NODE WA-0{n}', { n: i + 1 })}</Badge>
                                            </div>
                                            <p className="text-base font-bold leading-relaxed text-foreground/80 italic">"{msg}"</p>
                                        </div>
                                        <Button onClick={() => copyToClipboard(msg)} className="font-bold text-xs h-10 min-w-[140px]"><Copy className="mr-2 h-3.5 w-3.5" /> {t('Copy')}</Button>
                                    </div>
                                ))}
                            </TabsContent>

                            <TabsContent value="linkedin" className="pt-12 space-y-8">
                                {assets.linkedin.map((post, i) => (
                                    <div key={i} className="group relative p-8 bg-card border-2 border-primary/5 hover:border-primary/20 transition-all shadow-sm space-y-6">
                                        <div className="flex justify-between items-center">
                                            <Badge className="bg-primary text-primary-foreground font-bold text-xs h-6 px-3">{t('PROFESSIONAL PACK 0{n}', { n: i + 1 })}</Badge>
                                        </div>
                                        <div className="p-6 bg-secondary border-l-4 border-l-primary">
                                            <p className="text-sm font-bold leading-loose text-foreground/70">{post}</p>
                                        </div>
                                        <div className="flex justify-end pt-4 border-t border-primary/5">
                                            <Button variant="ghost" onClick={() => copyToClipboard(post)} className="font-bold text-xs text-primary h-8"><Copy className="mr-2 h-3 w-3" /> {t('Add')}</Button>
                                        </div>
                                    </div>
                                ))}
                            </TabsContent>

                            <TabsContent value="email" className="pt-12 space-y-12">
                                {assets.email.map((mail, i) => (
                                    <Card key={i} className="border-2 border-primary/10 bg-card overflow-hidden shadow-xl">
                                        <CardHeader className="bg-secondary/20 border-b p-6">
                                            <p className="text-xs font-bold text-primary mb-2">{t('Institutional Investor Outreach 0{n}', { n: i + 1 })}</p>
                                            <div className="text-sm font-bold">{t('Subject: {subject}', { subject: mail.subject })}</div>
                                        </CardHeader>
                                        <CardContent className="p-8">
                                            <div className="bg-card border-2 border-dashed border-primary/10 p-10 font-bold text-sm leading-relaxed text-foreground/60 whitespace-pre-wrap">
                                                {mail.body}
                                            </div>
                                        </CardContent>
                                        <CardFooter className="bg-secondary border-t p-4 justify-end">
                                            <Button onClick={() => copyToClipboard(`${mail.subject}\n\n${mail.body}`)} className="font-bold text-xs h-10 px-8">{t('Deploy Email Pack')}</Button>
                                        </CardFooter>
                                    </Card>
                                ))}
                            </TabsContent>
                        </Tabs>
                    </div>
                )}
            </CardContent>
        </Card>
    );
}

function InvestorPortfolioView({ investments: allInvestments, type }: { investments: InvestmentNode[], type: 'All' | 'Equity' | 'Royalty' }) {
    const investments = type === 'All' ? allInvestments : allInvestments.filter(inv => inv.project.type === type);
    const t = useT();
    const totalInvested = useMemo(() => investments.reduce((sum, inv) => sum + (inv.investmentAmount || 0), 0), [investments]);
    
    return (
        <div className="space-y-10">
            <div className="grid gap-6 md:grid-cols-3">
                <Card className="bg-[#020617] text-white border-none shadow-2xl flex flex-col justify-center p-10">
                    <p className="text-xs font-bold text-primary mb-6">{t('Capital Deployment')}</p>
                    <div className="text-6xl font-bold leading-none">{formatCurrency(totalInvested)}</div>
                    <p className="text-xs font-mono opacity-50 mt-4">{t('{n} Active Yield Nodes', { n: investments.length })}</p>
                </Card>
                <Card className="border-primary/10 bg-card p-10 flex flex-col justify-center shadow-xl">
                    <p className="text-xs font-bold opacity-40 mb-3 text-muted-foreground">{t('Portfolio Alpha')}</p>
                    <div className="text-4xl font-bold text-green-600">+14.2%</div>
                </Card>
            </div>

            <div className="space-y-10">
                {investments.map(inv => {
                    const image = getPlaceholderImage(inv.project.imageHint || 'asset-node-1');
                    return (
                        <Card key={inv.id} className="border-2 border-primary/5 hover:border-primary/20 transition-all shadow-xl bg-card overflow-hidden group">
                            <div className="flex flex-col lg:flex-row min-h-[300px]">
                                <div className="relative w-full lg:w-80 h-64 lg:h-auto bg-[#020617]">
                                    <Image src={image.imageUrl} alt={inv.project.title} fill className="object-cover opacity-60" />
                                </div>
                                <div className="flex-1 p-10 flex flex-col justify-between">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-2">
                                            <h3 className="text-2xl font-bold">{inv.project.title}</h3>
                                            <Badge className="text-xs font-bold h-6 px-3 bg-primary text-primary-foreground border-none">{t('{type} NODE', { type: t(inv.project.type) })}</Badge>
                                        </div>
                                        <Badge variant="outline" className="font-bold text-xs border-primary/20">{inv.status}</Badge>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-8 pt-8 border-t border-primary/5">
                                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Position size')}</p><p className="text-xl font-bold">{formatCurrency(inv.investmentAmount)}</p></div>
                                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Equity Alpha')}</p><p className="text-xl font-bold text-primary">{(inv.equityPercentagePurchased || 0).toFixed(2)}%</p></div>
                                        <div className="flex items-end justify-end"><Button variant="outline" size="sm" className="font-bold text-xs h-10 px-6" asChild><Link href={`/projects/${inv.project.slug}`}>{t('View Technical Annex')} <ArrowUpRight size={14} className="ml-2"/></Link></Button></div>
                                    </div>
                                </div>
                            </div>
                        </Card>
                    );
                })}
            </div>
        </div>
    )
}

function OwnerCampaignsView({ myCampaigns, onRemoved }: { myCampaigns: Project[]; onRemoved: (id: string) => void }) {
    const t = useT();
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);

    return (
        <div className="space-y-16">
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
                <Card className="bg-[#020617] text-white p-10 shadow-2xl">
                    <p className="text-xs font-bold text-primary mb-6">{t('Deployment Alpha')}</p>
                    <div className="text-5xl font-bold leading-none">{t('{n} Nodes', { n: myCampaigns.length })}</div>
                </Card>
                <Card className="bg-card p-10 border-2 border-primary/10 shadow-xl">
                    <p className="text-xs font-bold opacity-40 mb-4">{t('Capital Received')}</p>
                    <div className="text-4xl font-bold">{formatCurrency(myCampaigns.reduce((sum, p) => sum + (p.raisedAmount || 0), 0))}</div>
                </Card>
            </div>

            <Card className="border-primary/10 shadow-2xl bg-card overflow-hidden">
                <CardHeader className="bg-secondary/10 border-b flex flex-row items-center justify-between py-8 px-10">
                    <div>
                        <CardTitle className="text-sm font-bold">{t('Infrastructure Analytics')}</CardTitle>
                        <CardDescription className="text-xs font-bold opacity-50">{t('Monitor real-time capitalization of active pipelines.')}</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow>
                                <TableHead className="text-xs font-bold pl-10">{t('Project')}</TableHead>
                                <TableHead className="text-xs font-bold text-center">{t('Status')}</TableHead>
                                <TableHead className="text-xs font-bold">{t('Submission Velocity')}</TableHead>
                                <TableHead className="text-xs font-bold text-right pr-10">{t('Actions')}</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {myCampaigns.map(p => {
                                const percentage = Math.round(((p.raisedAmount || 0) / (p.fundingTarget || 1)) * 100);
                                return (
                                    <TableRow key={p.id} className="hover:bg-primary/5 transition-colors">
                                        <TableCell className="pl-10 py-8">
                                            <div className="font-bold text-base">{p.title}</div>
                                            <div className="text-xs font-bold text-muted-foreground">{t('{type} Node', { type: t(p.type) })}</div>
                                        </TableCell>
                                        <TableCell className="text-center"><Badge className="text-xs font-bold h-6 px-4 bg-secondary text-foreground">{p.status?.toUpperCase() || 'DRAFT'}</Badge></TableCell>
                                        <TableCell className="w-80">
                                            <div className="space-y-2">
                                                <div className="flex justify-between text-xs font-bold"><span>{formatCurrency(p.raisedAmount)}</span><span>{percentage}%</span></div>
                                                <Progress value={percentage} className="h-1" indicatorClassName="bg-primary" />
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right pr-10">
                                            <div className="flex flex-wrap items-center justify-end gap-2">
                                            <DeleteRaiseButton r={p} onRemoved={() => { if (selectedProject?.id === p.id) setSelectedProject(null); onRemoved(p.id); }} className="h-10" />
                                            <Button variant="outline" size="sm" className="font-bold text-xs h-10 px-6 border-2 border-primary/20 hover:bg-primary hover:text-primary-foreground" onClick={() => setSelectedProject(p)}>{t('Command Dashboard')} <Activity size={14} className="ml-2"/></Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })}
                        </TableBody>
                    </Table>
                </CardContent>
            </Card>

            {selectedProject && (
                <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                    <ShareWarRoom project={selectedProject} />
                </motion.div>
            )}
        </div>
    );
}

export default function PortfolioPage() {
    const t = useT();
    const { user } = useAuth();
    const [myInvestments, setMyInvestments] = useState<InvestmentNode[]>([]);
    const [myCampaigns, setMyCampaigns] = useState<Project[]>([]);
    const [loading, setLoading] = useState(true);
    
    const appUser = user as AppUser | null;
    const isInvestor = appUser?.role === 'INVESTOR';

    useEffect(() => {
        async function fetchData() {
            if (!appUser?.id) return;
            setLoading(true);
            try {
                if (isInvestor) {
                    const data = await getUserInvestments();
                    setMyInvestments(data.investments || []);
                } else if (appUser.role === 'PROJECT_OWNER') {
                    const data = await getUserCampaigns();
                    setMyCampaigns(data.campaigns || []);
                }
            } catch (error) {
                console.error("TELEMETRY_INGESTION_FAULT:", error);
            } finally {
                setLoading(false);
            }
        }
        fetchData();
    }, [appUser?.id, isInvestor]);

    if (loading) return <div className="flex items-center justify-center h-64"><Loader2 className="animate-spin text-primary h-12 w-12" /></div>;

    return (
        <div className="space-y-16">
            <header className="border-b-2 border-primary/10 pb-10 space-y-4">
                <div className="flex items-center gap-3"><div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"/><span className="text-xs font-bold text-primary">{t('AI assistant ready')}</span></div>
                <h1 className="text-5xl font-bold">{isInvestor ? t('Asset Portfolio') : t('Infrastructure Pipelines')}</h1>
            </header>

            {isInvestor ? <InvestorPortfolioView investments={myInvestments} type="All" /> : <OwnerCampaignsView myCampaigns={myCampaigns} onRemoved={(id) => setMyCampaigns((cs) => cs.filter((c) => c.id !== id))} />}
        </div>
    )
}
