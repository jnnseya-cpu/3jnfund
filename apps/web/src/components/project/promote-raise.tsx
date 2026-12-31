'use client';

import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Copy, Download, Lightbulb, Megaphone, QrCode } from 'lucide-react';
import type { Project } from '@3jn/shared/types';
import { LANGS, localeOf, type Lang } from '@3jn/shared/i18n';
import { SHARE_SOURCE_LABELS, type ChannelStat } from '@3jn/shared/promotion';
import { formatMoney } from '@3jn/shared/format';
import { translate } from '@/i18n/translate';
import { useI18n } from '@/lib/i18n';

type Raise = Pick<Project, 'slug' | 'title' | 'status' | 'type' | 'currency' | 'fundingTarget' | 'raisedAmount' | 'investorCount' | 'minimumInvestmentAmount' | 'equityOffered' | 'profitShareOffered' | 'royaltyRepaymentCap' | 'campaignHeadline' | 'shortSummary'> & {
  endDate?: string | null;
  channels?: ChannelStat[];
};

type Post = { key: string; title: string; hint: string; subject?: string; text: (link: string) => string; open: { label: string; source: string; href: (text: string, link: string, subject?: string) => string }[] };

const enc = encodeURIComponent;

/**
 * A promotion kit. For the founder: ready-made posts in any of the platform's languages (each with a tagged link, so the
 * channel figures below show what works), a printable QR code, and visitors, investors and money per channel.
 * For an investor who backed the raise (voice="investor"): posts in their own voice that never mention how much they
 * put in, links tagged as investor shares, and no founder figures or QR code.
 * Every post keeps a risk warning: a raise is a financial promotion and must never promise returns.
 */
