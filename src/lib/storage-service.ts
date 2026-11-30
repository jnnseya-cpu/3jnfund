
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import type { FirebaseStorage } from 'firebase/storage';

/**
 * @fileOverview Institutional Storage Service (Build Pack V17).
 * Enforces exact paths and server-authoritative file transit.
 */

export const StoragePaths = {
  avatar: (uid: string) => `profile-images/${uid}/avatar`,
  cover: (uid: string) => `profile-covers/${uid}/cover`,
  kyc: (uid: string, kycId: string, fileName: string) => `kyc/${uid}/${kycId}/${fileName}`,
  projectDocument: (projectId: string, fileName: string) => `projects/${projectId}/documents/${fileName}`,
  seo: (articleId: string, fileName: string) => `seo/${articleId}/${fileName}`,
  admin: (uid: string, fileName: string) => `admin/${uid}/${fileName}`,
};

export interface UploadResult {
  url: string;
  path: string;
  success: boolean;
  error?: string;
}

/**
 * Executes a hardened file upload cycle to the Intelligence OS bucket.
 */
export async function uploadFile(
  storage: FirebaseStorage,
  path: string,
  file: File
): Promise<UploadResult> {
  try {
    const storageRef = ref(storage, path);
    
    // Metadata ingestion for forensic tracking
    const metadata = {
        customMetadata: {
            'original-name': file.name,
            'os-version': '2.1.0-intelligence',
            'ingestion-timestamp': new Date().toISOString()
        }
    };

    const snapshot = await uploadBytes(storageRef, file, metadata);
    const url = await getDownloadURL(snapshot.ref);

    return {
      url,
      path,
      success: true
    };
  } catch (err: any) {
    console.error("OS_STORAGE_FAULT:", err);
    
    let userMessage = "Infrastructure transit failure.";
    if (err.code === 'storage/unauthorized') userMessage = "Governance violation: Unauthorized upload path.";
    if (err.code === 'storage/quota-exceeded') userMessage = "Capacity exceeded. Contact Root Admin.";
    if (err.code === 'storage/retry-limit-exceeded') userMessage = "Network latency: Upload timeout.";

    return {
      url: '',
      path,
      success: false,
      error: userMessage
    };
  }
}
