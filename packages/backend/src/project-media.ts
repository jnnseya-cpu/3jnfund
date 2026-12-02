import 'server-only';
import { eq } from 'drizzle-orm';
import { getDb, schema } from './db';
import { ApiError } from './http';

/** A raise's picture and video: only the founder's own uploads, or a YouTube / Vimeo link for the video. */
export const FILE_URL = /^\/api\/v1\/files\/([0-9a-f-]{36})$/i;
const VIDEO_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'vimeo.com', 'www.vimeo.com', 'player.vimeo.com'];

export async function ownFile(ownerId: string, id: string, purpose: string) {
  const [f] = await getDb().select({ id: schema.files.id, ownerId: schema.files.ownerId, purpose: schema.files.purpose }).from(schema.files).where(eq(schema.files.id, id));
  return f && f.ownerId === ownerId && f.purpose === purpose ? f : null;
}

/** True when the raise's picture is one the founder uploaded (not a placeholder). */
export async function isFoundersImage(ownerId: string, imageUrl: string | null | undefined) {
  const m = imageUrl ? FILE_URL.exec(imageUrl) : null;
  return !!(m && (await ownFile(ownerId, m[1], 'project_image')));
}

export function videoLinkProblem(url: string) {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return 'That does not look like a link.';
  }
  if (u.protocol !== 'https:') return 'Use a secure (https) link.';
  if (!VIDEO_HOSTS.includes(u.hostname.toLowerCase())) return 'Use a YouTube or Vimeo link, or upload the video.';
  return null;
}

/**
 * Checks the picture and video a founder puts on a draft raise (Start a raise). `requireImage` on submission:
 * investors see the picture first in the marketplace.
 */
export async function checkRaiseMedia(ownerId: string, media: { imageUrl?: string | null; videoUrl?: string | null }, opts: { requireImage?: boolean } = {}) {
  const image = media.imageUrl?.trim();
  if (image && !(await isFoundersImage(ownerId, image))) throw new ApiError(400, 'That picture was not found. Please upload it again.', 'INVALID_FILE');
  if (opts.requireImage && !image) throw new ApiError(400, 'Add a picture of your business. It is what investors see in the marketplace.', 'IMAGE_REQUIRED');
  const video = media.videoUrl?.trim();
  if (video) {
    const m = FILE_URL.exec(video);
    if (m) {
      if (!(await ownFile(ownerId, m[1], 'project_video'))) throw new ApiError(400, 'That video was not found. Please upload it again.', 'INVALID_FILE');
    } else {
      const problem = videoLinkProblem(video);
      if (problem) throw new ApiError(400, problem, 'INVALID_VIDEO_LINK');
    }
  }
}
