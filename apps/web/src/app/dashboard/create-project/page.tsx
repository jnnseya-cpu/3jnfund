
'use client';

import { Target, ImagePlus, Video, Eye, Check } from 'lucide-react';
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useForm, useWatch, type Control } from 'react-hook-form';
import { zodResolver } from '@/lib/zod-resolver';
import { z } from 'zod';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Stepper, StepperItem, StepperNext, StepperPrevious, useStepper } from '@/components/ui/stepper';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { 
    Zap, 
    Loader2, 
    ShieldCheck, 
    Calculator, 
    ArrowRight,
    Lock,
    PieChart,
    Info,
    CheckCircle2,
    Save,
    Bot,
    Rocket,
    Lightbulb,
    PenLine
} from 'lucide-react';
import { countries } from '@/lib/countries';
import { projectCategories } from '@/lib/data';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/hooks/use-toast';
import { useRouter } from 'next/navigation';
import { useKycGate } from '@/hooks/useKycGate';
import { useAutosave } from '@/hooks/use-autosave';
import { formatCurrency, calculateProjectFundingNode, cn } from '@/lib/utils';
import { CAMPAIGN_RULES, EQUITY_RULES, ROYALTY_RULES, PAYOUT_BASES, PAYOUT_FREQUENCIES, clampCampaignDays, offerSummary, periodWord, termsProblem } from '@3jn/shared/deal-terms';
import { DEAL_TYPES } from '@3jn/shared/project-options';
import { runAiFeature, updateUserProfile } from '@/lib/api-frontend-services';
import { apiRequest } from '@/lib/api-client';
import { ReadinessBadge } from '@/components/readiness';
import { RiskBadge, RiskPanel } from '@/components/risk';
import { ProjectVideo } from '@/components/project/video';
import { useI18n, useT } from '@/lib/i18n';
import { localeOf } from '@3jn/shared/i18n';
import { MarketsPicker } from '@/components/markets-picker';
import { PersistenceEngine } from '@/lib/persistence/autosave';
import { JourneySteps, fillEmpty, isJourneyEmpty, oneOf, useFounderJourney, type FounderJourney } from '@/lib/founder-journey';

/**
 * @fileOverview Institutional Project Deployment Wizard V60.
 * Core function: 7-Step Sovereign Ingestion cycle with persistent data model.
 * Remediated: Closed SelectContent tags and aligned schema with Rule 51/49.
 */

const projectSchema = z.object({
  title: z.string().min(5, 'Asset title too short.'),
  category: z.string().min(1, 'Choose a sector.'),
  location: z.string().min(2, 'Choose a country.'),
  /** Where the founder lives (may differ from where the business is based). */
  founderCountry: z.string().default(''),
  /** Where the business sells: up to 5 countries, or ["Worldwide"]. */
  tradingMarkets: z.array(z.string()).max(5, 'Choose up to 5 countries, or worldwide.').default([]),
  founderName: z.string().min(2, "Enter the founder's name."),
  founderProfile: z.string().min(50, 'Tell investors a little more about the founder (at least 50 characters).'),
  shortSummary: z.string().min(20).max(300),
  /** Anything else the founder wants the AI to use (plan, figures, terms), in their own words. Not shown to investors. */
  founderNotes: z.string().max(8000).default(''),
  fullDescription: z.string().min(100),
  fundingRequestAmount: z.coerce.number().min(10),
  campaignDurationDays: z.coerce.number().int().min(CAMPAIGN_RULES.minDays, 'A raise must stay open for at least 1 month (30 days).').max(CAMPAIGN_RULES.maxDays, 'A raise can stay open for at most 3 months (90 days).'),
  /** Percentage of the target the raise must reach to succeed (sent to the server as an amount). */
  minimumFundingThreshold: z.coerce.number().min(1, 'At least 1%.').max(100, 'At most 100%.'),
  useOfFunds: z.string().min(50),
  fundingType: z.enum(['Equity', 'Royalty']),
  equityOffered: z.coerce.number().min(0).max(EQUITY_RULES.investorPoolMaxPct, `You can offer at most ${EQUITY_RULES.investorPoolMaxPct}%.`),
  profitShareOffered: z.coerce.number().min(0).max(ROYALTY_RULES.revenueShareMaxPct, `At most ${ROYALTY_RULES.revenueShareMaxPct}% of revenue.`),
  royaltyRepaymentCap: z.coerce.number().min(ROYALTY_RULES.repaymentCapMin).max(ROYALTY_RULES.repaymentCapMax),
  royaltyTermMonths: z.coerce.number().int().min(ROYALTY_RULES.termMonthsMin).max(ROYALTY_RULES.termMonthsMax),
  royaltyPayoutFrequency: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY']),
  royaltyPayoutBasis: z.enum(['NET_COLLECTED_REVENUE', 'ADJUSTED_PROJECT_PROFIT']),
  royaltyCommencementMonths: z.coerce.number().int().min(0).max(24),
  royaltyGraceDays: z.coerce.number().int().min(7).max(90),
  minimumInvestmentAmount: z.coerce.number().min(1),
  maximumInvestmentAmount: z.coerce.number().min(10),
  revenueForecast: z.string().min(50),
  expenseForecast: z.string().min(50),
  profitForecast: z.string().min(50),
  cashFlowForecast: z.string().min(50),
  breakEvenAnalysis: z.string().min(30),
  investorReturnSimulation: z.string().min(50),
  campaignHeadline: z.string().min(10),
  campaignShortPitch: z.string().min(50),
  campaignFullPitch: z.string().min(100),
  investorFaq: z.string().min(50),
  campaignRiskNote: z.string().min(50),
  /** The marketplace picture (required to submit) and an optional video: the founder's own uploads or a YouTube / Vimeo link. */
  /** Numbers behind the raise page's charts and workflows (written by the AI with the raise). */
  visuals: z.any().nullable().default(null),
  imageUrl: z.string().max(2000).default(''),
  videoUrl: z.string().max(2000).default(''),
  founderDeclaration: z.boolean().refine(v => v === true, "Mandatory declaration."),
  riskDisclosureAccepted: z.boolean().refine(v => v === true, "Mandatory disclosure."),
  termsAccepted: z.boolean().refine(v => v === true, "Mandatory terms agreement."),
});

type ProjectFormValues = z.infer<typeof projectSchema>;

const FORM_DEFAULTS: ProjectFormValues = {
    title: '', category: '', location: '', founderCountry: '', tradingMarkets: [], founderName: '', founderProfile: '', shortSummary: '', founderNotes: '', fullDescription: '',
    fundingRequestAmount: 1000, campaignDurationDays: 30, minimumFundingThreshold: 80, useOfFunds: '',
    fundingType: 'Equity', equityOffered: 10, profitShareOffered: 5, royaltyRepaymentCap: 1.5, royaltyTermMonths: 60, royaltyPayoutFrequency: 'QUARTERLY', royaltyPayoutBasis: 'NET_COLLECTED_REVENUE', royaltyCommencementMonths: 0, royaltyGraceDays: 30, minimumInvestmentAmount: 10, maximumInvestmentAmount: 1000,
    revenueForecast: '', expenseForecast: '', profitForecast: '', cashFlowForecast: '', breakEvenAnalysis: '', investorReturnSimulation: '',
    campaignHeadline: '', campaignShortPitch: '', campaignFullPitch: '', investorFaq: '', campaignRiskNote: '',
    imageUrl: '', videoUrl: '', visuals: null,
    founderDeclaration: false, riskDisclosureAccepted: false, termsAccepted: false,
};

/** Credits the raise autopilot costs (RAISE_AUTOPILOT in the AI gateway). */
const AUTOPILOT_ACU = 150;
/** Credits the financials autopilot costs (RAISE_FINANCIALS in the AI gateway). */
const FINANCIALS_ACU = 100;
/** The six texts of step 4 (Financials). */
const FINANCIAL_FIELDS = ['revenueForecast', 'expenseForecast', 'profitForecast', 'cashFlowForecast', 'breakEvenAnalysis', 'investorReturnSimulation'] as const;
/** Step 1 fields the autopilot needs before it can draft the rest. */
const BASIC_FIELDS = ['title', 'category', 'location', 'founderName', 'founderProfile', 'shortSummary'] as const;
/** Fields of steps 2 to 5 that the autopilot drafts. Declarations and submission stay with the founder. */
const AUTOPILOT_FIELDS = [
    'fullDescription', 'fundingRequestAmount', 'campaignDurationDays', 'minimumFundingThreshold', 'useOfFunds',
    'fundingType', 'equityOffered', 'profitShareOffered', 'royaltyRepaymentCap', 'royaltyTermMonths', 'royaltyPayoutFrequency',
    'royaltyPayoutBasis', 'royaltyCommencementMonths', 'royaltyGraceDays', 'minimumInvestmentAmount', 'maximumInvestmentAmount',
    'revenueForecast', 'expenseForecast', 'profitForecast', 'cashFlowForecast', 'breakEvenAnalysis', 'investorReturnSimulation',
    'campaignHeadline', 'campaignShortPitch', 'campaignFullPitch', 'investorFaq', 'campaignRiskNote',
] as const satisfies readonly (keyof ProjectFormValues)[];

/** A field the founder has not filled in yet: empty, or still the form's default. */
const untouched = (form: { getValues: (k: keyof ProjectFormValues) => unknown }, k: keyof ProjectFormValues) => {
    const v = form.getValues(k);
    return v === undefined || v === null || v === '' || v === FORM_DEFAULTS[k] || (typeof FORM_DEFAULTS[k] === 'number' && Number(v) === FORM_DEFAULTS[k]);
};

