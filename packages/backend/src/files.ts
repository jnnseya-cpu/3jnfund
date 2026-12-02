import 'server-only';

export const FILE_PURPOSES = ['avatar', 'cover', 'kyc', 'project_image', 'project_document', 'royalty_evidence', 'project_video', 'requested_document'] as const;
export type FilePurpose = (typeof FILE_PURPOSES)[number];

export const PUBLIC_PURPOSES: FilePurpose[] = ['avatar', 'cover', 'project_image', 'project_document', 'project_video'];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
/** Size limit for an upload of this kind: videos may be larger than documents and images. */
export const maxBytesFor = (purpose: string) => (purpose === 'project_video' ? MAX_VIDEO_BYTES : MAX_FILE_BYTES);

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ALLOWED_TYPES: Record<FilePurpose, string[]> = {
  avatar: IMAGE_TYPES,
  cover: IMAGE_TYPES,
  project_image: IMAGE_TYPES,
  kyc: [...IMAGE_TYPES, 'application/pdf'],
  project_document: ['application/pdf', ...IMAGE_TYPES],
  requested_document: ['application/pdf', ...IMAGE_TYPES],
  /** Bank statements, invoices and sales reports for royalty periods. Private: owner and staff only. */
  royalty_evidence: ['application/pdf', ...IMAGE_TYPES],
  /** A founder's pitch video, shown on the project page. */
  project_video: ['video/mp4', 'video/webm', 'video/quicktime'],
};

/** Detects the real file type from its first bytes; never trust the client's label. */
export function sniffType(buf: Buffer): string | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  // ISO media (MP4 / MOV): a "ftyp" box at byte 4; QuickTime files use the "qt  " brand.
  if (buf.length >= 12 && buf.subarray(4, 8).toString('ascii') === 'ftyp') return buf.subarray(8, 12).toString('ascii') === 'qt  ' ? 'video/quicktime' : 'video/mp4';
  if (buf.length >= 4 && buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) return 'video/webm';
  return null;
}

export const fileUrl = (id: string) => `/api/v1/files/${id}`;
