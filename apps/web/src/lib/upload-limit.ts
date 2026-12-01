/**
 * Upload size limit of the host. Vercel rejects request bodies over 4.5 MB
 * before they reach the app, so the browser checks first and explains.
 * Set at build time by next.config.ts (empty = no host limit).
 */
const limitMb = Number(process.env.NEXT_PUBLIC_UPLOAD_LIMIT_MB || 0);

export const TOO_LARGE_MESSAGE = (mb: number) =>
  `Files must be under ${mb} MB here. For a video, add a YouTube or Vimeo link instead; for a large document, upload a smaller copy (for example a PDF or a compressed photo).`;

/** A friendly error message when a form holds a file over the host's limit, else null. */
export function oversizeError(body: unknown): string | null {
  if (!limitMb || typeof FormData === 'undefined' || !(body instanceof FormData)) return null;
  for (const v of body.values()) {
    if (typeof v !== 'string' && v.size > limitMb * 1024 * 1024) return TOO_LARGE_MESSAGE(limitMb);
  }
  return null;
}

/** Message for a 413 answered by the host itself (no JSON body). */
export const hostTooLargeMessage = () => TOO_LARGE_MESSAGE(limitMb || 4);
