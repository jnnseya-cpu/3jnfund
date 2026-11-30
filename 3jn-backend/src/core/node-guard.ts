
/**
 * @fileOverview Institutional Nodal Guard.
 * Mathematically prevents production keys from being utilized in non-production environments.
 */

export type Environment = 'development' | 'staging' | 'production';

export class NodeGuard {
  static getEnvironment(): Environment {
    return (process.env.ENVIRONMENT || 'development') as Environment;
  }

  static validateStripeKey(key: string) {
    const env = this.getEnvironment();
    const isLiveKey = key.startsWith('sk_live') || key.startsWith('pk_live');

    if (env !== 'production' && isLiveKey) {
      throw new Error(`GOVERNANCE_VIOLATION: Live capital node detected in ${env} environment. Transit gated.`);
    }

    if (env === 'production' && !isLiveKey) {
       console.warn(`SECURITY_ADVISORY: Test capital node detected in production environment.`);
    }
  }

  static validateFirebaseProject(projectId: string) {
    const env = this.getEnvironment();
    // We expect the project ID to contain the environment name unless it's production
    if (env !== 'production' && !projectId.includes(env) && !projectId.includes('dev')) {
        console.warn(`SECURITY_ADVISORY: Firebase project ID "${projectId}" might not match current environment "${env}".`);
    }
  }
}
