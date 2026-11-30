// backend/src/services/audit.service.ts
import { adminDb } from '@/core/firebase';
import { AuditLogNode } from '@/core/types';
import { Request } from 'express';

/**
 * @fileOverview Institutional Forensic Audit Service.
 * Centralized node for etching the digital paper trail.
 */

export type AuditAction = 
  | 'LOGIN'
  | 'PROFILE_UPDATE'
  | 'KYC_SUBMITTED'
  | 'KYC_APPROVED'
  | 'KYC_REJECTED'
  | 'PROJECT_CREATED'
  | 'PROJECT_SUBMITTED'
  | 'PROJECT_APPROVED'
  | 'PROJECT_REJECTED'
  | 'INVESTMENT_CREATED'
  | 'PAYMENT_SUCCESS'
  | 'PAYMENT_FAILURE'
  | 'STRIPE_ONBOARDING'
  | 'AI_REQUEST'
  | 'ADMIN_CONFIG_CHANGE'
  | 'TEAM_MEMBER_CHANGE';

export interface LogParams {
  req?: Request;
  actorId: string;
  actorRole: string;
  action: AuditAction;
  targetCollection: string;
  targetId: string;
  metadata?: Record<string, any>;
}

export async function createAuditLog(params: LogParams): Promise<void> {
  const logRef = adminDb.collection('auditLogs').doc();
  const timestamp = new Date();

  // Extraction of environmental telemetry from express request
  const ipAddress = params.req?.ip || '0.0.0.0';
  const userAgent = params.req?.headers['user-agent'] || 'OS_KERNEL';

  const logEntry: AuditLogNode = {
    logId: logRef.id,
    actorId: params.actorId,
    actorRole: params.actorRole,
    action: params.action,
    targetCollection: params.targetCollection,
    targetId: params.targetId,
    metadata: params.metadata || {},
    ipAddress,
    userAgent,
    createdAt: timestamp,
  };

  try {
    await logRef.set(logEntry);
    console.log(`OS_AUDIT_SYNC: Action '${params.action}' etched for actor ${params.actorId}. Node: ${logRef.id}`);
  } catch (error) {
    console.error(`CRITICAL_AUDIT_FAULT: Failed to etch action '${params.action}'`, error);
  }
}