/** Fields the AI filled in this session: running the AI again may replace them. */
const aiFilled = new Set<string>();

/** The founder typed or picked this field on this visit (not loaded from a saved draft or plan, not AI-filled). */
const editedNow = (form: any, k: keyof ProjectFormValues) => !!form.getFieldState(k).isDirty && !aiFilled.has(k) && !untouched(form, k);

/**
 * Fields of steps 2 to 5 already filled in before the AI runs: from a saved draft or the founder's plan (the AI
 * tools), not typed on this visit. They may belong to an earlier business, so the founder decides whether the AI
 * replaces them.
 */
function prefilledFields(form: any) {
    return AUTOPILOT_FIELDS.filter((k) => !untouched(form, k) && !editedNow(form, k));
}

/** What the autopilot researches: the business itself (the server keys its research brief on exactly these). */
function researchSubject(v: ProjectFormValues) {
    return {
        title: v.title,
        category: v.category,
        location: v.location,
        shortSummary: v.shortSummary.trim(),
        founderCountry: v.founderCountry || undefined,
        tradingMarkets: v.tradingMarkets?.length ? v.tradingMarkets : undefined,
    };
}

/** Live market research started while the founder is still on step 1, so the autopilot can start writing at once. */
let earlyResearch: { key: string; started: number; done: boolean; promise: Promise<unknown> } | null = null;

function startResearch(v: ProjectFormValues) {
    const subject = researchSubject(v);
    if (!subject.title || !subject.category || !subject.location || subject.shortSummary.length < 30) return;
    const key = JSON.stringify(subject);
    if (earlyResearch?.key === key) return;
    const entry = { key, started: Date.now(), done: false, promise: Promise.resolve() as Promise<unknown> };
    // Free (the autopilot pays for it); a failure only means the autopilot researches itself.
    entry.promise = runAiFeature('RAISE_AUTOPILOT_RESEARCH', subject).catch(() => undefined).finally(() => { entry.done = true; });
    earlyResearch = entry;
}

/**
 * Once step 1 is written, the AI drafts steps 2 to 5. What the founder typed on this visit is always kept. Fields
 * filled earlier (a saved draft or the plan) are replaced when `replace` is true, and kept otherwise. The amount,
 * deal type and stake the founder states in their summary are read by the server and used exactly.
 */
async function runAutopilot(form: any, replace: boolean) {
    const v = form.getValues() as ProjectFormValues;
    const own = (k: keyof ProjectFormValues) => editedNow(form, k) || (!replace && !untouched(form, k) && !aiFilled.has(k));
    // A deal type the founder clicked counts as chosen, even when it is the default (Equity).
    const ownType = (form.getFieldState('fundingType').isDirty && !aiFilled.has('fundingType')) || own('fundingType');
    const type = ownType ? v.fundingType : undefined;
    // Research already running for this business: wait for it rather than paying for it twice.
    if (earlyResearch?.key === JSON.stringify(researchSubject(v))) await earlyResearch.promise;
    const founderFields: Record<string, string | number> = {};
    for (const k of AUTOPILOT_FIELDS) {
        if (!(k === 'fundingType' ? ownType : own(k))) continue;
        const value = v[k];
        if (typeof value === 'number' || typeof value === 'string') founderFields[k] = typeof value === 'string' ? value.slice(0, 6000) : value;
        else if (value !== undefined && value !== null && !Number.isNaN(Number(value))) founderFields[k] = Number(value);
    }
    const draft = await runAiFeature<Partial<ProjectFormValues> & { notices?: TermNotice[]; scopeGap?: ScopeGap | null; visuals?: unknown }>('RAISE_AUTOPILOT', {
        title: v.title,
        category: v.category,
        location: v.location,
        shortSummary: v.shortSummary.trim(),
        founderName: v.founderName || undefined,
        founderProfile: v.founderProfile || undefined,
        founderCountry: v.founderCountry || undefined,
        tradingMarkets: v.tradingMarkets?.length ? v.tradingMarkets : undefined,
        founderNotes: v.founderNotes?.trim() || undefined,
        ...(Object.keys(founderFields).length ? { founderFields } : {}),
        ...(type ? { fundingType: type } : {}),
        ...(own('fundingRequestAmount') ? { fundingRequestAmount: Number(v.fundingRequestAmount) } : {}),
        ...(type === 'Equity' && own('equityOffered') ? { equityOffered: Number(v.equityOffered) } : {}),
        ...(type === 'Royalty' && own('profitShareOffered') ? { profitShareOffered: Number(v.profitShareOffered) } : {}),
    });
    let filled = 0;
    let kept = 0;
    for (const k of AUTOPILOT_FIELDS) {
        const value = draft[k];
        if (value === undefined || value === null || value === '') continue;
        if (k === 'fundingType' ? ownType : own(k)) {
            kept++;
            continue;
        }
        form.setValue(k, value, { shouldDirty: true });
        aiFilled.add(k);
        filled++;
    }
    // The numbers behind the charts and workflows on the raise page.
    if (draft.visuals) form.setValue('visuals', draft.visuals, { shouldDirty: true });
    return { filled, kept, notices: draft.notices ?? [], scopeGap: draft.scopeGap ?? null };
}

/** A term the founder gave that the platform rules do not allow, and the value used instead (from the server). */
type TermNotice = { field: string; stated: number; used: number; min: number; max: number };
/** The business the founder describes costs more than the amount they chose (the AI's costing, from live research). */
type ScopeGap = { neededUsd: number; raisingUsd: number; items: { item: string; costUsd: number; basis: string }[] };
type AutopilotResult = { filled: number; kept: number; notices: TermNotice[]; scopeGap: ScopeGap | null };

/** The form label of each term a notice can be about. */
const NOTICE_LABELS: Record<string, string> = {
    fundingRequestAmount: 'Requested Capital',
    equityOffered: 'Equity offered to investors',
    profitShareOffered: 'Revenue share offered to investors',
    royaltyRepaymentCap: 'Repayment cap',
    royaltyTermMonths: 'Revenue-share term (months)',
    minimumInvestmentAmount: 'Minimum investment',
    campaignDurationDays: 'Duration (Days)',
    minimumFundingThreshold: 'Raise succeeds at (% of target)',
};

const DRAFT_COLLECTION = 'projectDrafts';
const DRAFT_DOC = 'latest_deployment_node';
/** Remembers, for this browser session, that the founder chose to fill in the raise themselves. */
const START_CHOICE_KEY = '3jn.raise.start';

/** Texts the founder writes in the form: a saved draft with any of them filled in is real work. */
const DRAFT_TEXT_FIELDS = [
    'title', 'founderName', 'founderProfile', 'shortSummary', 'fullDescription', 'useOfFunds',
    'revenueForecast', 'expenseForecast', 'profitForecast', 'cashFlowForecast', 'breakEvenAnalysis', 'investorReturnSimulation',
    'campaignHeadline', 'campaignShortPitch', 'campaignFullPitch', 'investorFaq', 'campaignRiskNote',
] as const;
const hasDraftContent = (d: Partial<ProjectFormValues> | null | undefined) =>
    !!d && DRAFT_TEXT_FIELDS.some((k) => typeof d[k] === 'string' && (d[k] as string).trim() !== '');

const clampTo = (n: number | undefined, min: number, max: number) => (n === undefined || !Number.isFinite(n) ? undefined : Math.min(max, Math.max(min, n)));
/** At most `max` characters, cut at a word. */
const cutText = (text: string | undefined, max: number) => {
    const s = (text ?? '').trim();
    return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
};

/** The raise form's values that the founder's plan (the AI tools) already knows. */
function raiseFromPlan(j: FounderJourney | null): Partial<ProjectFormValues> {
    if (!j) return {};
    const b = j.business ?? {};
    const terms = j.terms;
    const pr = j.projections;
    const pitch = j.pitch;
    const freq = PAYOUT_FREQUENCIES.find((f) => f.value === terms?.payoutFrequency)?.value;
    const termMonths = clampTo(terms?.termMonths, ROYALTY_RULES.termMonthsMin, ROYALTY_RULES.termMonthsMax);
    const values: Partial<ProjectFormValues> = {
        title: b.title || j.idea?.name,
        category: oneOf(b.sector, projectCategories),
        location: oneOf(b.location, countries),
        shortSummary: cutText(pitch?.shortPitch || b.description || j.idea?.summary, 300) || undefined,
        fullDescription: pitch?.fullPitch || b.description,
        fundingRequestAmount: terms?.targetAmount ?? b.targetAmount,
        fundingType: terms?.fundingType ?? b.fundingType,
        minimumInvestmentAmount: terms?.minimumInvestment,
        equityOffered: clampTo(terms?.equityOffered, 0, EQUITY_RULES.investorPoolMaxPct),
        profitShareOffered: clampTo(terms?.profitShareOffered, 0, ROYALTY_RULES.revenueShareMaxPct),
        royaltyRepaymentCap: clampTo(terms?.repaymentCap, ROYALTY_RULES.repaymentCapMin, ROYALTY_RULES.repaymentCapMax),
        royaltyTermMonths: termMonths === undefined ? undefined : Math.round(termMonths),
        royaltyPayoutFrequency: freq,
        campaignDurationDays: terms?.campaignDays ? clampCampaignDays(terms.campaignDays) : undefined,
        useOfFunds: pr?.useOfFunds,
        revenueForecast: pr?.revenueForecast,
        expenseForecast: pr?.expenseForecast,
        profitForecast: pr?.profitForecast,
        cashFlowForecast: pr?.cashFlowForecast,
        breakEvenAnalysis: pr?.breakEvenAnalysis,
        investorReturnSimulation: pr?.investorReturns,
        campaignHeadline: pitch?.headline,
        campaignShortPitch: pitch?.shortPitch,
        campaignFullPitch: pitch?.fullPitch,
        investorFaq: pitch?.investorFaq,
        campaignRiskNote: pitch?.riskNote,
    };
    return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined && v !== null && v !== '')) as Partial<ProjectFormValues>;
}

