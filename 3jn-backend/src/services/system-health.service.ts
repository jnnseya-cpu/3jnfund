
import { adminDb } from '@/core/firebase';
import { version } from '../../package.json';

/**
 * @fileOverview System Health Kernel.
 * Tracks mission-critical provider nodes and operational latency.
 */

export interface HealthParams {
  category: 'FIREBASE' | 'STRIPE' | 'AI_PROVIDER' | 'STORAGE' | 'WEBHOOK';
  status: 'SUCCESS' | 'FAILURE';
  latencyMs?: number;
  message?: string;
  metadata?: Record<string, any>;
}

export async function logHealthEvent(params: HealthParams): Promise<void> {
  const logRef = adminDb.collection('systemHealthLogs').doc();
  const timestamp = new Date();

  const logEntry = {
    logId: logRef.id,
    ...params,
    version,
    environment: process.env.ENVIRONMENT || 'development',
    timestamp,
  };

  try {
    await logRef.set(logEntry);
    
    if (params.status === 'SUCCESS') {
      const stateRef = adminDb.collection('systemState').doc('global');
      const updateNode: any = {
        updatedAt: timestamp,
        environment: process.env.ENVIRONMENT || 'development',
      };

      if (params.category === 'WEBHOOK') updateNode.lastSuccessfulPayment = timestamp;
      if (params.category === 'AI_PROVIDER') updateNode.lastSuccessfulAiRequest = timestamp;
      if (params.category === 'STORAGE') updateNode.lastSuccessfulKycUpload = timestamp;

      await stateRef.set(updateNode, { merge: true });
    }
  } catch (error) {
    console.error(`CRITICAL_HEALTH_FAULT: ${params.category}`, error);
  }
}
