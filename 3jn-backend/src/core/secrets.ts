import { SecretManagerServiceClient } from '@google-cloud/secret-manager';

const client = new SecretManagerServiceClient();
let resolvedProjectId: string | null = null;

const secretCache = new Map<string, string>();

async function getProjectId(): Promise<string> {
    if (resolvedProjectId) {
        return resolvedProjectId;
    }
    if (process.env.GCP_PROJECT_ID) {
        resolvedProjectId = process.env.GCP_PROJECT_ID;
        return resolvedProjectId;
    }
    // If not set, try to get it from the client library
    try {
        const [projectId] = await client.getProjectId();
        if (!projectId) {
            throw new Error("Project ID could not be determined automatically.");
        }
        resolvedProjectId = projectId;
        return resolvedProjectId;
    } catch (error) {
        console.error("Failed to auto-detect GCP Project ID. Make sure GCP_PROJECT_ID is set in your environment.", error);
        throw new Error("GCP_PROJECT_ID environment variable not set, and could not be auto-detected.");
    }
}

/**
 * Accesses a secret from Google Cloud Secret Manager.
 * @param secretName The name of the secret to access.
 * @returns The secret value as a string.
 */
export async function getSecret(secretName: string): Promise<string> {
    if (secretCache.has(secretName)) {
        return secretCache.get(secretName)!;
    }

    const projectId = await getProjectId();
    const name = `projects/${projectId}/secrets/${secretName}/versions/latest`;

    try {
        const [version] = await client.accessSecretVersion({
            name: name,
        });

        const payload = version.payload?.data?.toString();
        if (!payload) {
            throw new Error(`Secret ${secretName} has no payload.`);
        }
        secretCache.set(secretName, payload);
        return payload;
    } catch (error) {
        console.error(`Failed to access secret ${secretName}`, error);
        throw new Error(`Could not access secret: ${secretName}`);
    }
}
