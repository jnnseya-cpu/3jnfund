'use client';

import { useT } from '@/lib/i18n';

/** Plays a founder's video: an uploaded file, or a YouTube / Vimeo link (privacy-enhanced embeds). */
export function embedFor(url: string): { kind: 'iframe' | 'file'; src: string } | null {
  if (url.startsWith('/api/v1/files/')) return { kind: 'file', src: url };
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  if (host === 'youtu.be') return { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1).split('/')[0])}` };
  if (host === 'youtube.com') {
    const id = u.searchParams.get('v') ?? (/^\/(?:embed|shorts|live)\/([\w-]+)/.exec(u.pathname)?.[1] ?? '');
    return id ? { kind: 'iframe', src: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` } : null;
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = /(\d{5,})/.exec(u.pathname)?.[1];
    return id ? { kind: 'iframe', src: `https://player.vimeo.com/video/${id}` } : null;
  }
  return null;
}

export function ProjectVideo({ url, title }: { url: string; title: string }) {
  const t = useT();
  const e = embedFor(url);
  if (!e) return null;
  return (
    <div className="relative aspect-video overflow-hidden rounded-2xl bg-black">
      {e.kind === 'file' ? (
        <video src={e.src} controls preload="metadata" playsInline className="absolute inset-0 h-full w-full" aria-label={t('{title}: founder video', { title })} />
      ) : (
        <iframe src={e.src} title={t('{title}: founder video', { title })} allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="absolute inset-0 h-full w-full border-0" />
      )}
    </div>
  );
}