/** Shown first to a founder with no draft and no plan yet: fill in the raise, or build it with the AI tools. */
function StartChooser({ onManual }: { onManual: () => void }) {
    const t = useT();
    return (
        <Card className="border-primary/5 shadow-2xl bg-card overflow-hidden">
            <CardHeader className="border-b p-8">
                <CardTitle className="text-2xl font-bold">{t('How do you want to start?')}</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-6 p-8 md:grid-cols-2">
                <div className="flex flex-col gap-4 rounded-2xl border-2 p-6">
                    <p className="flex items-center gap-2 text-lg font-bold"><PenLine className="h-5 w-5 text-primary" /> {t('I already have my business')}</p>
                    <p className="text-sm text-muted-foreground">{t('Write the basics and a short summary; the AI can then draft the rest for you to check.')}</p>
                    <Button type="button" onClick={onManual} className="mt-auto h-12 font-bold text-xs">{t('Fill in the raise yourself')} <ArrowRight className="ml-2 h-4 w-4" /></Button>
                </div>
                <div className="flex flex-col gap-4 rounded-2xl border-2 p-6">
                    <p className="flex items-center gap-2 text-lg font-bold"><Bot className="h-5 w-5 text-primary" /> {t('Help me build it with AI')}</p>
                    <Link href="/dashboard/copilot" className="flex items-start gap-3 rounded-xl border p-4 hover:border-primary/40">
                        <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span><span className="block text-sm font-bold">{t('Launch Copilot')}</span><span className="block text-xs text-muted-foreground">{t('the AI does every step for you')}</span></span>
                    </Link>
                    <Link href="/dashboard/niche-finder" className="flex items-start gap-3 rounded-xl border p-4 hover:border-primary/40">
                        <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                        <span><span className="block text-sm font-bold">{t('Niche finder')}</span><span className="block text-xs text-muted-foreground">{t('step by step with the AI tools')}</span></span>
                    </Link>
                </div>
            </CardContent>
        </Card>
    );
}

/** Where the business sells, kept in the form. */
function FormMarkets({ form }: { form: any }) {
    const control = form.control as Control<{ tradingMarkets: string[]; location: string }>;
    const markets = useWatch({ control, name: 'tradingMarkets' }) ?? [];
    const based = useWatch({ control, name: 'location' });
    return <MarketsPicker value={markets} basedIn={based} onChange={(next) => form.setValue('tradingMarkets', next, { shouldDirty: true, shouldValidate: true })} />;
}

/** What the autopilot is doing while the founder waits: live research first, then the raise written in parts. */
function AutopilotProgress({ seconds, researched }: { seconds: number; researched: boolean }) {
    const t = useT();
    const steps = [
        t('Researching your market live: prices, costs, competitors and rules in your country'),
        t('Setting your offer and writing your business story'),
        t('Writing forecasts, pitch and investor questions on the final terms'),
    ];
    // Research usually takes 1 to 2 minutes, each writing stage about a minute (rough guide for the display only).
    const stage = researched ? (seconds < 60 ? 1 : 2) : seconds < 90 ? 0 : seconds < 150 ? 1 : 2;
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    return (
        <div role="status" aria-live="polite" className="space-y-3 rounded-xl border-2 border-primary/20 bg-primary/5 p-4 text-sm">
            <div className="flex items-center justify-between gap-3">
                <p className="font-bold">{t('The AI is drafting your raise')}</p>
                <span className="font-mono text-xs text-muted-foreground">{clock}</span>
            </div>
            <ol className="space-y-1.5">
                {steps.map((label, i) => (
                    <li key={label} className={cn('flex items-center gap-2 text-xs', i > stage && 'text-muted-foreground', i === stage && 'font-bold')}>
                        {i < stage ? <Check className="h-3.5 w-3.5 text-primary" /> : i === stage ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <span className="h-3.5 w-3.5" />}
                        {label}
                    </li>
                ))}
            </ol>
            <p className="text-xs text-muted-foreground">{t('Deep research takes time: usually 2 to 4 minutes. Keep this page open.')}</p>
        </div>
    );
}

