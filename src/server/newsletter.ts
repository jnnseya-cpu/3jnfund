import 'server-only';
import { z } from 'zod';

export const newsletterSchema = z.object({
  audience: z.enum(['all_users', 'investors', 'project_owners', 'filtered_users']),
  topic: z.string().trim().min(3).max(200),
  subject: z.string().trim().max(250).optional(),
  message: z.string().trim().min(20).max(20_000),
  ctaUrl: z.string().url().optional().or(z.literal('')),
  ctaLabel: z.string().max(80).optional(),
});
export type NewsletterInput = z.infer<typeof newsletterSchema>;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function renderNewsletter(n: NewsletterInput) {
  const subject = n.subject?.trim() || n.topic;
  const paragraphs = n.message.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;line-height:1.6">${esc(p).replace(/\n/g, '<br>')}</p>`).join('');
  const cta = n.ctaUrl ? `<p style="margin:24px 0"><a href="${esc(n.ctaUrl)}" style="background:#6d28d9;color:#fff;padding:12px 20px;text-decoration:none;border-radius:6px">${esc(n.ctaLabel || 'Learn more')}</a></p>` : '';
  const html = `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#111"><h1 style="font-size:22px">${esc(subject)}</h1>${paragraphs}${cta}<p style="font-size:12px;color:#666">You are receiving this because you have an account with 3JN Fund.</p></div>`;
  return { subject, preview: n.message.slice(0, 140), html };
}
