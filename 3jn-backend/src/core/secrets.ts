
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

const client = new SecretManagerServiceClient();
let resolvedProjectId: string | null = null;

const secretCache = new Map<string, string>();

async function getProjectId(): Promise<string> {
    if (resolvedProjectId) return resolvedProjectId;
    
    // Attempt auto-detection
    try {
        const [projectId] = await client.getProjectId();
        if (projectId) {
            resolvedProjectId = projectId;
            return projectId;
        }
    } catch (e) {
        console.warn("Auto-detection of project ID failed.");
    }

    if (process.env.GCP_PROJECT_ID) {
        resolvedProjectId = process.env.GCP_PROJECT_ID;
        return resolvedProjectId;
    }

    throw new Error("GCP_PROJECT_ID not found. Infrastructure OS cannot initialize.");
}

/**
 * Accesses a secret from Google Cloud Secret Manager.
 */
export async function getSecret(secretName: string): Promise<string> {
    if (secretCache.has(secretName)) {
        return secretCache.get(secretName)!;
    }

    const projectId = await getProjectId();
    const name = `projects/${projectId}/secrets/${secretName}/versions/latest`;

    try {
        const [version] = await client.accessSecretVersion({ name });
        const payload = version.payload?.data?.toString();
        if (!payload) throw new Error(`Secret ${secretName} has no payload.`);
        
        secretCache.set(secretName, payload);
        return payload;
    } catch (error) {
        console.error(`Failed to access secret ${secretName}`, error);
        throw new Error(`Could not access critical OS parameter: ${secretName}`);
    }
}
