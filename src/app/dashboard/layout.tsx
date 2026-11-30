'use client';

import React from 'react';
import Link from 'next/link';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarProvider,
  SidebarTrigger,
  SidebarFooter,
} from '@/components/ui/sidebar';
import { UserNav } from '@/components/user-nav';
import { useAuth } from '@/firebase/auth/use-auth';
import { Logo } from '@/components/logo';
import {
  LayoutDashboard,
  Briefcase,
  History,
  Settings,
  PlusCircle,
  FileText,
  MessageSquare,
  Activity,
  Wallet,
  Lightbulb,
  TrendingUp,
  Target,
  Calculator,
  FilePen,
  ShieldCheck,
  FileSearch,
  FileKey,
  Sparkles,
  Newspaper,
  Landmark,
  DollarSign,
  Headset,
  Cog,
  Bot,
  Zap,
  ChevronRight,
  Users
} from 'lucide-react';
import { usePathname } from 'next/navigation';
import { Toaster } from '@/components/ui/toaster';
import { Badge } from '@/components/ui/badge';
import { Chatbot } from '@/components/chatbot';
import { Notifications } from '@/components/notifications';
import type { User as AppUser, UserRole } from '@/lib/types';
import { AuthWrapper } from '@/firebase/auth-wrapper';
import { cn } from '@/lib/utils';
import { IntelligencePulse } from '@/components/ui/intelligence-pulse';

/**
 * @fileOverview Institutional Command HUD Layout (Build Pack V58).
 * Finalized navigation nodes for Project Owners and strict functional partitioning.
 * 100% compliant with the 15-node mandatory structure.
 */

interface NavItem {
  href: string;
  icon: React.ElementType;
  label: string;
  category?: 'STRATEGIC_TOOLS' | 'CORE' | 'ASSET' | 'ADMIN' | 'FINANCE';
  roles?: UserRole[];
}

