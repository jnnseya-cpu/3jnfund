import { ImageResponse } from 'next/og';
import { backendGet } from '@/lib/backend';
import type { Project } from '@3jn/shared/types';

export const alt = 'Investment opportunity on 3JN Fund';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const RISK: Record<string, [string, string]> = {
  LOWER: ['Lower risk', '#3fae6c'],
  MODERATE: ['Moderate risk', '#d9c99f'],
  HIGH: ['High risk', '#e9a23b'],
  VERY_HIGH: ['Very high risk', '#eb6263'],
};
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

/** Live share picture for a raise: name, deal type, progress, AI risk level and minimum investment. */
export default async function ProjectImage({ params }: { params: Promise<{ slug: string }> }) {
  const p = await backendGet<Project>(`/v1/projects/${encodeURIComponent((await params).slug)}`).catch(() => null);
  const pct = p?.fundingTarget ? Math.min(100, Math.round((p.raisedAmount / p.fundingTarget) * 100)) : 0;
  const risk = p?.risk ? RISK[p.risk.level] : null;
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 64, background: 'linear-gradient(135deg,#080b17 0%,#0b1a2e 60%,#0a3d2a 100%)', color: '#f1efe8', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 28 }}>
          <div style={{ display: 'flex', fontWeight: 700 }}>3JN Fund</div>
          <div style={{ display: 'flex', color: '#d9c99f', fontWeight: 600 }}>{p?.type === 'Royalty' ? 'Revenue-share crowdfunding' : 'Equity crowdfunding'}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div style={{ display: 'flex', fontSize: 72, fontWeight: 800, lineHeight: 1.04 }}>{(p?.title ?? 'Investment opportunity').slice(0, 60)}</div>
          <div style={{ display: 'flex', fontSize: 30, color: '#c3c7d2' }}>{p ? [p.category, p.location].filter(Boolean).join(' · ') : '3JN Fund'}</div>
        </div>
        {p ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <div style={{ display: 'flex', height: 18, borderRadius: 9, background: 'rgba(255,255,255,0.12)' }}>
              <div style={{ display: 'flex', width: `${Math.max(2, pct)}%`, height: 18, borderRadius: 9, background: 'linear-gradient(90deg,#d9c99f,#3fae6c)' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 30 }}>
              <span style={{ display: 'flex' }}>{`${usd(p.raisedAmount)} raised of ${usd(p.fundingTarget)} (${pct}%)`}</span>
              <span style={{ display: 'flex', gap: 24 }}>
                {risk ? <span style={{ display: 'flex', color: risk[1], fontWeight: 700 }}>{risk[0]}</span> : null}
                {p.minimumInvestmentAmount ? <span style={{ display: 'flex' }}>{`From ${usd(p.minimumInvestmentAmount)}`}</span> : null}
              </span>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', fontSize: 30 }}>Worldwide crowdfunding platform</div>
        )}
      </div>
    ),
    size
  );
}
