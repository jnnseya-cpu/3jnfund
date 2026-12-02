
// frontend/src/lib/api-frontend-services.ts
import { z } from "zod";
import { apiRequest } from "./api-client";
import type { Project, InvestmentNode, Notification, User, KycApplication, AdminTelemetry, StripeAccountNode, AiRequestNode, SystemHealthLogNode, GlobalHealthState } from "@3jn/shared/types";

/**
 * @fileOverview Global Intelligence OS API Hub V36.
 * Institutional modules for Admin Command, Compliance, and Capital Discovery.
 */

// ==== AI Gateway Node ====

/**
 * Deep research can run past the server's time limit. Credits are only charged on success and the
 * research is kept on the server, so one automatic retry picks up from it and usually finishes quickly.
 */
async function aiGateway<T>(body: unknown): Promise<T> {
  try {
    return await apiRequest<T>("/ai-gateway", { method: "POST", body });
  } catch (e) {
    const status = (e as { status?: number }).status;
    if (status === 504 || status === 408) return apiRequest<T>("/ai-gateway", { method: "POST", body });
    throw e;
  }
}

/** Runs an AI feature through the authenticated, credit-charged gateway and returns its parsed result. */
export async function runAiFeature<T>(feature: string, context: unknown, projectId?: string): Promise<T> {
  const res = await aiGateway<{ result: string; acuCharged: number }>({ feature, context, ...(projectId ? { projectId } : {}) });
  return JSON.parse(res.result) as T;
}

export async function callAiGateway(payload: { feature: string; prompt: string; context?: any }) {
  return aiGateway<{ result: string; acuCharged: number; requestId: string }>(payload);
}

// ==== Admin Command Modules ====

export async function adminGetTelemetry() {
  return apiRequest<AdminTelemetry>("/admin/telemetry", { method: "GET" });
}

export async function adminGetHealth() {
    return apiRequest<{ logs: SystemHealthLogNode[], state: GlobalHealthState }>("/admin/health", { method: "GET" });
}

export async function adminGetInvestmentLedger() {
  return apiRequest<{ investments: InvestmentNode[] }>("/admin/investments/ledger", { method: "GET" });
}

export async function adminGetStripeMonitor() {
  return apiRequest<{ accounts: any[] }>("/admin/stripe/monitor", { method: "GET" });
}

export async function adminGetAiMetrics() {
  return apiRequest<{ requests: AiRequestNode[] }>("/admin/ai/metrics", { method: "GET" });
}

export async function adminGetAuditLogs() {
  return apiRequest<{ logs: any[] }>("/admin/audit/logs", { method: "GET" });
}

export async function adminListAllUsers() {
    return apiRequest<{ users: User[] }>("/admin/users", { method: "GET" });
}

export async function adminGetSubmittedProjects() {
    return apiRequest<{ projects: Project[] }>("/admin/projects/submitted", { method: "GET" });
}

export async function adminDecideProject(projectId: string, decision: 'LIVE' | 'REJECTED', notes?: string) {
    return apiRequest(`/admin/projects/${projectId}/decision`, {
        method: "POST",
        body: { decision, notes }
    });
}

// ==== KYC Ingestion & Review ====

export async function getMyKycApplication() {
  return apiRequest<KycApplication>("/kyc/status", { method: "GET" });
}

export async function submitKycApplication(payload: any) {
  return apiRequest<KycApplication>("/kyc/submit", {
    method: "POST",
    body: payload,
  });
}

export async function adminGetPendingKyc() {
  return apiRequest<{ applications: KycApplication[] }>("/admin/kyc/pending", {
    method: "GET",
  });
}

export async function adminReviewKyc(applicationId: string, status: "APPROVED" | "REJECTED", adminNotes?: string) {
  return apiRequest(`/admin/kyc/applications/${applicationId}/review`, {
    method: "PATCH",
    body: { status, adminNotes },
  });
}

// ==== Payouts & Stripe Gateway ====

export async function createStripeConnectAccount() {
  return apiRequest<{ accountId: string, url: string }>("/stripe/create-connected-account", {
    method: "POST",
  });
}

export async function refreshStripeStatus() {
  return apiRequest<StripeAccountNode>("/stripe/refresh-status", {
    method: "GET"
  });
}

// ==== Asset Marketplace & Ingestion ====

export async function getPublicProjects(): Promise<Project[]> {
  return apiRequest(`/projects`, {
    method: "GET",
    auth: false,
  });
}

export async function getPublicProject(slug: string): Promise<Project> {
  return apiRequest(`/projects/${slug}`, {
    method: "GET",
    auth: false,
  });
}

export async function createProject(payload: Partial<Project>): Promise<Project> {
  return apiRequest("/projects", {
    method: "POST",
    body: payload,
  });
}

// ==== Stakeholder Telemetry ====

export async function getUserProfile() {
    return apiRequest<{ user: User }>('/user/profile', { method: 'GET' });
}

export async function updateUserProfile(payload: Partial<User>) {
    return apiRequest<{ user: User }>('/user/profile', {
        method: 'PATCH',
        body: payload
    });
}

export async function getUserInvestments() {
  return apiRequest<{ investments: InvestmentNode[] }>("/user/investments", {
    method: "GET",
  });
}

export async function getUserCampaigns() {
  return apiRequest<{ campaigns: Project[] }>("/user/campaigns", {
    method: "GET",
  });
}

export async function getNotifications() {
    return apiRequest<Notification[]>('/notifications', { method: 'GET' });
}

// ==== Newsletter ====
export const newsletterRequestSchema = z.object({
  audience: z.enum(['all_users', 'investors', 'project_owners', 'filtered_users']),
  topic: z.string().min(3, 'Topic is required.'),
  subject: z.string().optional(),
  message: z.string().min(20, 'Message body must be at least 20 characters.'),
  ctaUrl: z.string().url('Must be a valid URL.').optional().or(z.literal('')),
  ctaLabel: z.string().optional(),
});

export type NewsletterRequest = z.infer<typeof newsletterRequestSchema>;

export async function previewNewsletter(payload: NewsletterRequest) {
  return apiRequest<{ subject: string; preview: string; html: string }>("/admin/newsletters/preview", {
    method: "POST",
    body: payload,
  });
}

export async function sendNewsletter(payload: NewsletterRequest) {
  return apiRequest<{ id: string; subject: string; preview: string; status: string }>("/admin/newsletters/send", {
    method: "POST",
    body: payload,
  });
}

export async function getNewsletterHistory() {
  return apiRequest<any[]>("/admin/newsletters/history", { method: "GET" });
}
