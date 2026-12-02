/** Uploads a file to the app's own storage (/api/v1/files). */
import { hostTooLargeMessage, oversizeError } from './upload-limit';
export type UploadPurpose = 'avatar' | 'cover' | 'kyc' | 'project_image' | 'project_document' | 'requested_document';

export interface UploadResult {
  id?: string;
  url: string;
  success: boolean;
  error?: string;
}

export async function uploadFile(file: File, purpose: UploadPurpose): Promise<UploadResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('purpose', purpose);
  const oversize = oversizeError(form);
  if (oversize) return { url: '', success: false, error: oversize };
  try {
    const res = await fetch('/api/v1/files', { method: 'POST', body: form, credentials: 'same-origin' });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) return { url: '', success: false, error: body.error ?? (res.status === 413 ? hostTooLargeMessage() : 'Upload failed. Please try again.') };
    return { id: body.id, url: body.url, success: true };
  } catch {
    return { url: '', success: false, error: 'Upload failed. Check your connection and try again.' };
  }
}