function StepBasic({ form, onAutopilot }: { form: any; onAutopilot: (r: AutopilotResult) => void }) {
    const { nextStep } = useStepper();
    const t = useT();
    const { user, refreshUser } = useAuth();
    const { toast } = useToast();
    const [drafting, setDrafting] = useState(false);
    const [profileSaved, setProfileSaved] = useState(false);
    /** Fields filled in before (a saved draft or the plan): the founder chooses whether the AI replaces them. */
    const [askReplace, setAskReplace] = useState<number | null>(null);
    /** When the AI started drafting, for the progress shown meanwhile. */
    const [startedAt, setStartedAt] = useState<number | null>(null);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!startedAt) return;
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [startedAt]);

    // Once the founder has written the business basics on this visit and pauses, the market research starts.
    const [title, category, location, shortSummary] = form.watch(['title', 'category', 'location', 'shortSummary']);
    useEffect(() => {
        const typed = form.getFieldState('title').isDirty || form.getFieldState('shortSummary').isDirty;
        if (!typed) return;
        const id = window.setTimeout(() => startResearch(form.getValues()), 4000);
        return () => window.clearTimeout(id);
    }, [title, category, location, shortSummary, form]);

    /** Keeps the founder profile on the account, so every future raise starts with it filled in. */
    const saveProfile = async () => {
        const profile = String(form.getValues('founderProfile') ?? '').trim();
        if (profile.length < 50 || profile.length > 2000 || profile === (user?.bio ?? '').trim()) return;
        try {
            await updateUserProfile({ bio: profile });
            setProfileSaved(true);
            refreshUser().catch(() => undefined);
        } catch {
            // Saving to the account must never block the raise; the draft keeps the text anyway.
        }
    };
    const summary = String(useWatch({ control: form.control, name: 'shortSummary' }) ?? '');

    const autopilot = async (replace?: boolean) => {
        if (!(await form.trigger(BASIC_FIELDS))) return;
        if (replace === undefined) {
            const earlier = prefilledFields(form).length;
            if (earlier > 0) {
                setAskReplace(earlier);
                return;
            }
        }
        setAskReplace(null);
        void saveProfile();
        startResearch(form.getValues());
        setDrafting(true);
        setStartedAt(Date.now());
        setNow(Date.now());
        try {
            const result = await runAutopilot(form, replace ?? true);
            onAutopilot(result);
            nextStep();
        } catch (e: any) {
            toast({ variant: 'destructive', title: t('The AI could not draft your raise'), description: t(e?.message || 'Please try again.') });
        } finally {
            setDrafting(false);
            setStartedAt(null);
            refreshUser().catch(() => undefined);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="title" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Project Name')}</FormLabel><FormControl><Input {...field} className="h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="category" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Sector focus')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue placeholder={t('Choose a sector')} /></SelectTrigger></FormControl><SelectContent>{projectCategories.map(c => <SelectItem key={c} value={c}>{t(c)}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="location" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Where the business is based')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue placeholder={t('Select Country')} /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select></FormItem>
                )} />
                <FormField control={form.control} name="founderName" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Founder')}</FormLabel><FormControl><Input {...field} className="h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="founderCountry" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Where you (the founder) are based')}</FormLabel><Select onValueChange={field.onChange} value={field.value}><FormControl><SelectTrigger className="h-12 border-2"><SelectValue placeholder={t('Select Country')} /></SelectTrigger></FormControl><SelectContent>{countries.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent></Select><FormDescription className="text-xs">{t('It can differ from where the business is based.')}</FormDescription></FormItem>
                )} />
                <FormMarkets form={form} />
            </div>
            <FormField control={form.control} name="founderProfile" render={({ field }) => (
                <FormItem><FormLabel className="text-xs font-bold">{t('Founder profile')}</FormLabel><FormControl><Textarea rows={4} maxLength={2000} {...field} onBlur={() => { field.onBlur(); void saveProfile(); }} className="border-2" /></FormControl><FormDescription className="text-xs">{profileSaved ? t('Saved to your account: your next raise starts with it filled in.') : t('Saved to your account, so you only write it once. You can change it in Account settings.')}</FormDescription><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="shortSummary" render={({ field }) => (
                <FormItem><FormLabel className="text-xs font-bold">{t('Short summary (up to 300 characters)')}</FormLabel><FormControl><Textarea maxLength={300} {...field} className="border-2" /></FormControl><p className="text-xs text-muted-foreground tnum">{summary.length}/300</p><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="founderNotes" render={({ field }) => (
                <FormItem>
                    <FormLabel className="text-xs font-bold">{t('Everything else about your raise (optional)')}</FormLabel>
                    <FormControl><Textarea rows={6} maxLength={8000} {...field} className="border-2" placeholder={t('For example: we are raising US$2 million for 15% of the company, minimum investment US$100, open 60 days. The money goes to machines (50%), collection points (30%) and working capital (20%). Last year we sold 40 tonnes…')} /></FormControl>
                    <FormDescription className="text-xs">{t('Paste your plan, figures and terms in your own words. The AI uses exactly what you write here and in the summary, and only fills in what you leave out. Investors do not see this box.')}</FormDescription>
                    <FormMessage />
                </FormItem>
            )} />
            {summary.trim().length >= 20 ? (
                <div className="space-y-3 rounded-2xl border-2 border-primary/20 p-6">
                    <p className="flex items-center gap-2 text-sm font-bold"><Bot className="h-4 w-4 text-primary" /> {t('Let the AI do the rest')}</p>
                    <p className="text-xs text-muted-foreground">{t('What you wrote comes first: every figure and term you gave is used exactly. The AI drafts only what you left out (funding, offer terms, financials, pitch), within the platform rules. You check and change anything before you sign the declarations and submit.')}</p>
                    {askReplace !== null && !drafting && (
                        <div role="alertdialog" aria-label={t('Some of your raise is already filled in')} className="space-y-3 rounded-xl border-2 border-[#f2b84b]/50 bg-[#f2b84b]/5 p-4 text-sm">
                            <p className="font-bold">{t('{n} parts of your raise are already filled in, from a saved draft or your plan.', { n: askReplace })}</p>
                            <p className="text-xs text-muted-foreground">{t('If they were for another business or an older version, let the AI replace them so everything matches what you wrote above. Anything you typed on this page is always kept.')}</p>
                            <div className="flex flex-wrap gap-3">
                                <Button type="button" onClick={() => autopilot(true)} className="h-10 px-5 font-bold text-xs">{t('Replace them with the AI draft')}</Button>
                                <Button type="button" variant="outline" onClick={() => autopilot(false)} className="h-10 px-5 font-bold text-xs">{t('Keep them, fill in only what is empty')}</Button>
                            </div>
                        </div>
                    )}
                    {drafting && startedAt && (
                        <AutopilotProgress seconds={Math.max(0, Math.round((now - startedAt) / 1000))} researched={!!earlyResearch?.done} />
                    )}
                    <div className="flex flex-wrap items-center justify-end gap-4">
                        <button type="button" onClick={() => { void saveProfile(); nextStep(); }} disabled={drafting} className="text-xs font-bold text-muted-foreground underline-offset-4 hover:underline">{t('I will fill it in myself')}</button>
                        <Button type="button" onClick={() => autopilot()} disabled={drafting} className="h-12 px-8 font-bold text-xs">
                            {drafting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('The AI is drafting your raise…')}</> : <>{t('Continue: the AI fills in the rest ({n} credits)', { n: AUTOPILOT_ACU })} <ArrowRight className="ml-2 h-4 w-4"/></>}
                        </Button>
                    </div>
                </div>
            ) : (
                <div className="flex justify-end"><Button onClick={() => { void saveProfile(); nextStep(); }} className="h-12 px-8 font-bold text-xs">{t('Continue')} <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
            )}
        </div>
    );
}

function StepFunding({ form }: { form: any }) {
    const { nextStep } = useStepper();
    const t = useT();
    const requestAmount = useWatch({ control: form.control, name: 'fundingRequestAmount' }) || 0;
    const { successFee, publicTarget } = calculateProjectFundingNode(requestAmount);

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div className="grid md:grid-cols-2 gap-10">
                <div className="space-y-6">
                    <FormField control={form.control} name="fundingRequestAmount" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('Requested Capital')}</FormLabel><FormControl><Input type="number" {...field} className="h-14 border-2 font-bold text-xl" /></FormControl><FormMessage /></FormItem>
                    )} />
                    <div className="grid grid-cols-2 gap-6">
                         <FormField control={form.control} name="campaignDurationDays" render={({ field }) => (
                            <FormItem><FormLabel className="text-xs font-bold">{t('Duration (Days)')}</FormLabel><FormControl><Input type="number" min={CAMPAIGN_RULES.minDays} max={CAMPAIGN_RULES.maxDays} step={1} {...field} className="h-11 border-2" /></FormControl><p className="text-xs text-muted-foreground">{t('Between 30 days (1 month) and 90 days (3 months).')}</p><FormMessage /></FormItem>
                        )} />
                         <FormField control={form.control} name="minimumFundingThreshold" render={({ field }) => (
                            <FormItem><FormLabel className="text-xs font-bold">{t('Raise succeeds at (% of target)')}</FormLabel><FormControl><Input type="number" {...field} className="h-11 border-2" /></FormControl></FormItem>
                        )} />
                    </div>
                </div>
                <Card className="bg-[#020617] text-white p-8 space-y-6">
                    <h4 className="text-xs font-bold text-primary flex items-center gap-2"><Calculator size={14}/> {t('Capital breakdown')}</h4>
                    <div className="space-y-3">
                        <div className="flex justify-between text-xs font-bold opacity-60"><span>{t('Base Request')}</span><span>{formatCurrency(requestAmount)}</span></div>
                        <div className="flex justify-between text-xs font-bold text-primary"><span>{t('Platform Success Fee (5%)')}</span><span>+{formatCurrency(successFee)}</span></div>
                        <Separator className="bg-white/10" />
                        <div className="flex justify-between items-center"><span className="text-xs font-bold">{t('Public Target')}</span><span className="text-2xl font-bold text-primary">{formatCurrency(publicTarget)}</span></div>
                    </div>
                    <Alert className="bg-white/5 border-white/10 mt-6"><Info className="h-4 w-4 text-primary" /><AlertDescription className="text-xs font-bold text-white/60">{t('Target includes platform success fee. You receive your base request in full upon success.')}</AlertDescription></Alert>
                </Card>
            </div>
            <FormField control={form.control} name="useOfFunds" render={({ field }) => (
                <FormItem><FormLabel className="text-xs font-bold">{t('How the money will be used')}</FormLabel><FormControl><Textarea rows={5} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <div className="flex justify-between"><StepperPrevious className="">{t('Back')}</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 font-bold text-xs">{t('Continue')} <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepTerms({ form }: { form: any }) {
    const { nextStep } = useStepper();
    const { t, lang } = useI18n();
    const type = useWatch({ control: form.control, name: 'fundingType' }) as 'Equity' | 'Royalty';
    const equity = Number(useWatch({ control: form.control, name: 'equityOffered' }) || 0);
    const revenue = Number(useWatch({ control: form.control, name: 'profitShareOffered' }) || 0);
    const cap = Number(useWatch({ control: form.control, name: 'royaltyRepaymentCap' }) || 0);
    const term = Number(useWatch({ control: form.control, name: 'royaltyTermMonths' }) || 0);
    const freq = useWatch({ control: form.control, name: 'royaltyPayoutFrequency' }) as string;
    const problem = termsProblem({ type, fundingTarget: 1, equityOffered: equity, profitShareOffered: revenue, royaltyRepaymentCap: cap, royaltyTermMonths: term });

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div role="radiogroup" aria-label={t('Type of offer')} className="grid gap-4 md:grid-cols-2">
                {DEAL_TYPES.map((d) => (
                    <button
                        key={d.value}
                        type="button"
                        role="radio"
                        aria-checked={type === d.value}
                        onClick={() => form.setValue('fundingType', d.value, { shouldDirty: true })}
                        className={cn('rounded-2xl border-2 p-6 text-left transition-colors', type === d.value ? 'border-primary bg-primary/10' : 'border-border hover:border-primary/40')}
                    >
                        <p className="flex items-center gap-2 text-lg font-bold"><span className="h-3 w-3 rounded-full" style={{ background: d.value === 'Equity' ? '#338ced' : '#e76624' }} />{t(d.label)}</p>
                        <p className="mt-1.5 text-sm text-muted-foreground">{t(d.blurb)}</p>
                    </button>
                ))}
            </div>

            {type === 'Equity' ? (
                <div className="grid gap-6 md:grid-cols-3">
                    <FormField control={form.control} name="equityOffered" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('Share of the company offered to investors (%)')}</FormLabel><FormControl><Input type="number" step="0.1" {...field} className="h-12 border-2 font-bold" /></FormControl><FormDescription className="text-xs">{t('Up to {n}%.', { n: EQUITY_RULES.investorPoolMaxPct })}</FormDescription><FormMessage /></FormItem>
                    )} />
                    <div className="rounded-2xl border-2 p-4"><p className="text-xs font-bold text-muted-foreground">{t('You keep')}</p><p className="mt-1 text-3xl font-extrabold">{Math.max(0, 100 - equity)}%</p><p className="text-xs text-muted-foreground">{t('Always at least {n}%, so you keep control.', { n: EQUITY_RULES.founderMinPct })}</p></div>
                    <div className="rounded-2xl border-2 p-4"><p className="text-xs font-bold text-muted-foreground">{t('Most any one investor can own')}</p><p className="mt-1 text-3xl font-extrabold">{EQUITY_RULES.singleInvestorMaxPct}%</p><p className="text-xs text-muted-foreground">{t('Set by the platform for every equity raise.')}</p></div>
                </div>
            ) : (
                <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                    <FormField control={form.control} name="royaltyPayoutBasis" render={({ field }) => (
                        <FormItem className="md:col-span-2 lg:col-span-4"><FormLabel className="text-xs font-bold">{t("What investors' share is paid from")}</FormLabel>
                            <div role="radiogroup" className="grid gap-3 md:grid-cols-2">
                                {PAYOUT_BASES.map((b) => (
                                    <button key={b.value} type="button" role="radio" aria-checked={field.value === b.value} onClick={() => field.onChange(b.value)} className={cn('rounded-xl border-2 p-4 text-left text-sm', field.value === b.value ? 'border-primary bg-primary/10' : 'border-border')}>
                                        <span className="font-bold">{t(b.label)}</span>
                                        <span className="mt-1 block text-xs text-muted-foreground">{b.value === 'NET_COLLECTED_REVENUE' ? t('Cash actually collected, less tax collected for authorities, refunds and chargebacks. Simple to verify.') : t('Project profit after the allowable costs set out in the agreement. Needs clear accounting rules and is reviewed separately.')}</span>
                                    </button>
                                ))}
                            </div>
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="profitShareOffered" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('Share of revenue paid to investors (%)')}</FormLabel><FormControl><Input type="number" step="0.1" {...field} className="h-12 border-2 font-bold" /></FormControl><FormDescription className="text-xs">{t('Up to {n}%.', { n: ROYALTY_RULES.revenueShareMaxPct })}</FormDescription><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="royaltyRepaymentCap" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('Repay investors until they get (× their money)')}</FormLabel><FormControl><Input type="number" step="0.1" {...field} className="h-12 border-2 font-bold" /></FormControl><FormDescription className="text-xs">{t('Between {min}× and {max}×.', { min: ROYALTY_RULES.repaymentCapMin, max: ROYALTY_RULES.repaymentCapMax })}</FormDescription><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="royaltyTermMonths" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('Longest term (months)')}</FormLabel><FormControl><Input type="number" {...field} className="h-12 border-2 font-bold" /></FormControl><FormDescription className="text-xs">{t('Payments stop at the cap or this date.')}</FormDescription><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="royaltyPayoutFrequency" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('How often you pay')}</FormLabel>
                            <Select onValueChange={field.onChange} value={field.value}>
                                <FormControl><SelectTrigger className="h-12 border-2 font-bold"><SelectValue /></SelectTrigger></FormControl>
                                <SelectContent>{PAYOUT_FREQUENCIES.map((f) => <SelectItem key={f.value} value={f.value}>{t(f.label)}</SelectItem>)}</SelectContent>
                            </Select>
                        </FormItem>
                    )} />
                    <FormField control={form.control} name="royaltyCommencementMonths" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('First period starts (months after funding)')}</FormLabel><FormControl><Input type="number" min={0} max={24} {...field} className="h-12 border-2 font-bold" /></FormControl><FormDescription className="text-xs">{t('0 to start straight away; up to 24.')}</FormDescription><FormMessage /></FormItem>
                    )} />
                    <FormField control={form.control} name="royaltyGraceDays" render={({ field }) => (
                        <FormItem><FormLabel className="text-xs font-bold">{t('Days to report and pay after each period')}</FormLabel><FormControl><Input type="number" min={7} max={90} {...field} className="h-12 border-2 font-bold" /></FormControl><FormDescription className="text-xs">{t('After this, the report is overdue.')}</FormDescription><FormMessage /></FormItem>
                    )} />
                    <p className="text-sm text-muted-foreground md:col-span-2 lg:col-span-4">
                        {t('Example: on $100 of {basis} you pay investors ${amount} every {period}. Someone who invests $1,000 is repaid until they have received ${total}, or for {months} months, whichever comes first. You keep 100% of your shares.', {
                            basis: type === 'Royalty' && form.getValues('royaltyPayoutBasis') === 'ADJUSTED_PROJECT_PROFIT' ? t('profit') : t('revenue'),
                            amount: revenue.toLocaleString(localeOf(lang), { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
                            period: t(periodWord(freq)),
                            total: Math.round(1000 * cap).toLocaleString(localeOf(lang)),
                            months: term,
                        })}
                    </p>
                </div>
            )}

            <div className="grid gap-6 md:grid-cols-2">
                <FormField control={form.control} name="minimumInvestmentAmount" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Minimum investment ($)')}</FormLabel><FormControl><Input type="number" {...field} className="h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="maximumInvestmentAmount" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Maximum investment per person ($)')}</FormLabel><FormControl><Input type="number" {...field} className="h-12 border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>

            {problem && (
                <Alert variant="destructive">
                    <ShieldCheck className="h-4 w-4" />
                    <AlertDescription className="text-xs font-bold">{t(problem)}</AlertDescription>
                </Alert>
            )}

            <div className="flex justify-between pt-4 border-t"><StepperPrevious className="">{t('Back')}</StepperPrevious><Button onClick={nextStep} disabled={!!problem} className="h-12 px-8 font-bold text-xs">{t('Continue')} <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepFinancials({ form }: { form: any }) {
    const { nextStep } = useStepper();
    const t = useT();
    const { refreshUser } = useAuth();
    const { toast } = useToast();
    const [drafting, setDrafting] = useState(false);
    const values = useWatch({ control: form.control, name: FINANCIAL_FIELDS as unknown as string[] }) as string[];
    const empty = FINANCIAL_FIELDS.filter((_, i) => !String(values?.[i] ?? '').trim());
    const allFilled = empty.length === 0;

    /** The AI writes the financial texts from the business, the amount and the offer terms already entered. */
    const draftFinancials = async () => {
        if (allFilled && !window.confirm(t('Replace your financial texts with a new AI draft?'))) return;
        const v = form.getValues() as ProjectFormValues;
        const num = (x: unknown) => (Number.isFinite(Number(x)) ? Number(x) : undefined);
        setDrafting(true);
        try {
            const draft = await runAiFeature<Partial<Record<(typeof FINANCIAL_FIELDS)[number], string>> & { forecast?: { years?: unknown[]; breakEvenMonth?: number | null } | null }>('RAISE_FINANCIALS', {
                title: v.title,
                category: v.category || undefined,
                location: v.location || undefined,
                shortSummary: v.shortSummary.trim(),
                fullDescription: v.fullDescription?.trim() || undefined,
                fundingRequestAmount: num(v.fundingRequestAmount),
                fundingType: v.fundingType,
                equityOffered: num(v.equityOffered),
                profitShareOffered: num(v.profitShareOffered),
                royaltyRepaymentCap: num(v.royaltyRepaymentCap),
                royaltyTermMonths: num(v.royaltyTermMonths),
                royaltyPayoutFrequency: v.royaltyPayoutFrequency,
                minimumInvestmentAmount: num(v.minimumInvestmentAmount),
                useOfFunds: v.useOfFunds?.trim() || undefined,
            });
            const targets = allFilled ? FINANCIAL_FIELDS : empty;
            let filled = 0;
            for (const k of targets) {
                const text = draft[k];
                if (typeof text === 'string' && text.trim()) {
                    form.setValue(k, text.trim(), { shouldDirty: true, shouldValidate: true });
                    filled++;
                }
            }
            // The charts follow the new figures.
            if (filled && draft.forecast?.years?.length) {
                const cur = (form.getValues('visuals') ?? {}) as Record<string, unknown>;
                form.setValue('visuals', { ...cur, years: draft.forecast.years, breakEvenMonth: draft.forecast.breakEvenMonth ?? null }, { shouldDirty: true });
            }
            toast({ title: t('Financials drafted'), description: t('The AI wrote {n} of your financial texts. Check the figures and change anything that is not right.', { n: filled }) });
        } catch (e: any) {
            toast({ variant: 'destructive', title: t('The AI could not draft your financials'), description: t(e?.message || 'Please try again.') });
        } finally {
            setDrafting(false);
            refreshUser().catch(() => undefined);
        }
    };

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-primary/20 p-6">
                <div className="space-y-1">
                    <p className="flex items-center gap-2 text-sm font-bold"><Bot className="h-4 w-4 text-primary" /> {t('Let the AI write your financials')}</p>
                    <p className="max-w-xl text-xs text-muted-foreground">{t('Using your business, the amount and the offer terms you entered, the AI drafts all six texts below with consistent figures. It fills only empty boxes.')}</p>
                </div>
                <Button type="button" onClick={draftFinancials} disabled={drafting} className="h-12 px-6 font-bold text-xs">
                    {drafting
                        ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('The AI is writing your financials…')}</>
                        : allFilled
                            ? t('Rewrite with AI ({n} credits)', { n: FINANCIALS_ACU })
                            : t('Fill in with AI ({n} credits)', { n: FINANCIALS_ACU })}
                </Button>
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="revenueForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Revenue Forecast')}</FormLabel><FormControl><Textarea rows={4} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="expenseForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Expense Forecast')}</FormLabel><FormControl><Textarea rows={4} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="profitForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Profitability analytics')}</FormLabel><FormControl><Textarea rows={4} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="cashFlowForecast" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Cashflow velocity')}</FormLabel><FormControl><Textarea rows={4} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="grid md:grid-cols-2 gap-8">
                <FormField control={form.control} name="breakEvenAnalysis" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Break-even')}</FormLabel><FormControl><Textarea rows={4} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                <FormField control={form.control} name="investorReturnSimulation" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('ROI Simulation')}</FormLabel><FormControl><Textarea rows={4} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="flex justify-between pt-4 border-t"><StepperPrevious className="">{t('Back')}</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 font-bold text-xs">{t('Continue')} <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

