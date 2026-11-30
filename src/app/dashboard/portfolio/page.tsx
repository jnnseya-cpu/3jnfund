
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
import type { Project, InvestmentNode, User as AppUser, ShareAssets } from "@/lib/types";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHeader, TableRow, TableHead } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { getPlaceholderImage } from "@/lib/assets/placeholder-images";
import { getUserCampaigns, getUserInvestments } from "@/lib/api-frontend-services";
import { formatCurrency } from "@/lib/utils";
import { motion } from "framer-motion";

import { useToast } from "@/hooks/use-toast";
import { runAiFeature } from '@/lib/api-frontend-services';

function ShareWarRoom({ project }: { project: Project }) {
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
                ownerName: project.ownerName || 'Sovereign Node'
            });
            setAssets(result);
            toast({ title: 'Growth Agents Activated', description: 'Institutional share pack generated.' });
        } catch (e) {
            toast({ variant: 'destructive', title: 'Agent Offline' });
        } finally {
            setLoading(false);
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        toast({ title: 'Node Cached', description: 'Content node copied to clipboard.' });
    };

    return (
        <Card className="rounded-none border-2 border-primary/10 shadow-2xl bg-white overflow-hidden mt-10">
            <CardHeader className="bg-[#020617] text-white py-8 px-10 border-b border-white/10">
                <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                    <div>
                        <div className="flex items-center gap-3 mb-2">
                            <Zap className="text-primary h-4 w-4" />
                            <CardTitle className="text-xs font-black uppercase tracking-[0.4em] text-primary">Distribution War Room</CardTitle>
                        </div>
                        <CardDescription className="text-[10px] font-bold uppercase text-white/40 tracking-widest">Global Asset Propagation & Conversion Telemetry.</CardDescription>
                    </div>
                    {!assets && (
                        <Button onClick={loadAssets} disabled={loading} className="h-12 px-8 rounded-none font-black uppercase text-xs tracking-widest bg-primary hover:bg-primary/90 shadow-xl shadow-primary/20">
                            {loading ? <Loader2 className="animate-spin h-4 w-4" /> : <Bot className="mr-2 h-4 w-4" />}
                            Deploy Growth Agents
                        </Button>
                    )}
                </div>
            </CardHeader>
            <CardContent className="p-10">
                {!assets ? (
                    <div className="text-center py-32 border-2 border-dashed border-primary/10 opacity-30 flex flex-col items-center justify-center space-y-6">
                        <Bot size={64} className="text-primary" />
                        <p className="text-[11px] font-black uppercase tracking-[0.3em]">Initialize growth cycle to generate trackable capital nodes.</p>
                    </div>
                ) : (
                    <div className="space-y-16">
                        <div className="grid md:grid-cols-3 gap-10">
                             <Card className="rounded-none border-primary/5 bg-slate-50 p-8 space-y-6 shadow-sm">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Target size={14}/> Channel ROI Alpha</h4>
                                <div className="space-y-6">
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center text-[10px] font-black uppercase"><span>LinkedIn</span><span className="text-primary">3.4x Alpha</span></div>
                                        <Progress value={85} className="h-1 rounded-none bg-primary/10" indicatorClassName="bg-primary" />
                                    </div>
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center text-[10px] font-black uppercase"><span>WhatsApp</span><span className="text-primary">1.2x Alpha</span></div>
                                        <Progress value={45} className="h-1 rounded-none bg-primary/10" indicatorClassName="bg-primary" />
                                    </div>
                                </div>
                             </Card>
                             <Card className="rounded-none border-primary/5 bg-slate-50 p-8 space-y-6 shadow-sm">
                                <h4 className="text-[10px] font-black uppercase tracking-[0.3em] text-primary flex items-center gap-2"><Globe size={14}/> Node Discovery</h4>
                                <div className="grid grid-cols-2 gap-8">
                                    <div className="space-y-1"><p className="text-[9px] font-black opacity-40 uppercase tracking-widest">Direct Views</p><p className="text-3xl font-black tracking-tighter">{project.trafficStats?.direct || 1240}</p></div>
                                    <div className="space-y-1"><p className="text-[9px] font-black opacity-40 uppercase tracking-widest">Conversions</p><p className="text-3xl font-black text-green-600 tracking-tighter">4.2%</p></div>
                                </div>
                             </Card>
                             <Card className="rounded-none border-none bg-[#020617] text-white p-8 space-y-6 shadow-2xl relative overflow-hidden">
                                <div className="scanning-line absolute inset-0 opacity-10 pointer-events-none"></div>
                                <p className="text-[10px] font-black uppercase tracking-[0.3em] text-primary relative z-10">Strategic Advisor Signal</p>
                                <p className="text-xs font-bold leading-loose uppercase tracking-tight text-white/80 relative z-10">"Professional investor node density is peaking on LinkedIn. Redirect high-alpha messaging pack 03 for maximum conversion velocity."</p>
                             </Card>
                        </div>

                        <Tabs defaultValue="whatsapp" className="w-full">
                            <TabsList className="bg-secondary/30 h-14 p-1 rounded-none border-b-2 border-primary/10 w-full justify-start gap-6 px-4">
                                <TabsTrigger value="whatsapp" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">WhatsApp</TabsTrigger>
                                <TabsTrigger value="linkedin" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">LinkedIn</TabsTrigger>
                                <TabsTrigger value="email" className="rounded-none data-[state=active]:bg-primary data-[state=active]:text-white font-black text-[10px] uppercase tracking-widest h-full px-8">Email Infrastructure</TabsTrigger>
                            </TabsList>
                            
                            <TabsContent value="whatsapp" className="pt-12 space-y-8">
                                {assets.whatsapp.map((msg, i) => (
                                    <div key={i} className="group relative p-8 bg-white border-2 border-primary/5 hover:border-primary/20 transition-all rounded-none shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                                        <div className="flex-1 space-y-4">
                                            <div className="flex items-center gap-3">
                                                <Badge className="bg-primary/10 text-primary rounded-none font-black text-[9px] uppercase h-5 tracking-widest">NODE WA-0{i+1}</Badge>
                                            </div>
                                            <p className="text-base font-bold uppercase leading-relaxed text-foreground/80 italic">"{msg}"</p>
                                        </div>
                                        <Button onClick={() => copyToClipboard(msg)} className="rounded-none font-black text-[10px] uppercase h-10 tracking-widest min-w-[140px]"><Copy className="mr-2 h-3.5 w-3.5" /> Copy Node</Button>
                                    </div>
                                ))}
                            </TabsContent>

                            <TabsContent value="linkedin" className="pt-12 space-y-8">
                                {assets.linkedin.map((post, i) => (
                                    <div key={i} className="group relative p-8 bg-white border-2 border-primary/5 hover:border-primary/20 transition-all rounded-none shadow-sm space-y-6">
                                        <div className="flex justify-between items-center">
                                            <Badge className="bg-primary text-white rounded-none font-black text-[9px] uppercase h-6 px-3 tracking-[0.2em]">PROFESSIONAL PACK 0{i+1}</Badge>
                                        </div>
                                        <div className="p-6 bg-slate-50 border-l-4 border-l-primary">
                                            <p className="text-sm font-bold uppercase leading-loose text-foreground/70">{post}</p>
                                        </div>
                                        <div className="flex justify-end pt-4 border-t border-primary/5">
                                            <Button variant="ghost" onClick={() => copyToClipboard(post)} className="rounded-none font-black text-[10px] uppercase tracking-widest text-primary h-8"><Copy className="mr-2 h-3 w-3" /> Ingest node</Button>
                                        </div>
                                    </div>
                                ))}
                            </TabsContent>

                            <TabsContent value="email" className="pt-12 space-y-12">
                                {assets.email.map((mail, i) => (
                                    <Card key={i} className="rounded-none border-2 border-primary/10 bg-white overflow-hidden shadow-xl">
                                        <CardHeader className="bg-secondary/20 border-b p-6">
                                            <p className="text-[9px] font-black text-primary uppercase tracking-[0.3em] mb-2">Institutional Investor Outreach 0{i+1}</p>
                                            <div className="text-sm font-black uppercase tracking-tight">Subject: {mail.subject}</div>
                                        </CardHeader>
                                        <CardContent className="p-8">
                                            <div className="bg-white border-2 border-dashed border-primary/10 p-10 font-bold text-sm leading-relaxed uppercase tracking-tight text-foreground/60 whitespace-pre-wrap">
                                                {mail.body}
                                            </div>
                                        </CardContent>
                                        <CardFooter className="bg-slate-50 border-t p-4 justify-end">
                                            <Button onClick={() => copyToClipboard(`${mail.subject}\n\n${mail.body}`)} className="rounded-none font-black text-[10px] h-10 px-8 uppercase tracking-widest">Deploy Email Pack</Button>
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
    const totalInvested = useMemo(() => investments.reduce((sum, inv) => sum + (inv.investmentAmount || 0), 0), [investments]);
    
    return (
        <div className="space-y-10">
            <div className="grid gap-6 md:grid-cols-3">
                <Card className="bg-[#020617] text-white border-none shadow-2xl rounded-none flex flex-col justify-center p-10">
                    <p className="text-[10px] font-black uppercase tracking-[0.5em] text-primary mb-6">Capital Deployment</p>
                    <div className="text-6xl font-black tracking-tighter leading-none">{formatCurrency(totalInvested)}</div>
                    <p className="text-[10px] font-mono opacity-50 mt-4 uppercase tracking-widest">{investments.length} Active Yield Nodes</p>
                </Card>
                <Card className="rounded-none border-primary/10 bg-white p-10 flex flex-col justify-center shadow-xl">
                    <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-3 text-muted-foreground">Portfolio Alpha</p>
                    <div className="text-4xl font-black tracking-tighter text-green-600">+14.2%</div>
                </Card>
            </div>

            <div className="space-y-10">
                {investments.map(inv => {
                    const image = getPlaceholderImage(inv.project.imageHint || 'asset-node-1');
                    return (
                        <Card key={inv.id} className="rounded-none border-2 border-primary/5 hover:border-primary/20 transition-all shadow-xl bg-white overflow-hidden group">
                            <div className="flex flex-col lg:flex-row min-h-[300px]">
                                <div className="relative w-full lg:w-80 h-64 lg:h-auto bg-[#020617]">
                                    <Image src={image.imageUrl} alt={inv.project.title} fill className="object-cover opacity-60" />
                                </div>
                                <div className="flex-1 p-10 flex flex-col justify-between">
                                    <div className="flex justify-between items-start">
                                        <div className="space-y-2">
                                            <h3 className="text-2xl font-black uppercase tracking-tighter">{inv.project.title}</h3>
                                            <Badge className="rounded-none text-[9px] font-black uppercase tracking-[0.2em] h-6 px-3 bg-primary text-white border-none">{inv.project.type} NODE</Badge>
                                        </div>
                                        <Badge variant="outline" className="rounded-none font-black text-[10px] uppercase border-primary/20">{inv.status}</Badge>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-8 pt-8 border-t border-primary/5">
                                        <div><p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-1">Position size</p><p className="text-xl font-black">{formatCurrency(inv.investmentAmount)}</p></div>
                                        <div><p className="text-[9px] font-black uppercase tracking-widest opacity-40 mb-1">Equity Alpha</p><p className="text-xl font-black text-primary">{(inv.equityPercentagePurchased || 0).toFixed(2)}%</p></div>
                                        <div className="flex items-end justify-end"><Button variant="outline" size="sm" className="rounded-none font-black text-[10px] uppercase h-10 px-6" asChild><Link href={`/projects/${inv.project.slug}`}>View Technical Annex <ArrowUpRight size={14} className="ml-2"/></Link></Button></div>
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

function OwnerCampaignsView({ myCampaigns }: { myCampaigns: Project[] }) {
    const [selectedProject, setSelectedProject] = useState<Project | null>(null);

    return (
        <div className="space-y-16">
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-4">
                <Card className="bg-[#020617] text-white p-10 rounded-none shadow-2xl">
                    <p className="text-[10px] font-black uppercase tracking-[0.4em] text-primary mb-6">Deployment Alpha</p>
                    <div className="text-5xl font-black tracking-tighter leading-none">{myCampaigns.length} Nodes</div>
                </Card>
                <Card className="bg-white p-10 border-2 border-primary/10 rounded-none shadow-xl">
                    <p className="text-[10px] font-black uppercase tracking-widest opacity-40 mb-4">Capital Ingested</p>
                    <div className="text-4xl font-black tracking-tighter">{formatCurrency(myCampaigns.reduce((sum, p) => sum + (p.raisedAmount || 0), 0))}</div>
                </Card>
            </div>

            <Card className="rounded-none border-primary/10 shadow-2xl bg-white overflow-hidden">
                <CardHeader className="bg-secondary/10 border-b flex flex-row items-center justify-between py-8 px-10">
                    <div>
                        <CardTitle className="text-sm font-black uppercase tracking-[0.3em]">Infrastructure Telemetry</CardTitle>
                        <CardDescription className="text-[10px] font-bold uppercase opacity-50 tracking-widest">Monitor real-time capitalization of active pipelines.</CardDescription>
                    </div>
                </CardHeader>
                <CardContent className="p-0">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest pl-10">Specification</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest text-center">Status node</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest">Ingestion Velocity</TableHead>
                                <TableHead className="text-[10px] font-black uppercase tracking-widest text-right pr-10">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {myCampaigns.map(p => {
                                const percentage = Math.round(((p.raisedAmount || 0) / (p.fundingTarget || 1)) * 100);
                                return (
                                    <TableRow key={p.id} className="hover:bg-primary/5 transition-colors">
                                        <TableCell className="pl-10 py-8">
                                            <div className="font-black text-base uppercase tracking-tight">{p.title}</div>
                                            <div className="text-[10px] font-bold text-muted-foreground uppercase">{p.type} Node</div>
                                        </TableCell>
                                        <TableCell className="text-center"><Badge className="rounded-none text-[9px] font-black uppercase tracking-widest h-6 px-4 bg-slate-100 text-slate-800">{p.status?.toUpperCase() || 'DRAFT'}</Badge></TableCell>
                                        <TableCell className="w-80">
                                            <div className="space-y-2">
                                                <div className="flex justify-between text-[10px] font-black uppercase"><span>{formatCurrency(p.raisedAmount)}</span><span>{percentage}%</span></div>
                                                <Progress value={percentage} className="h-1 rounded-none" indicatorClassName="bg-primary" />
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-right pr-10">
                                            <Button variant="outline" size="sm" className="rounded-none font-black text-[10px] uppercase h-10 px-6 border-2 border-primary/20 hover:bg-primary hover:text-white" onClick={() => setSelectedProject(p)}>Command HUD <Activity size={14} className="ml-2"/></Button>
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
                <div className="flex items-center gap-3"><div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"/><span className="text-[10px] font-black uppercase tracking-[0.4em] text-primary">Strategic memory: Operational</span></div>
                <h1 className="text-5xl font-black uppercase tracking-tighter">{isInvestor ? 'Asset Portfolio' : 'Infrastructure Pipelines'}</h1>
            </header>

            {isInvestor ? <InvestorPortfolioView investments={myInvestments} type="All" /> : <OwnerCampaignsView myCampaigns={myCampaigns} />}
        </div>
    )
}