export function PromoteRaise({ r, voice = 'founder', className }: { r: Raise; voice?: 'founder' | 'investor'; className?: string }) {
  const investor = voice === 'investor';
  const { t, lang } = useI18n();
  const [postLang, setPostLang] = useState<Lang>(lang);
  const [copied, setCopied] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  // The founder's headline in the posts' language: the raise's own translation (the same text readers see on the
  // raise page). Until it is ready the posts leave the headline out, so a post never mixes two languages.
  // Headlines in each language, per raise (the same kit can be reopened for another raise).
  const [headlines, setHeadlines] = useState<Record<string, { title: string; headline: string }>>({});
  const hKey = `${r.slug}:${postLang}`;
  const [translating, setTranslating] = useState(false);
  const [hint, setHint] = useState<string | null>(null);

  useEffect(() => {
    if (headlines[hKey] !== undefined) return;
    let stop = false;
    let tries = 0;
    async function load() {
      try {
        const res = await fetch(`/api/v1/projects/${encodeURIComponent(r.slug)}?lang=${postLang}`);
        const p = (await res.json()) as Pick<Project, 'title' | 'campaignHeadline' | 'shortSummary' | 'translation'>;
        if (stop) return;
        const status = p.translation?.status;
        if (!p.translation || status === 'READY' || status === 'SAME') {
          setHeadlines((h) => ({ ...h, [hKey]: { title: (p.title || '').trim(), headline: (p.campaignHeadline || p.shortSummary || '').trim() } }));
          setTranslating(false);
        } else if (status === 'PENDING' && tries++ < 15) {
          setTranslating(true);
          setTimeout(load, 6000);
        } else {
          setHeadlines((h) => ({ ...h, [hKey]: { title: '', headline: '' } }));
          setTranslating(false);
        }
      } catch {
        if (!stop) setTranslating(false);
      }
    }
    load();
    return () => {
      stop = true;
    };
  }, [postLang, r.slug, headlines, hKey]);

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const link = (source: string) => `${origin}/projects/${r.slug}?utm_source=${source}&utm_medium=${investor ? 'investor' : 'share'}`;

  useEffect(() => {
    if (investor) return;
    QRCode.toDataURL(link('qr'), { width: 720, margin: 2, errorCorrectionLevel: 'M' })
      .then(setQr)
      .catch(() => setQr(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.slug, origin]);

  const posts = useMemo<Post[]>(() => {
    const tr = (text: string, vars?: Record<string, string | number>) => translate(postLang, text, vars);
    const money = (v: number) => formatMoney(v, r.currency);
    const pct = r.fundingTarget ? Math.floor((r.raisedAmount / r.fundingTarget) * 100) : 0;
    const days = r.status === 'LIVE' && r.endDate ? Math.max(0, Math.ceil((new Date(r.endDate).getTime() - Date.now()) / 86400_000)) : null;
    const got = headlines[`${r.slug}:${postLang}`];
    const headline = got?.headline ?? '';
    // The raise's name in the post's language where it is translated (else as the founder wrote it).
    const title = got?.title || r.title;
    const num = (v: number) => new Intl.NumberFormat(localeOf(postLang), { maximumFractionDigits: 2 }).format(v);
    const deal = r.type === 'Royalty'
      ? tr('Investors receive {pct}% of its revenue, up to {cap}× what they put in.', { pct: num(r.profitShareOffered), cap: num(r.royaltyRepaymentCap) })
      : tr('Investors can own {pct}% of the company.', { pct: num(r.equityOffered) });
    const progress = r.raisedAmount > 0
      ? tr('{pct}% funded so far: {raised} of {target}.', { pct, raised: money(r.raisedAmount), target: money(r.fundingTarget) })
      : tr('Raising {target}.', { target: money(r.fundingTarget) });
    const min = r.minimumInvestmentAmount > 0 ? tr('Invest from {min}.', { min: money(r.minimumInvestmentAmount) }) : '';
    const left = days !== null ? (days <= 1 ? tr('Last day to invest.') : tr('{n} days left', { n: days }) + '.') : '';
    const risk = tr('Capital at risk. Read the risk warning before investing.');
    const facts = [deal, progress, min, left].filter(Boolean).join(' ');
    const para = (...xs: string[]) => xs.filter(Boolean).join('\n\n');

    const whatsapp = { label: 'WhatsApp', source: 'whatsapp', href: (text: string) => `https://wa.me/?text=${enc(text)}` };
    const sms = { label: tr('Text message'), source: 'sms', href: (text: string) => `sms:?&body=${enc(text)}` };
    // X takes 280 characters (a link counts as 23): it gets a short version of the post (opening line, deal, link, risk).
    const opener = investor ? tr("I've just backed {title} on 3JN Fund.", { title }) : tr("I'm raising money for {title} on 3JN Fund.", { title });
    const xText = (l: string) => {
      const look = `${investor ? tr('Take a look:') : tr('Take a look and invest here:')} ${l}`;
      const fits = (t: string) => t.replace(l, 'x'.repeat(23)).length <= 280;
      const full = para(`${opener} ${deal}`, look, risk);
      return fits(full) ? full : para(opener, look, risk);
    };
    const x = { label: 'X', source: 'x', href: (_: string, l: string) => `https://twitter.com/intent/tweet?text=${enc(xText(l))}` };
    const linkedin = { label: 'LinkedIn', source: 'linkedin', href: (_: string, l: string) => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(l)}` };
    const facebook = { label: 'Facebook', source: 'facebook', href: (_: string, l: string) => `https://www.facebook.com/sharer/sharer.php?u=${enc(l)}` };
    const telegram = { label: 'Telegram', source: 'telegram', href: (text: string, l: string) => `https://t.me/share/url?url=${enc(l)}&text=${enc(text.replace(l, '').trim())}` };
    const email = { label: tr('Email'), source: 'email', href: (text: string, _l: string, subject?: string) => `mailto:?subject=${enc(subject ?? title)}&body=${enc(text)}` };

    if (investor) {
      const nfa = tr('This is not financial advice: decide for yourself, and only invest what you can afford to lose.');
      const inv: Post[] = [
        {
          key: 'short',
          title: t('Short message'),
          hint: t('For WhatsApp, text messages, Telegram and X.'),
          text: (l) => para(tr("I've just backed {title} on 3JN Fund.", { title }) + (headline ? ` ${headline}` : ''), facts, `${tr('Take a look:')} ${l}`, risk),
          open: [whatsapp, sms, telegram, x],
        },
        {
          key: 'long',
          title: t('Longer post'),
          hint: t('For LinkedIn and Facebook. The buttons copy the post for you to paste, as these apps only take the link.'),
          text: (l) => para(
            tr("I've invested in {title} through 3JN Fund.", { title }),
            headline,
            facts,
            tr("Every raise on 3JN Fund is identity-checked and risk-rated before it opens, and if it doesn't reach its goal, every investor is refunded in full."),
            `${tr('See the plan, the terms and the risks here:')} ${l}`,
            nfa,
            risk,
          ),
          open: [linkedin, facebook],
        },
        {
          key: 'email',
          title: t('Email to people you know'),
          hint: t('A personal note to friends who might be interested.'),
          subject: tr('Have a look at {title}', { title }),
          text: (l) => para(
            tr('Hi,'),
            tr("I've just invested in {title} on 3JN Fund and thought you might like to see it.", { title }) + (headline ? ` ${headline}` : ''),
            facts,
            tr("If it doesn't reach its goal, everyone gets their money back in full."),
            `${tr('You can see everything, including the risks, here:')} ${l}`,
            nfa,
            risk,
          ),
          open: [email],
        },
      ];
      if (days !== null && days <= 10) {
        inv.push({
          key: 'final',
          title: t('Final days'),
          hint: t('Deadlines move people: share this in the last week.'),
          text: (l) => para(
            days <= 1 ? tr('Last day to back {title}.', { title }) : tr('Only {n} days left to back {title}.', { n: days, title }),
            [progress, min].filter(Boolean).join(' '),
            `${tr('Take a look:')} ${l}`,
            risk,
          ),
          open: [whatsapp, sms, linkedin, x],
        });
      }
      return inv;
    }

    const out: Post[] = [
      {
        key: 'short',
        title: t('Short message'),
        hint: t('For WhatsApp, text messages, Telegram and X.'),
        text: (l) => para(tr("I'm raising money for {title} on 3JN Fund.", { title }) + (headline ? ` ${headline}` : ''), facts, `${tr('Take a look and invest here:')} ${l}`, risk),
        open: [whatsapp, sms, telegram, x],
      },
      {
        key: 'long',
        title: t('Longer post'),
        hint: t('For LinkedIn and Facebook. The buttons copy the post for you to paste, as these apps only take the link.'),
        text: (l) => para(
          tr('Big news: {title} is now open for investment on 3JN Fund.', { title }),
          headline,
          facts,
          tr("Every raise on 3JN Fund is identity-checked and risk-rated before it opens, and if we don't reach our goal, every investor is refunded in full."),
          `${tr('See the plan, the terms and the risks here:')} ${l}`,
          tr('Please share this with anyone who might be interested.'),
          risk,
        ),
        open: [linkedin, facebook],
      },
      {
        key: 'email',
        title: t('Email to people you know'),
        hint: t('Personal messages to people who know you bring the first investors.'),
        subject: tr('Would you back {title}?', { title }),
        text: (l) => para(
          tr('Hi,'),
          tr('I wanted you to hear it from me first: {title} is raising money on 3JN Fund.', { title }) + (headline ? ` ${headline}` : ''),
          facts,
          tr("If we don't reach our goal, you get your money back in full."),
          `${tr('You can see everything, including the risks, here:')} ${l}`,
          tr('Thank you for your support.'),
          risk,
        ),
        open: [email],
      },
    ];
    if (r.raisedAmount > 0 && r.status === 'LIVE') {
      out.push({
        key: 'update',
        title: t('Progress update'),
        hint: t('Post one each time you pass a milestone.'),
        text: (l) => para(
          r.investorCount === 1
            ? tr('Update: {title} is {pct}% funded, thanks to its first investor.', { title, pct })
            : tr('Update: {title} is {pct}% funded, thanks to {n} investors.', { title, pct, n: r.investorCount }),
          left,
          `${tr('Help us get over the line:')} ${l}`,
          risk,
        ),
        open: [whatsapp, linkedin, facebook, x],
      });
    }
    if (days !== null && days <= 10) {
      out.push({
        key: 'final',
        title: t('Final days'),
        hint: t('Deadlines move people: share this in the last week.'),
        text: (l) => para(
          days <= 1 ? tr('Last day to invest in {title}.', { title }) : tr('Last {n} days to invest in {title}.', { n: days, title }),
          [progress, min].filter(Boolean).join(' '),
          `${tr('If you have been meaning to look, now is the time:')} ${l}`,
          risk,
        ),
        open: [whatsapp, sms, linkedin, x],
      });
    }
    return out;
  }, [postLang, r, t, headlines, investor]);

  /** LinkedIn and Facebook take only the link: copy the post first, so the founder can paste it in. */
  async function openApp(e: React.MouseEvent, linkOnly: boolean, text: string) {
    if (!linkOnly) return;
    try {
      await navigator.clipboard.writeText(text);
      setHint(t('Post copied: paste it into your post before sharing.'));
      setTimeout(() => setHint(null), 6000);
    } catch {
      // The app still opens with the link.
    }
    void e;
  }

  async function copy(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((c) => (c === key ? null : c)), 2000);
    } catch {
      window.prompt(t('Copy this text'), text);
    }
  }

  const channels = r.channels ?? [];

  return (
    <div className={`min-w-0 rounded-2xl border hairline bg-white/[0.02] p-4 sm:p-5 ${className ?? 'mt-6'}`}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 text-lg font-bold"><Megaphone size={18} className="text-[#d9c99f]" /> {investor ? t('Tell others about {title}', { title: r.title }) : t('Promote your raise')}</h4>
        <label className="flex items-center gap-2 text-sm text-[hsl(var(--lux-muted))]">
          {t('Write the posts in')}
          <select value={postLang} onChange={(e) => setPostLang(e.target.value as Lang)} className="rounded-lg bg-white/5 px-2 py-1.5 text-sm text-white ring-1 ring-white/10">
            {LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
        </label>
      </div>
      <p className="mt-2 text-sm text-[hsl(var(--lux-muted))]">
        {investor
          ? t('Know someone who might want to back it too? Pick a ready-made post. None of them mention how much you invested, and the raise page opens in each reader\'s own language.')
          : t('Every post has its own tagged link, so the figures below show which channel brings visitors and investors. Your raise page opens in each reader\'s own language.')}
      </p>

      {translating && <p className="mt-3 text-xs text-[hsl(var(--lux-muted))]">{t('Your headline is being translated into this language. It is added to the posts as soon as it is ready.')}</p>}
      {hint && <p role="status" className="mt-3 rounded-lg bg-[#0aac23]/15 px-3 py-2 text-sm text-[#53c556]">{hint}</p>}

      <div className="mt-5 grid min-w-0 gap-4 lg:grid-cols-2">
        {posts.map((p) => {
          const text = p.text(link(p.open[0]?.source ?? 'copy'));
          const copyText = p.text(link('copy'));
          return (
            <div key={p.key} className="panel flex min-w-0 flex-col p-4">
              <p className="font-bold">{p.title}</p>
              <p className="text-xs text-[hsl(var(--lux-muted))]">{p.hint}</p>
              {p.subject && <p className="mt-3 text-sm"><span className="text-[hsl(var(--lux-faint))]">{t('Subject')}:</span> {p.subject}</p>}
              <pre dir="auto" className="mt-3 max-h-56 flex-1 overflow-auto whitespace-pre-wrap [overflow-wrap:anywhere] rounded-xl bg-black/30 p-3 font-body text-sm leading-relaxed text-[hsl(var(--lux-text)/0.9)]">{text}</pre>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" onClick={() => copy(p.key, (p.subject ? `${p.subject}\n\n` : '') + copyText)} className="btn-ghost inline-flex !h-9 items-center gap-1.5 !px-3 !text-sm">
                  {copied === p.key ? <Check size={14} /> : <Copy size={14} />} {copied === p.key ? t('Copied') : t('Copy')}
                </button>
                {p.open.map((o) => {
                  const l = link(o.source);
                  return (
                    <a key={o.source} href={o.href(p.text(l), l, p.subject)} target="_blank" rel="noopener noreferrer" onClick={(e) => openApp(e, o.source === 'linkedin' || o.source === 'facebook', p.text(l))} className="btn-ghost inline-flex !h-9 items-center !px-3 !text-sm">
                      {o.label}
                    </a>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {investor && (
        <div className="panel mt-5 p-4">
          <p className="flex items-center gap-2 font-bold"><Lightbulb size={16} className="text-[#f2b84b]" /> {t('Sharing well')}</p>
          <ul className="mt-2 space-y-1.5 text-sm text-[hsl(var(--lux-muted))]">
            <li>• {t('Share with people you think would genuinely be interested.')}</li>
            <li>• {t('Never tell anyone they will make money: every investment can be lost.')}</li>
            <li>• {t('More investors help the raise reach its goal. If it falls short, everyone is refunded in full.')}</li>
          </ul>
        </div>
      )}

      {!investor && (
      <div className="mt-5 grid min-w-0 gap-4 lg:grid-cols-[auto_1fr]">
        <div className="panel flex flex-col items-center p-4 text-center">
          <p className="flex items-center gap-2 font-bold"><QrCode size={16} /> {t('QR code')}</p>
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={qr} alt={t('QR code that opens your raise')} width={160} height={160} className="mt-3 rounded-lg bg-white" />
          ) : (
            <div className="mt-3 h-40 w-40 animate-pulse rounded-lg bg-white/10" />
          )}
          <p className="mt-3 max-w-[14rem] text-xs text-[hsl(var(--lux-muted))]">{t('For flyers, posters, your shop counter, business cards and slides.')}</p>
          {qr && (
            <a href={qr} download={`${r.slug}-qr.png`} className="btn-ghost mt-3 inline-flex !h-9 items-center gap-1.5 !px-3 !text-sm">
              <Download size={14} /> {t('Download')}
            </a>
          )}
        </div>

        <div className="panel min-w-0 p-4">
          <p className="font-bold">{t('Where your visitors come from')}</p>
          {channels.length === 0 ? (
            <p className="mt-3 text-sm text-[hsl(var(--lux-muted))]">{t('Figures appear here as people open your share links.')}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="tnum w-full text-xs sm:text-sm">
                <thead>
                  <tr className="text-left text-xs text-[hsl(var(--lux-faint))]">
                    <th className="py-1.5 pr-2 font-semibold">{t('Channel')}</th>
                    <th className="py-1.5 pr-2 text-right font-semibold">{t('Visitors')}</th>
                    <th className="py-1.5 pr-2 text-right font-semibold">{t('Investors')}</th>
                    <th className="py-1.5 text-right font-semibold">{t('Raised')}</th>
                  </tr>
                </thead>
                <tbody>
                  {channels.map((c) => (
                    <tr key={c.source} className="border-t hairline">
                      <td className="py-2 pr-2">{t(SHARE_SOURCE_LABELS[c.source])}</td>
                      <td className="py-2 pr-2 text-right">{c.visits.toLocaleString()}</td>
                      <td className="py-2 pr-2 text-right">{c.investors}</td>
                      <td className="whitespace-nowrap py-2 text-right">{formatMoney(c.amount, r.currency, c.amount >= 100000)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="mt-5 flex items-center gap-2 font-bold"><Lightbulb size={16} className="text-[#f2b84b]" /> {t('What works')}</p>
          <ul className="mt-2 space-y-1.5 text-sm text-[hsl(var(--lux-muted))]">
            <li>• {t('Start with people who already know you: customers, family, friends and colleagues. Early backers give strangers confidence.')}</li>
            <li>• {t('Share an update each time you pass a milestone, such as 25%, 50% and 75%.')}</li>
            <li>• {t('Write to each community in its own language: the posts above come in six.')}</li>
            <li>• {t('Never promise returns, and keep the risk warning in every post.')}</li>
          </ul>
        </div>
      </div>
      )}
    </div>
  );
}