/** Uploads a picture or video for the raise; returns its address on 3JN Fund. */
async function uploadRaiseFile(file: File, purpose: 'project_image' | 'project_video') {
    const f = new FormData();
    f.append('purpose', purpose);
    f.append('file', file);
    return apiRequest<{ id: string; url: string }>('/files', { method: 'POST', body: f });
}

const isVideoLink = (u: string) => {
    try {
        const url = new URL(u);
        return url.protocol === 'https:' && /(^|\.)((youtube\.com)|(youtu\.be)|(vimeo\.com))$/i.test(url.hostname);
    } catch {
        return false;
    }
};

/** The picture investors see first in the marketplace (required), and an optional short video. */
function RaiseMedia({ form }: { form: any }) {
    const t = useT();
    const image = useWatch({ control: form.control, name: 'imageUrl' }) as string;
    const video = useWatch({ control: form.control, name: 'videoUrl' }) as string;
    const [busy, setBusy] = useState<'image' | 'video' | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [link, setLink] = useState(video && !video.startsWith('/api/') ? video : '');

    async function pick(file: File | undefined, kind: 'image' | 'video') {
        if (!file) return;
        setBusy(kind);
        setError(null);
        try {
            const f = await uploadRaiseFile(file, kind === 'image' ? 'project_image' : 'project_video');
            form.setValue(kind === 'image' ? 'imageUrl' : 'videoUrl', f.url, { shouldDirty: true });
            if (kind === 'video') setLink('');
        } catch (e: any) {
            setError(t(e?.message || 'Upload failed.'));
        } finally {
            setBusy(null);
        }
    }

    return (
        <div className={cn('space-y-4 rounded-2xl border-2 p-6', image ? 'border-border' : 'border-[#f2b84b]/60')}>
            <div>
                <p className="text-sm font-bold">{t('Picture and video')}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t('Your picture is what investors see first in the marketplace. A short video helps them trust you.')}</p>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                    {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={image} alt={t('Your raise picture')} className="aspect-video w-full rounded-xl object-cover" />
                    ) : (
                        <div className="flex aspect-video w-full items-center justify-center rounded-xl border-2 border-dashed text-xs text-muted-foreground">{t('No picture yet (required)')}</div>
                    )}
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold hover:bg-white/5">
                        {busy === 'image' ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} {image ? t('Change picture') : t('Upload picture')}
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0], 'image'); e.target.value = ''; }} />
                    </label>
                </div>
                <div className="space-y-2">
                    {video ? (
                        <ProjectVideo url={video} title={t('Your raise video')} />
                    ) : (
                        <div className="flex aspect-video w-full items-center justify-center rounded-xl border-2 border-dashed text-xs text-muted-foreground">{t('No video (optional)')}</div>
                    )}
                    <div className="flex flex-wrap gap-2">
                        <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold hover:bg-white/5">
                            {busy === 'video' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Video className="h-4 w-4" />} {t('Upload a video')}
                            <input type="file" accept="video/mp4,video/webm,video/quicktime" className="sr-only" onChange={(e) => { void pick(e.target.files?.[0], 'video'); e.target.value = ''; }} />
                        </label>
                        {video && <button type="button" className="text-xs underline" onClick={() => { form.setValue('videoUrl', '', { shouldDirty: true }); setLink(''); }}>{t('Remove video')}</button>}
                    </div>
                    <div className="flex gap-2">
                        <Input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t('or paste a YouTube or Vimeo link')} className="h-10 border-2 text-xs" />
                        <Button type="button" variant="outline" className="h-10 text-xs" disabled={!link.trim()} onClick={() => {
                            if (!isVideoLink(link.trim())) { setError(t('Use a YouTube or Vimeo link, or upload the video.')); return; }
                            setError(null);
                            form.setValue('videoUrl', link.trim(), { shouldDirty: true });
                        }}>{t('Use link')}</Button>
                    </div>
                </div>
            </div>
            {error && <p role="alert" className="text-xs font-bold text-destructive">{error}</p>}
        </div>
    );
}

