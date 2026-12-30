/**
 * Where a visitor to a raise came from. Share links carry ?utm_source=<one of these>, so founders can see which
 * channel brings visitors and investors. Anything else counts as "other"; no tag at all is "direct".
 */
export const SHARE_SOURCES = ['whatsapp', 'facebook', 'linkedin', 'x', 'telegram', 'email', 'sms', 'instagram', 'tiktok', 'qr', 'copy', 'device', 'direct', 'other'] as const;
export type ShareSource = (typeof SHARE_SOURCES)[number];

export function shareSource(raw: unknown): ShareSource {
  if (raw === undefined || raw === null || raw === '') return 'direct';
  const s = String(raw).trim().toLowerCase().slice(0, 40);
  if (s === 'twitter') return 'x';
  return (SHARE_SOURCES as readonly string[]).includes(s) ? (s as ShareSource) : 'other';
}

export const SHARE_SOURCE_LABELS: Record<ShareSource, string> = {
  whatsapp: 'WhatsApp',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  x: 'X',
  telegram: 'Telegram',
  email: 'Email',
  sms: 'Text message',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  qr: 'QR code',
  copy: 'Copied link',
  device: 'Shared from a phone',
  direct: 'Direct or search',
  other: 'Other',
};

/** How each channel performed for one raise. */
export type ChannelStat = { source: ShareSource; visits: number; investors: number; amount: number };
