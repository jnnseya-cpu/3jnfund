'use client';

import { InstallApp } from '@/components/install-app';
import { ProviderReturn } from '@/components/provider-return';
import { CurrencyPicker } from '@/lib/currency';
import { LanguagePicker, useI18n, useT } from '@/lib/i18n';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Suspense, useEffect, useRef, useState } from 'react';
import {
  Bell, Bot, Bug, Briefcase, FileText, Calculator, ClipboardCheck, Coins, Compass, FileClock, FilePen, Gauge, LayoutDashboard, Lightbulb, LogOut,
  Menu, Newspaper, PlusCircle, Receipt, ScrollText, Settings, ShieldCheck, Target, TrendingUp, UserCheck, Users, Wallet, X, Landmark, HandCoins, Rocket, Megaphone, BellRing } from 'lucide-react';
import { AuthWrapper, useAuth } from '@/lib/auth';
import { apiRequest } from '@/lib/api-client';
import { Concierge } from '@/components/concierge';
import { Wordmark } from '@/components/landing/nav';
import type { UserRole } from '@3jn/shared/types';
import { cn } from '@/lib/utils';
import { localeOf } from '@3jn/shared/i18n';

type NavItem = { href: string; icon: typeof LayoutDashboard; label: string; roles: UserRole[] | 'all'; group?: string };

const STAFF: UserRole[] = ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'SUPPORT', 'ACCOUNTING_OPERATOR'];
const ADMINS: UserRole[] = ['ADMIN', 'SUPER_ADMIN'];

