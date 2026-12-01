
/**
 * @fileOverview Frontend Nodal Guard.
 * Ensures the client-side node is aligned with the intended environment.
 */

export type Environment = 'development' | 'staging' | 'production';

export function getAppEnvironment(): Environment {
  return (process.env.NEXT_PUBLIC_APP_ENV || 'development') as Environment;
}

export function validatePublicStripeKey(key: string) {
  const env = getAppEnvironment();
  const isLiveKey = key.startsWith('pk_live');

  if (env !== 'production' && isLiveKey) {
    throw new Error(`CRITICAL: Production Stripe key detected in ${env} mode.`);
  }
}