function StepPitch({ form }: { form: any }) {
    const { nextStep } = useStepper();
    const t = useT();
    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2">
            <RaiseMedia form={form} />
            <FormField control={form.control} name="campaignHeadline" render={({ field }) => (
                <FormItem><FormLabel className="text-xs font-bold">{t('Campaign headline')}</FormLabel><FormControl><Input placeholder={t('Compelling discovery hook...')} {...field} className="h-14 border-2 font-bold text-lg" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="campaignShortPitch" render={({ field }) => (
                <FormItem><FormLabel className="text-xs font-bold">{t('Short discovery pitch (120)')}</FormLabel><FormControl><Textarea rows={3} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <FormField control={form.control} name="campaignFullPitch" render={({ field }) => (
                <FormItem><FormLabel className="text-xs font-bold">{t('Full pitch')}</FormLabel><FormControl><Textarea rows={10} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
            )} />
            <div className="grid md:grid-cols-2 gap-8">
                 <FormField control={form.control} name="investorFaq" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Investor FAQ')}</FormLabel><FormControl><Textarea rows={5} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
                 <FormField control={form.control} name="campaignRiskNote" render={({ field }) => (
                    <FormItem><FormLabel className="text-xs font-bold">{t('Campaign Risk')}</FormLabel><FormControl><Textarea rows={5} {...field} className="border-2" /></FormControl><FormMessage /></FormItem>
                )} />
            </div>
            <div className="flex justify-between pt-4 border-t"><StepperPrevious className="">{t('Back')}</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 font-bold text-xs">{t('Continue')} <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

function StepCompliance({ form }: { form: any }) {
    const { nextStep } = useStepper();
    const t = useT();
    return (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-2">
            <header className="p-8 bg-[#020617] text-white space-y-4">
                <div className="flex items-center gap-3 text-primary"><ShieldCheck size={24}/> <span className="text-xs font-bold">{t('Before you submit')}</span></div>
                <p className="text-sm font-bold leading-relaxed opacity-60">{t('Authorize declarations to finalize asset deployment.')}</p>
            </header>

            <div className="space-y-6">
                <FormField control={form.control} name="founderDeclaration" render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-4 space-y-0 p-6 border-2 border-primary/5 bg-secondary">
                        <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-1" /></FormControl>
                        <div className="space-y-1"><FormLabel className="text-xs font-bold">{t('Declaration')}</FormLabel><FormDescription className="text-xs font-bold">{t('I confirm the information and figures I have provided are accurate and can be verified.')}</FormDescription></div>
                    </FormItem>
                )} />
                <FormField control={form.control} name="riskDisclosureAccepted" render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-4 space-y-0 p-6 border-2 border-primary/5 bg-secondary">
                        <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-1" /></FormControl>
                        <div className="space-y-1"><FormLabel className="text-xs font-bold">{t('Risk Acknowledgement')}</FormLabel><FormDescription className="text-xs font-bold">{t('I have reviewed the risk statement in the Pitch step.')}</FormDescription></div>
                    </FormItem>
                )} />
                <FormField control={form.control} name="termsAccepted" render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-4 space-y-0 p-6 border-2 border-primary/5 bg-secondary">
                        <FormControl><Checkbox checked={field.value} onCheckedChange={field.onChange} className="mt-1" /></FormControl>
                        <div className="space-y-1"><FormLabel className="text-xs font-bold">{t('I accept the terms')}</FormLabel><FormDescription className="text-xs font-bold">{t('I agree to the 3JN Fund Terms of Service and the 5% success fee, charged only if the raise succeeds.')}</FormDescription></div>
                    </FormItem>
                )} />
            </div>

            <div className="flex justify-between pt-8 border-t"><StepperPrevious className="">{t('Back')}</StepperPrevious><Button onClick={nextStep} className="h-12 px-8 font-bold text-xs">{t('Submit for review')} <ArrowRight className="ml-2 h-4 w-4"/></Button></div>
        </div>
    );
}

/** Remembers, in this browser, the draft the risk check saved, so checking again updates it instead of making another. */
const RISK_DRAFT_KEY = '3jn.raise.riskDraft';
/** The last risk check in this tab: reused while the raise is unchanged (the Submit step is rebuilt each time it opens). */
let lastRiskCheck: { key: string; projectId: string; risk: any } | null = null;

/** What the server stores for the raise, from the form (the form keeps the success threshold as a %). */
function raisePayload(all: ProjectFormValues, ownerId: string) {
    // The founder's notes for the AI stay private to the draft.
    const { founderNotes: _notes, ...values } = all;
    const { publicTarget } = calculateProjectFundingNode(values.fundingRequestAmount);
    return {
        ...values,
        ownerId,
        ownerName: values.founderName,
        currency: 'USD',
        type: values.fundingType,
        endDate: new Date(Date.now() + values.campaignDurationDays * 24 * 60 * 60 * 1000).toISOString(),
        fundingTarget: publicTarget,
        minimumFundingThreshold: Math.ceil((publicTarget * values.minimumFundingThreshold) / 100),
    };
}

/**
 * Submit: the AI risk analyst first assesses the raise exactly as investors will see it (automatically, free),
 * then the founder submits. Changing anything afterwards means a new assessment.
 */