const NAV: NavItem[] = [
  { href: '/dashboard', icon: LayoutDashboard, label: 'Overview', roles: 'all' },
  // Investors
  { href: '/projects', icon: Compass, label: 'Opportunities', roles: ['INVESTOR'] },
  { href: '/dashboard/transactions', icon: Receipt, label: 'Transactions', roles: ['INVESTOR'] },
  { href: '/dashboard/income', icon: HandCoins, label: 'Royalty income', roles: ['INVESTOR'] },
  // Founders
  { href: '/dashboard/portfolio', icon: Briefcase, label: 'My raises', roles: ['PROJECT_OWNER'] },
  { href: '/dashboard/royalties', icon: HandCoins, label: 'Revenue reporting', roles: ['PROJECT_OWNER'] },
  { href: '/dashboard/copilot', icon: Rocket, label: 'Launch Copilot', roles: ['PROJECT_OWNER'], group: 'Build your raise' },
  { href: '/dashboard/niche-finder', icon: Lightbulb, label: 'Niche finder', roles: ['PROJECT_OWNER'], group: 'Build your raise' },
  { href: '/dashboard/readiness', icon: Gauge, label: 'Readiness check', roles: ['PROJECT_OWNER'], group: 'Build your raise' },
  { href: '/dashboard/suggest-terms', icon: Target, label: 'Suggest terms', roles: ['PROJECT_OWNER'], group: 'Build your raise' },
  { href: '/dashboard/financial-projections', icon: Calculator, label: 'Financial projections', roles: ['PROJECT_OWNER'], group: 'Build your raise' },
  { href: '/dashboard/create-campaign', icon: FilePen, label: 'Pitch writer', roles: ['PROJECT_OWNER'], group: 'Build your raise' },
  // Last step: those who already have their business can start here directly; the others arrive here from the AI tools.
  { href: '/dashboard/create-project', icon: PlusCircle, label: 'Start a raise', roles: ['PROJECT_OWNER'], group: 'Build your raise' },
  // Staff
  { href: '/dashboard/admin/ai', icon: Bot, label: 'AI Control Centre', roles: ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR'], group: 'Operations' },
  { href: '/dashboard/admin/approvals', icon: ClipboardCheck, label: 'Reviews', roles: ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER'], group: 'Operations' },
  { href: '/dashboard/admin/documents', icon: FileText, label: 'Documents', roles: ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER'], group: 'Operations' },
  { href: '/dashboard/admin/investments', icon: TrendingUp, label: 'Investments', roles: ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR', 'COMPLIANCE_OFFICER'], group: 'Operations' },
  { href: '/dashboard/admin/royalties', icon: HandCoins, label: 'Royalties', roles: ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER', 'ACCOUNTING_OPERATOR'], group: 'Operations' },
  { href: '/dashboard/admin/payouts', icon: Landmark, label: 'Payouts', roles: ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR'], group: 'Operations' },
  { href: '/dashboard/admin/users', icon: Users, label: 'Users', roles: ADMINS, group: 'Operations' },
  { href: '/dashboard/admin/acu', icon: Coins, label: 'AI credits', roles: ADMINS, group: 'Operations' },
  { href: '/dashboard/admin/errors', icon: Bug, label: 'Errors', roles: ADMINS, group: 'Operations' },
  { href: '/dashboard/admin/audit', icon: ScrollText, label: 'Audit log', roles: ['ADMIN', 'SUPER_ADMIN', 'COMPLIANCE_OFFICER'], group: 'Operations' },
  { href: '/dashboard/admin/ai-costs', icon: FileClock, label: 'AI usage', roles: ['ADMIN', 'SUPER_ADMIN', 'ACCOUNTING_OPERATOR'], group: 'Operations' },
  { href: '/dashboard/admin/communications', icon: Megaphone, label: 'Communications', roles: ADMINS, group: 'Operations' },
  { href: '/dashboard/admin/newsletter', icon: Newspaper, label: 'Newsletter', roles: ADMINS, group: 'Operations' },
  { href: '/dashboard/admin/settings', icon: Settings, label: 'Platform settings', roles: ['SUPER_ADMIN'], group: 'Operations' },
  // Everyone
  { href: '/dashboard/wallet', icon: Wallet, label: 'AI credits wallet', roles: ['INVESTOR', 'PROJECT_OWNER'], group: 'Account' },
  { href: '/dashboard/documents', icon: FileText, label: 'Documents', roles: ['INVESTOR', 'PROJECT_OWNER'], group: 'Account' },
  { href: '/kyc', icon: UserCheck, label: 'Verification', roles: ['INVESTOR', 'PROJECT_OWNER'], group: 'Account' },
  { href: '/dashboard/account', icon: ShieldCheck, label: 'Account', roles: 'all', group: 'Account' },
];

const ROLE_LABEL: Record<string, string> = {
  INVESTOR: 'Investor', PROJECT_OWNER: 'Founder', ADMIN: 'Admin', SUPER_ADMIN: 'Super admin', COMPLIANCE_OFFICER: 'Compliance', SUPPORT: 'Support', ACCOUNTING_OPERATOR: 'Accounting',
};

type Note = { id: string; title: string; description: string; link?: string | null; read: boolean; date: string };

function NotificationsBell() {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const unread = notes.filter((n) => !n.read).length;

  useEffect(() => {
    const load = () => apiRequest<Note[]>('/notifications').then(setNotes).catch(() => {});
    load();
    const timer = setInterval(load, 60_000);
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => {
      clearInterval(timer);
      document.removeEventListener('mousedown', close);
    };
  }, []);

  async function toggle() {
    setOpen((v) => !v);
    if (!open && unread) {
      await apiRequest('/notifications/read', { method: 'POST', body: {} }).catch(() => {});
      setNotes((ns) => ns.map((n) => ({ ...n, read: true })));
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} className="relative rounded-full p-2.5 text-[hsl(var(--lux-muted))] hover:bg-white/10 hover:text-white" aria-label={unread ? t('Notifications, {n} unread', { n: unread }) : t('Notifications')}>
        <Bell size={19} />
        {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#e24d8b] px-1 text-[0.6rem] font-bold text-white">{unread}</span>}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 max-h-[70vh] w-[min(380px,calc(100vw-32px))] overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1122] p-2 shadow-2xl">
          {notes.length === 0 ? (
            <p className="p-6 text-center text-sm text-[hsl(var(--lux-muted))]">{t("You're all caught up.")}</p>
          ) : (
            notes.map((n) => {
              const body = (
                <>
                  <p className="text-sm font-semibold">{n.title}</p>
                  {n.description && <p className="mt-0.5 line-clamp-2 text-xs text-[hsl(var(--lux-muted))]">{n.description}</p>}
                  <p className="mt-1 text-[0.68rem] text-[hsl(var(--lux-faint))]">{new Date(n.date).toLocaleString(localeOf(lang), { dateStyle: 'medium', timeStyle: 'short' })}</p>
                </>
              );
              return n.link ? (
                <Link key={n.id} href={n.link} onClick={() => setOpen(false)} className="block rounded-xl p-3 hover:bg-white/[0.06]">{body}</Link>
              ) : (
                <div key={n.id} className="rounded-xl p-3">{body}</div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  const t = useT();
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const role = (user?.role ?? 'INVESTOR') as UserRole;
  // Older links (emails, notifications, checkout returns) sent investors to /dashboard/portfolio, which is the
  // founders' "My raises" page: take them to their own portfolio, keeping ?investment=, ?cs= and ?pp=.
  const toOverview = user?.role === 'INVESTOR' && pathname === '/dashboard/portfolio';
  useEffect(() => {
    if (toOverview) router.replace(`/dashboard${window.location.search}`);
  }, [toOverview, router]);
  const items = NAV.filter((i) => i.roles === 'all' || i.roles.includes(role) || (role === 'SUPER_ADMIN' && i.roles.includes('ADMIN')));
  const groups = items.reduce<Record<string, NavItem[]>>((acc, i) => ((acc[i.group ?? ''] ??= []).push(i), acc), {});
  const current = [...items].sort((a, b) => b.href.length - a.href.length).find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
  // Pages are shown only to the roles that may use them (the API enforces the same rules).
  const allows = (roles: UserRole[] | 'all') => roles === 'all' || roles.includes(role) || (role === 'SUPER_ADMIN' && roles.includes('ADMIN'));
  const owner = [...NAV].sort((a, b) => b.href.length - a.href.length).find((i) => i.href !== '/dashboard' && (pathname === i.href || pathname.startsWith(`${i.href}/`)));
  const denied = user && !toOverview ? (owner ? !allows(owner.roles) : pathname.startsWith('/dashboard/admin') && !STAFF.includes(role)) : false;
  const initials = (user?.name ?? '?').split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  const nav = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-6" aria-label={t('Dashboard')}>
      {Object.entries(groups).map(([group, list]) => (
        <div key={group || 'main'}>
          {group && <p className="mb-2 px-3 text-[0.68rem] font-bold uppercase tracking-[0.14em] text-[hsl(var(--lux-faint))]">{t(group)}</p>}
          <ul className="space-y-0.5">
            {list.map((i) => {
              const active = current?.href === i.href;
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn('flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors', active ? 'bg-white text-[#0a0f1e]' : 'text-[hsl(var(--lux-text)/0.75)] hover:bg-white/[0.06] hover:text-white')}
                    aria-current={active ? 'page' : undefined}
                  >
                    <i.icon size={17} className={active ? 'text-[#0a0f1e]' : 'text-[hsl(var(--lux-muted))]'} />
                    {t(i.label)}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="lux flex min-h-screen">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e hairline bg-[hsl(226_50%_5%)] lg:flex">
        <div className="px-6 pt-7"><Wordmark /></div>
        {nav}
        <div className="border-t hairline p-3">
          <button onClick={() => logout()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[hsl(var(--lux-muted))] hover:bg-white/[0.06] hover:text-white">
            <LogOut size={17} /> {t('Sign out')}
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex w-72 flex-col bg-[hsl(226_50%_5%)]">
            <div className="flex items-center justify-between px-6 pt-6">
              <Wordmark />
              <button onClick={() => setMobileOpen(false)} aria-label={t('Close menu')}><X size={20} /></button>
            </div>
            {nav}
            <div className="border-t hairline p-3">
              <button onClick={() => logout()} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-[hsl(var(--lux-muted))]"><LogOut size={17} /> {t('Sign out')}</button>
            </div>
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b hairline bg-[hsl(var(--lux-ink)/0.85)] px-4 backdrop-blur-xl sm:px-6 lg:px-10">
          <button className="rounded-lg p-2 lg:hidden" onClick={() => setMobileOpen(true)} aria-label={t('Open menu')}><Menu size={20} /></button>
          <p className="flex-1 truncate text-sm font-semibold text-[hsl(var(--lux-muted))]">{t(current?.label ?? 'Dashboard')}</p>
          <InstallApp label={false} />
          <LanguagePicker compact className="hidden sm:inline-flex" />
          <CurrencyPicker compact className="hidden sm:inline-flex" />
          <NotificationsBell />
          <Link href="/dashboard/account" className="flex items-center gap-3 rounded-full py-1 pl-1 pr-3 hover:bg-white/[0.06]">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(120deg,#f4ecd8,#d6c69d,#3fae6c)] text-sm font-extrabold text-[#0a0f1e]">{initials}</span>
            <span className="hidden text-left sm:block">
              <span className="block text-sm font-bold leading-tight">{user?.name}</span>
              <span className="block text-xs text-[hsl(var(--lux-muted))]">{t(ROLE_LABEL[role] ?? role)}</span>
            </span>
          </Link>
        </header>
        <main className="w-full min-w-0 max-w-[1500px] flex-1 px-4 py-8 sm:px-6 lg:px-10"><Suspense><ProviderReturn /></Suspense><ConfirmEmailBanner /><StaffTwoStepBanner />{denied ? <NoAccess /> : children}</main>
      </div>
      <Concierge />
    </div>
  );
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthWrapper>
      <Shell>{children}</Shell>
    </AuthWrapper>
  );
}

/** Shown instead of a page this account cannot use. */
function NoAccess() {
  const t = useT();
  return (
    <div className="panel mx-auto max-w-lg p-8 text-center">
      <ShieldCheck size={40} className="mx-auto text-[hsl(var(--lux-muted))]" />
      <h1 className="font-display mt-4 text-2xl">{t('This page is not available to your account.')}</h1>
      <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">{t('It belongs to another type of account (for example founders or the 3JN Fund team).')}</p>
      <Link href="/dashboard" className="btn-gold mt-6">{t('Back to your dashboard')}</Link>
    </div>
  );
}

/** Until the email address is confirmed: a reminder with a button to send the link again. */
function ConfirmEmailBanner() {
  const t = useT();
  const { user } = useAuth();
  const [state, setState] = useState<'idle' | 'busy' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  if (!user || user.emailVerified !== false) return null;
  const resend = async () => {
    setState('busy');
    try {
      await apiRequest('/auth/verify-email/resend', { method: 'POST' });
      setState('sent');
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('Something went wrong. Please try again.'));
      setState('error');
    }
  };
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d28e05]/40 bg-[#d28e05]/[0.08] p-4 text-sm">
      <p>
        <strong className="text-[#f2b84b]">{t('Confirm your email address.')}</strong>{' '}
        <span className="text-[hsl(var(--lux-muted))]">{t('We sent a link to {email}. You need it to submit a raise or to invest.', { email: user.email })}</span>
        {state === 'error' && <span className="block text-[#ff8a8a]">{error}</span>}
      </p>
      {state === 'sent' ? (
        <span className="font-semibold text-[#5ee6a0]">{t('Sent. Check your inbox and spam folder.')}</span>
      ) : (
        <button type="button" onClick={resend} disabled={state === 'busy'} className="btn-ghost !h-9 !text-sm">{state === 'busy' ? t('Sending…') : t('Send the link again')}</button>
      )}
    </div>
  );
}

/** Staff accounts without two-step sign-in: staff tools stay locked until it is on. */
function StaffTwoStepBanner() {
  const t = useT();
  const { user } = useAuth();
  if (!user?.twoFactorRequired || user.twoFactorEnabled) return null;
  return (
    <div role="status" className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#d28e05]/40 bg-[#d28e05]/[0.08] p-4 text-sm">
      <p>
        <strong className="text-[#f2b84b]">{t('Turn on two-step sign-in.')}</strong>{' '}
        <span className="text-[hsl(var(--lux-muted))]">{t('Staff tools stay locked until your account asks for a code from an authenticator app when you sign in.')}</span>
      </p>
      <Link href="/dashboard/account?tab=security" className="btn-gold !h-9 !text-sm">{t('Set it up')}</Link>
    </div>
  );
}