const navItems: NavItem[] = [
  // --- Project Owner: Main Navigation ---
  { href: '/dashboard', icon: LayoutDashboard, label: 'Overview', roles: ['PROJECT_OWNER', 'INVESTOR', 'ADMIN', 'SUPER_ADMIN'] },
  { href: '/dashboard/create-project', icon: PlusCircle, label: 'Submit Project', roles: ['PROJECT_OWNER', 'SUPER_ADMIN'] },
  { href: '/dashboard/portfolio', icon: Briefcase, label: 'My Projects', roles: ['PROJECT_OWNER', 'INVESTOR'] },
  
  // --- AI Strategic Tools (LOCKED Section) ---
  { href: '/dashboard/niche-finder', icon: Lightbulb, label: 'Niche Finder', roles: ['PROJECT_OWNER'], category: 'STRATEGIC_TOOLS' },
  { href: '/dashboard/readiness', icon: TrendingUp, label: 'Readiness Assessment', roles: ['PROJECT_OWNER'], category: 'STRATEGIC_TOOLS' },
  { href: '/dashboard/suggest-terms', icon: Target, label: 'Suggest Terms', roles: ['PROJECT_OWNER'], category: 'STRATEGIC_TOOLS' },
  { href: '/dashboard/financial-projections', icon: Calculator, label: 'Financial Projections', roles: ['PROJECT_OWNER'], category: 'STRATEGIC_TOOLS' },
  { href: '/dashboard/create-campaign', icon: FilePen, label: 'Campaign Pitch Generator', roles: ['PROJECT_OWNER'], category: 'STRATEGIC_TOOLS' },
  
  // --- Project Owner: Asset Management ---
  { href: '/dashboard/drafts', icon: History, label: 'Drafts', roles: ['PROJECT_OWNER'] },
  { href: '/dashboard/documents', icon: FileText, label: 'Documents', roles: ['PROJECT_OWNER'] },
  { href: '/dashboard/messages', icon: MessageSquare, label: 'Investor Messages', roles: ['PROJECT_OWNER'] },
  { href: '/dashboard/analytics', icon: Activity, label: 'Campaign Analytics', roles: ['PROJECT_OWNER'] },
  
  // --- Universal Finance & Settings ---
  { href: '/dashboard/wallet', icon: Wallet, label: 'ACU Wallet', roles: ['PROJECT_OWNER', 'INVESTOR', 'ADMIN', 'SUPER_ADMIN'] },
  { href: '/dashboard/account', icon: Settings, label: 'Settings', roles: ['PROJECT_OWNER', 'INVESTOR', 'ADMIN', 'SUPER_ADMIN'] },

  // --- Admin Command Hub ---
  { href: '/dashboard/admin/approvals', icon: ShieldCheck, label: 'Diligence Queue', roles: ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER'] },
  { href: '/dashboard/admin/compliance', icon: FileSearch, label: 'Compliance Runs', roles: ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER'] },
  { href: '/dashboard/admin/fallback-kyc', icon: FileKey, label: 'Fallback KYC', roles: ['SUPER_ADMIN', 'ADMIN', 'COMPLIANCE_OFFICER'] },
  { href: '/dashboard/admin/matching', icon: Sparkles, label: 'AI Matching', roles: ['SUPER_ADMIN', 'ADMIN'] },
  { href: '/dashboard/admin/newsletter', icon: Newspaper, label: 'Newsletter Hub', roles: ['SUPER_ADMIN', 'ADMIN'] },
  { href: '/dashboard/admin/users', icon: Users, label: 'User Management', roles: ['SUPER_ADMIN', 'ADMIN'] },
  { href: '/dashboard/admin/payouts', icon: Landmark, label: 'Stripe Payouts', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING_OPERATOR'] },
  { href: '/dashboard/admin/commissions', icon: DollarSign, label: 'Commissions', roles: ['SUPER_ADMIN', 'ADMIN', 'ACCOUNTING_OPERATOR'] },
  { href: '/dashboard/admin/support', icon: Headset, label: 'Support & Disputes', roles: ['SUPER_ADMIN', 'ADMIN', 'SUPPORT'] },
  { href: '/dashboard/admin/settings', icon: Cog, label: 'OS Configuration', roles: ['SUPER_ADMIN'] },
];

function DashboardContent({ children }: { children: React.ReactNode }) {
    const { user, logout } = useAuth();
    const pathname = usePathname();

    const handleLogout = async () => {
      await logout();
    };
  
    const appUser = user as AppUser | null;
    const role = (appUser?.role || 'INVESTOR').toUpperCase() as UserRole;
  
    const filteredNavItems = navItems.filter(item => {
        if (!item.roles) return true;
        return item.roles.includes(role);
    });
  
    return (
      <SidebarProvider>
        <Sidebar className="border-r border-border shadow-sm">
          <SidebarHeader className="border-b py-6 px-6 bg-white dark:bg-slate-950">
            <Link href="/" className="flex items-center gap-2">
              <Logo />
            </Link>
            <div className="mt-6 flex items-center gap-2 px-1">
              <Badge className={cn("border-none text-[10px] font-black uppercase tracking-[0.2em] w-full justify-center py-1.5 rounded-none bg-primary text-white")}>
                {role.replace('_', ' ')} HUD ACTIVE
              </Badge>
            </div>
          </SidebarHeader>
          <SidebarContent className="px-3 pt-6 bg-white dark:bg-slate-950">
            <SidebarMenu>
              {filteredNavItems.map((item, index) => {
                const isStrategicHeader = item.category === 'STRATEGIC_TOOLS' && 
                                       (index === 0 || filteredNavItems[index - 1].category !== 'STRATEGIC_TOOLS');

                return (
                  <React.Fragment key={item.label}>
                    {isStrategicHeader && (
                      <div className="px-4 py-4 mt-6 mb-2 border-l-4 border-primary bg-primary/5">
                        <span className="text-[10px] font-black uppercase tracking-[0.3em] text-primary">AI Strategic Tools</span>
                      </div>
                    )}
                    <SidebarMenuItem>
                      <SidebarMenuButton asChild tooltip={item.label} isActive={pathname === item.href} className="font-black text-[11px] uppercase tracking-widest transition-all hover:bg-primary/5 h-10 px-4">
                        <Link href={item.href}>
                          <item.icon className={cn("w-4 h-4", pathname === item.href ? "text-primary" : "text-muted-foreground")} />
                          <span>{item.label}</span>
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  </React.Fragment>
                );
              })}
            </SidebarMenu>
          </SidebarContent>
          <SidebarFooter onLogout={handleLogout} className="bg-white dark:bg-slate-950 border-t" />
        </Sidebar>
        <SidebarInset>
          <header className="sticky top-0 z-40 flex h-16 items-center gap-4 border-b bg-white/95 backdrop-blur-sm px-4 md:px-6 shadow-sm">
            <div className="flex items-center gap-4 flex-1">
              <SidebarTrigger className="md:hidden" />
              <div className="hidden md:flex items-center gap-3">
                <div className="flex h-2 w-2 rounded-full animate-pulse bg-green-500" />
                <span className="text-[10px] font-black uppercase tracking-[0.25em] text-foreground opacity-80">Intelligence OS Synchronization</span>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <Notifications />
              <UserNav />
            </div>
          </header>
          <main className="flex-1 p-6 lg:p-10 max-w-[1600px] mx-auto w-full bg-background">
            <div className="mb-10 max-w-xl">
              <IntelligencePulse />
            </div>
            {children}
          </main>
          <Toaster />
          <Chatbot />
        </SidebarInset>
      </SidebarProvider>
    );
  }

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
    return (
        <AuthWrapper>
            <DashboardContent>
                {children}
            </DashboardContent>
        </AuthWrapper>
    )
}