function StepFinal({ form }: { form: any }) {
    const { user } = useAuth();
    const router = useRouter();
    const { toast } = useToast();
    const t = useT();
    const values = form.getValues() as ProjectFormValues;
    const { publicTarget } = calculateProjectFundingNode(values.fundingRequestAmount);
    const payload = raisePayload(values, user?.id ?? '');
    // Texts where the AI left something only the founder can answer.
    const placeholders = Object.entries(values).filter(([, v]) => typeof v === 'string' && v.includes('[Founder to confirm')).map(([k]) => k);
    const { endDate: _end, ownerId: _owner, imageUrl: _img, videoUrl: _vid, ...content } = payload;
    const key = JSON.stringify(content);
    const cached = lastRiskCheck?.key === key ? lastRiskCheck : null;

    const [check, setCheck] = useState<{ state: 'idle' | 'checking' | 'done' | 'error' | 'invalid'; projectId?: string; risk?: any; error?: string }>(
        cached ? { state: 'done', projectId: cached.projectId, risk: cached.risk } : { state: 'idle' }
    );
    const [submitting, setSubmitting] = useState(false);
    const started = useRef(false);

    const alive = useRef(true);
    useEffect(() => () => { alive.current = false; }, []);

    type Status = { status: 'RUNNING' | 'DONE' | 'STOPPED' | 'NONE'; projectId: string; risk?: any; error?: string };
    const start = async (): Promise<Status> => {
        let saved: string | undefined;
        try { saved = localStorage.getItem(RISK_DRAFT_KEY) ?? undefined; } catch { /* storage unavailable */ }
        const r = await apiRequest<Status>('/projects/risk-check', { method: 'POST', body: { ...payload, status: 'DRAFT', projectId: saved } });
        try { localStorage.setItem(RISK_DRAFT_KEY, r.projectId); } catch { /* storage unavailable */ }
        return r;
    };

    /**
     * Starts the assessment (it runs on the server in the background) and checks every 5 seconds until it is
     * ready. If the server's time limit cuts it off, it is started once more: its research was kept, so the
     * second try only has to write the assessment.
     */
    const runCheck = async () => {
        if (!(await form.trigger())) {
            setCheck({ state: 'invalid' });
            return;
        }
        setCheck({ state: 'checking' });
        try {
            let r = await start();
            let retried = false;
            while (alive.current) {
                if (r.status === 'DONE') {
                    lastRiskCheck = { key, projectId: r.projectId, risk: r.risk };
                    setCheck({ state: 'done', projectId: r.projectId, risk: r.risk });
                    return;
                }
                if (r.status === 'STOPPED' || r.status === 'NONE') {
                    if (retried) {
                        setCheck({ state: 'error', error: r.error });
                        return;
                    }
                    retried = true;
                    r = await start();
                    continue;
                }
                await new Promise((res) => setTimeout(res, 5_000));
                r = await apiRequest<Status>(`/projects/risk-check?projectId=${r.projectId}`);
            }
        } catch (e: any) {
            if (alive.current) setCheck({ state: 'error', error: e?.message });
        }
    };

    // Always sync with the server when this step opens: it reuses an assessment of the same raise at once
    // (no AI cost) and saves a new picture or video for the preview; it assesses again only when the raise changed.
    useEffect(() => {
        if (started.current) return;
        started.current = true;
        void runCheck();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleSubmit = async () => {
        if (check.state !== 'done' || !check.projectId) return;
        setSubmitting(true);
        try {
            await apiRequest(`/projects/drafts/${check.projectId}/submit`, { method: 'POST', body: { ...payload, status: 'PENDING_REVIEW' } });
            try { localStorage.removeItem(RISK_DRAFT_KEY); } catch { /* storage unavailable */ }
            lastRiskCheck = null;
            toast({ title: t('Submitted for review'), description: t('Our AI reviewers and team are checking your raise. We will notify you.') });
            router.push('/dashboard/portfolio');
        } catch (e: any) {
            toast({ variant: 'destructive', title: t('Could not submit'), description: t(e.message) });
            setSubmitting(false);
        }
    };

    return (
        <div className="space-y-10 py-10 animate-in fade-in zoom-in-95">
            <div className="text-center space-y-6 max-w-xl mx-auto">
                <ShieldCheck className="h-20 w-20 text-primary mx-auto" />
                <h3 className="text-3xl font-bold leading-none">{check.state === 'done' ? t('Ready to submit') : t('Risk assessment')}</h3>
                <p className="text-xs font-bold text-muted-foreground leading-loose">
                    {t('Before you submit, our AI risk analyst assesses your raise exactly as investors will see it. It is free. Investors see this assessment on your raise page.')}
                </p>
            </div>

            <Card className="border-2 border-primary/20 shadow-2xl bg-card overflow-hidden">
                <CardHeader className="bg-secondary/10 border-b py-6 px-10">
                    <CardTitle className="text-xs font-bold">{t('Summary')}</CardTitle>
                </CardHeader>
                <CardContent className="p-10">
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-8">
                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Target')}</p><p className="text-xl font-bold">{formatCurrency(publicTarget)}</p></div>
                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Offer')}</p><p className="text-xl font-bold">{offerSummary({ ...values, type: values.fundingType, fundingTarget: publicTarget })}</p></div>
                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Duration')}</p><p className="text-xl font-bold">{t('{n} DAYS', { n: values.campaignDurationDays })}</p></div>
                        <div><p className="text-xs font-bold opacity-40 mb-1">{t('Risk')}</p><RiskBadge risk={check.risk} /></div>
                        <div className="col-span-2 md:col-span-4"><p className="text-xs font-bold opacity-40 mb-1">{t('Readiness')}</p><span className="inline-flex flex-wrap items-center gap-2"><ReadinessBadge /> <span className="text-xs text-muted-foreground">{t('The AI listing reviewer scores readiness when you submit.')}</span></span></div>
                    </div>
                </CardContent>
            </Card>

            {check.state === 'checking' && (
                <div role="status" className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-primary/20 p-10 text-center">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                    <p className="text-sm font-bold">{t('The AI risk analyst is researching and assessing your raise…')}</p>
                    <p className="text-xs text-muted-foreground">{t('This takes 1 to 4 minutes. Please keep this page open.')}</p>
                </div>
            )}
            {check.state === 'invalid' && (
                <Alert variant="destructive"><AlertDescription className="text-xs font-bold">{t('Some fields need attention before the risk assessment. Go back through the steps and fix the fields marked in red.')}</AlertDescription></Alert>
            )}
            {check.state === 'error' && (
                <div className="space-y-3">
                    <Alert variant="destructive"><AlertDescription className="text-xs font-bold">{t(check.error || 'The risk assessment did not finish. Please try again; it is free.')}</AlertDescription></Alert>
                    <Button type="button" variant="outline" onClick={runCheck}>{t('Try the risk assessment again')}</Button>
                </div>
            )}
            {placeholders.length > 0 && (
                <Alert variant="destructive"><AlertDescription className="text-xs font-bold">{t('Replace every [Founder to confirm: …] with your own answer before you submit. Still open in: {fields}', { fields: placeholders.join(', ') })}</AlertDescription></Alert>
            )}
            {!values.imageUrl && (
                <Alert variant="destructive"><AlertDescription className="text-xs font-bold">{t('Add a picture of your business in the Pitch step before you submit. It is what investors see first.')}</AlertDescription></Alert>
            )}
            {check.state === 'done' && check.projectId && (
                <div className="flex flex-col items-start gap-2 rounded-2xl border-2 border-primary/20 p-6">
                    <p className="text-sm font-bold">{t('See your raise exactly as investors will')}</p>
                    <p className="text-xs text-muted-foreground">{t('Your raise page opens in a new tab. Only you can see it until it is approved. Go back to any step to change something; the preview updates when you return here.')}</p>
                    <a href={`/projects/${check.projectId}?preview=1`} target="_blank" rel="noopener" className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-6 text-xs font-bold text-primary-foreground"><Eye className="h-4 w-4" /> {t('Preview your raise page')}</a>
                </div>
            )}
            {check.state === 'done' && check.risk && (
                <div className="space-y-3">
                    <RiskPanel risk={check.risk} />
                    <p className="text-xs text-muted-foreground">{t('To lower the risk, go back and answer the key risks in your pitch, financials and risk note; the assessment runs again when you return here.')}</p>
                </div>
            )}

            <div className="flex justify-between pt-10 border-t">
                <StepperPrevious className="">{t('Back')}</StepperPrevious>
                <Button onClick={handleSubmit} disabled={submitting || check.state !== 'done' || !values.imageUrl || placeholders.length > 0} className="h-16 px-16 bg-primary text-primary-foreground font-bold text-sm shadow-2xl shadow-primary/30">
                    {submitting ? <Loader2 className="mr-2 animate-spin h-5 w-5" /> : t('Submit for review')}
                </Button>
            </div>
        </div>
    );
}


export default function CreateProjectPage() {
  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: FORM_DEFAULTS,
  });

  const t = useT();
  const formData = useWatch({ control: form.control });
  const { debouncedSave, status: autosaveStatus } = useAutosave({
      collection: 'projectDrafts',
      docId: 'latest_deployment_node',
      debounceMs: 5000 
  });

  useEffect(() => { debouncedSave(formData); }, [formData, debouncedSave]);

  // The saved draft and the founder's plan (from the AI tools) fill the form once both have loaded.
  // The draft always wins: the plan only fills what the draft leaves empty.
  const { journey, loaded: journeyLoaded } = useFounderJourney();
  const { user: account } = useAuth();
  const [draft, setDraft] = useState<Partial<ProjectFormValues> | null | undefined>(undefined);
  const [filledFromPlan, setFilledFromPlan] = useState(false);
  const [showChooser, setShowChooser] = useState(false);
  const [autopiloted, setAutopiloted] = useState<AutopilotResult | null>(null);
  const [revision, setRevision] = useState<{ note: string; changes: string[]; founderToDo: string[]; copy: boolean } | null>(null);
  const [loadedExisting, setLoadedExisting] = useState(false);
  const { toast } = useToast();
  const prefilled = useRef(false);

  useEffect(() => {
    let alive = true;
    PersistenceEngine.retrieve<Partial<ProjectFormValues>>(DRAFT_COLLECTION, DRAFT_DOC)
      .then((d) => { if (alive) setDraft(d && typeof d === 'object' ? d : null); })
      .catch(() => { if (alive) setDraft(null); });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (draft === undefined || !journeyLoaded || !account || prefilled.current) return;
    const q = new URLSearchParams(window.location.search);
    const existing = q.get('project');
    if (existing && /^[0-9a-f-]{36}$/i.test(existing)) {
      prefilled.current = true;
      void loadExisting(existing, q.get('copy') === '1');
      return;
    }
    prefilled.current = true;
    const current = form.getValues();
    const hasDraft = hasDraftContent(draft);
    let next: ProjectFormValues = current;
    if (hasDraft && draft) {
      // Restore the saved draft (the declarations are ticked again before each submission).
      const saved = Object.fromEntries(
        Object.entries(draft).filter(([k, v]) => k in current && v !== undefined && v !== null && !['founderDeclaration', 'riskDisclosureAccepted', 'termsAccepted'].includes(k))
      );
      next = { ...current, ...saved } as ProjectFormValues;
    }
    const fromPlan: Partial<ProjectFormValues> = {
      ...raiseFromPlan(journey),
      // The founder profile saved on the account (written once, reused for every raise).
      ...(account?.name ? { founderName: account.name } : {}),
      ...((account as { country?: string } | null)?.country ? { founderCountry: (account as { country?: string }).country } : {}),
      ...((account?.bio ?? '').trim().length >= 50 ? { founderProfile: (account?.bio ?? '').trim() } : {}),
    };
    const filled = hasDraft ? fillEmpty(next, fromPlan) : ({ ...next, ...fromPlan } as ProjectFormValues);
    const usedPlan = Object.keys(fromPlan).some((k) => !['founderName', 'founderProfile', 'founderCountry'].includes(k) && filled[k as keyof ProjectFormValues] !== next[k as keyof ProjectFormValues]);
    const usedAccount = (['founderName', 'founderProfile', 'founderCountry'] as const).some((k) => k in fromPlan && filled[k] !== next[k]);
    if (hasDraft || usedPlan || usedAccount) form.reset(filled);
    setFilledFromPlan(usedPlan);
    let choseManual = false;
    try { choseManual = sessionStorage.getItem(START_CHOICE_KEY) === 'manual'; } catch { /* storage unavailable */ }
    setShowChooser(!hasDraft && isJourneyEmpty(journey) && !choseManual);
  }, [draft, journeyLoaded, journey, form, account]);

  /** Opens a raise the founder already has (sent back for changes, or rejected and copied into a new one). */
  async function loadExisting(id: string, copy: boolean) {
    try {
      const p = await apiRequest<any>(`/projects/${id}`);
      const pct = p.fundingTarget ? Math.round((Number(p.minimumFundingThreshold) / Number(p.fundingTarget)) * 100) : 80;
      const current = form.getValues();
      const values = Object.fromEntries(Object.keys(current).map((k) => [k, p[k] ?? (current as any)[k]])) as ProjectFormValues;
      form.reset({
        ...values,
        fundingType: p.type === 'Royalty' ? 'Royalty' : 'Equity',
        minimumFundingThreshold: Math.min(100, Math.max(1, pct || 80)),
        campaignDurationDays: clampCampaignDays(Number(p.campaignDurationDays) || CAMPAIGN_RULES.defaultDays),
        imageUrl: p.imageUrl ?? '',
        videoUrl: p.videoUrl ?? '',
        founderDeclaration: false,
        riskDisclosureAccepted: false,
        termsAccepted: false,
      });
      lastRiskCheck = null;
      // Continue the same raise (the risk check and submission update it), or start a new one from the copy.
      try {
        if (copy) localStorage.removeItem(RISK_DRAFT_KEY);
        else localStorage.setItem(RISK_DRAFT_KEY, id);
      } catch { /* storage unavailable */ }
      let ai: { changes?: string[]; founderToDo?: string[] } = {};
      try { ai = JSON.parse(sessionStorage.getItem(`3jn.raise.revision.${id}`) ?? '{}'); } catch { /* none */ }
      setRevision({ note: p.reviewNotes ?? '', changes: ai.changes ?? [], founderToDo: ai.founderToDo ?? [], copy });
      setShowChooser(false);
      setFilledFromPlan(false);
    } catch {
      toast({ variant: 'destructive', title: t('Could not open this raise'), description: t('Please try again from your dashboard.') });
    } finally {
      setLoadedExisting(true);
    }
  }

  const ready = (draft !== undefined && journeyLoaded) && (!new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search).get('project') || loadedExisting);
  const chooseManual = () => {
    try { sessionStorage.setItem(START_CHOICE_KEY, 'manual'); } catch { /* storage unavailable */ }
    setShowChooser(false);
  };

  return (
    <div className="max-w-6xl mx-auto space-y-12 pb-20">
      <header className="flex items-center justify-between border-b pb-8">
        <div className="space-y-2">
            <div className="flex items-center gap-3 text-primary"><Zap size={20}/><span className="text-xs font-bold">{t('Start a raise')}</span></div>
            <h1 className="text-4xl font-bold sm:text-5xl">{t('Tell investors about your business')}</h1>
        </div>
        <Badge variant="outline" className="h-8 px-4 flex items-center gap-2 border-primary/20 bg-card">
            <Save className={cn("h-3 w-3 text-primary", autosaveStatus === 'saving' && "animate-pulse")} />
            <span className="text-xs font-bold">
                {autosaveStatus === 'saving' ? t('Ingesting...') : 
                 autosaveStatus === 'error' ? t('Sync Fault') : t('Draft saved')}
            </span>
        </Badge>
      </header>

      <JourneySteps current="raise" journey={journey} />

      {!ready ? (
        <div className="flex h-64 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary opacity-50" /></div>
      ) : showChooser ? (
        <StartChooser onManual={chooseManual} />
      ) : (
      <>
      {revision && (
        <Alert className="border-[#f2b84b]/50">
          <Info className="h-4 w-4 text-[#f2b84b]" />
          <AlertDescription className="space-y-3 text-xs">
            <p className="font-bold">{revision.copy ? t('You are starting a new raise from one that was not approved. Change what the reviewer raised, then submit it.') : t('Your raise was sent back for changes. Fix what the reviewer asked, check every step, preview it, then resubmit.')}</p>
            {revision.note && <p className="whitespace-pre-line rounded-lg bg-white/5 p-3">{revision.note}</p>}
            {revision.changes.length > 0 && (
              <div>
                <p className="font-bold">{t('What the AI changed:')}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">{revision.changes.map((c, i) => <li key={i}>{c}</li>)}</ul>
              </div>
            )}
            {revision.founderToDo.length > 0 && (
              <div>
                <p className="font-bold">{t('Only you can answer these (replace each [Founder to confirm: …] in the texts):')}</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-5">{revision.founderToDo.map((c, i) => <li key={i}>{c}</li>)}</ul>
              </div>
            )}
          </AlertDescription>
        </Alert>
      )}
      {filledFromPlan && (
        <Alert className="border-primary/20">
          <Info className="h-4 w-4 text-primary" />
          <AlertDescription className="text-xs font-bold">{t('Filled in from your plan — check everything before you submit.')}</AlertDescription>
        </Alert>
      )}
      {autopiloted !== null && (
        <Alert className="border-primary/20" role="status">
          <Bot className="h-4 w-4 text-primary" />
          <AlertDescription className="text-xs font-bold">
            {autopiloted.filled > 0
              ? t('The AI drafted {n} fields of your raise. Check each step, change anything you want, then sign the declarations and submit.', { n: autopiloted.filled })
              : t('Everything was already filled in, so the AI changed nothing.')}
            {autopiloted.kept > 0 && <> {t('{n} fields you had already filled in were kept.', { n: autopiloted.kept })}</>}
            {autopiloted.scopeGap && (
              <div className="mt-3 space-y-1 rounded-lg border border-[#f2b84b]/50 bg-[#f2b84b]/5 p-3 font-normal">
                <p className="font-bold">{t('The business you describe needs about {needed} in total, but this raise asks for {raising}.', { needed: formatCurrency(autopiloted.scopeGap.neededUsd), raising: formatCurrency(autopiloted.scopeGap.raisingUsd) })}</p>
                <ul className="list-disc space-y-0.5 pl-4">
                  {autopiloted.scopeGap.items.map((i) => <li key={i.item}>{i.item}: {formatCurrency(i.costUsd)} <span className="text-muted-foreground">({i.basis})</span></li>)}
                </ul>
                <p>{t('Your use of funds says what this raise pays for and what it does not. Raise the amount on step 2, or show investors how the rest will be paid for.')}</p>
              </div>
            )}
            {autopiloted.notices.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-4 font-normal">
                {autopiloted.notices.map((n) => (
                  <li key={n.field}>
                    {t('{field}: you wrote {stated}, but the platform allows {min} to {max}, so {used} is used. Change it if you want.', {
                      field: t(NOTICE_LABELS[n.field] ?? n.field),
                      stated: n.stated.toLocaleString(),
                      used: n.used.toLocaleString(),
                      min: n.min.toLocaleString(),
                      max: n.max.toLocaleString(),
                    })}
                  </li>
                ))}
              </ul>
            )}
          </AlertDescription>
        </Alert>
      )}
      <Card className="border-primary/5 shadow-2xl bg-card overflow-hidden">
        <CardContent className="p-12">
          <Form {...form}>
            <Stepper initialStep={0} clickable={false}>
                <StepperItem label={t('About')}><StepBasic form={form} onAutopilot={setAutopiloted} /></StepperItem>
                <StepperItem label={t('Funding')}><StepFunding form={form} /></StepperItem>
                <StepperItem label={t('Offer terms')}><StepTerms form={form} /></StepperItem>
                <StepperItem label={t('Financials')}><StepFinancials form={form} /></StepperItem>
                <StepperItem label={t('Pitch')}><StepPitch form={form} /></StepperItem>
                <StepperItem label={t('Declarations')}><StepCompliance form={form} /></StepperItem>
                <StepperItem label={t('Submit')}><StepFinal form={form} /></StepperItem>
            </Stepper>
          </Form>
        </CardContent>
      </Card>
      </>
      )}
      
      <div className="flex items-center gap-6 p-8 border-2 border-dashed border-primary/10 opacity-30">
          <Lock className="text-primary h-8 w-8" />
          <p className="text-xs font-bold leading-relaxed max-w-2xl">
              {t('Founder protection: The 3JN Smart Founder Protection Model™ is enforced throughout this wizard. Persistence engine is monitoring every data in real-time.')}
          </p>
      </div>
    </div>
  );
}
