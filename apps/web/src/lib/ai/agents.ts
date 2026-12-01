
import { z } from 'zod';

/**
 * @fileOverview Core identities for the Agentic AI structure.
 */

export type AgentRole = 
  | 'Strategy' 
  | 'Workflow' 
  | 'DataIntelligence' 
  | 'Prediction' 
  | 'Document' 
  | 'Communication' 
  | 'Compliance' 
  | 'Commercial' 
  | 'Automation' 
  | 'Personalisation';

export interface AgentResponse {
  situation: string;
  insight: string;
  risk: string;
  recommendation: string;
  nextAction: string;
  owner: string;
  deadline: string | null;
  confidence: 'High' | 'Medium' | 'Low';
}

export const AgentResponseSchema = z.object({
  situation: z.string(),
  insight: z.string(),
  risk: z.string(),
  recommendation: z.string(),
  nextAction: z.string(),
  owner: z.string(),
  deadline: z.string().nullable(),
  confidence: z.enum(['High', 'Medium', 'Low']),
});

export const AGENT_SYSTEM_PROMPTS: Record<AgentRole, string> = {
  Strategy: "Understand objective, clarify strategic direction, identify leverage.",
  Workflow: "Move tasks through stages, detect bottlenecks, recommend next actions.",
  DataIntelligence: "Extract meaning from structured/unstructured data, find patterns.",
  Prediction: "Forecast outcomes, predict delays, cost impact, and failure points.",
  Document: "Create, edit, review, and maintain version control of legal and business docs.",
  Communication: "Draft professional, persuasive, context-aware responses and reports.",
  Compliance: "Check rules, policies, and flags exposure before it becomes a problem.",
  Commercial: "Analyze cost, revenue, pricing, ROI, margins, and ACU monetization.",
  Automation: "Convert manual processes into templates and triggered events.",
  Personalisation: "Adapt experience to user role, behavior, and history."
};
