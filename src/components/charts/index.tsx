'use client';

import { useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

/* Chart palette (validated for colour-vision deficiencies on the dark surface #0f1629). */
export const DEAL_COLORS: Record<string, string> = {
  Equity: 'var(--viz-1)',
  Royalty: 'var(--viz-2)',
  Hybrid: 'var(--viz-3)',
};

const SYMBOLS: Record<string, string> = { GBP: '£', USD: '$', EUR: '€', KES: 'KSh ', NGN: '₦', ZAR: 'R ', GHS: 'GH₵' };

/**
 * Formats money identically on the server and in every browser (built-in
 * compact notation differs between ICU versions, e.g. "£2.8m" vs "£2.8M",
 * which breaks hydration).
 */
export function formatMoney(amount: number, currency = 'GBP', compact = false) {
  const sym = SYMBOLS[currency] ?? `${currency} `;
  const sign = amount < 0 ? '-' : '';
  const a = Math.abs(amount);
  if (compact) {
    const units: [number, string][] = [[1e9, 'bn'], [1e6, 'm'], [1e3, 'k']];
    for (const [v, u] of units) {
      if (a >= v) {
        const n = a / v;
        const txt = (n >= 100 ? Math.round(n).toString() : (Math.round(n * 10) / 10).toString());
        return `${sign}${sym}${txt}${u}`;
      }
    }
  }
  const whole = Math.round(a).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}${sym}${whole}`;
}

/* -------------------------------------------------------------------------- */
/* Tooltip                                                                     */
/* -------------------------------------------------------------------------- */

function Tooltip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  return (
    <div
      role="tooltip"
      className="pointer-events-none absolute z-20 min-w-[9rem] -translate-x-1/2 -translate-y-[calc(100%+10px)] rounded-xl border border-white/10 bg-[#0b1122]/95 px-3 py-2 text-xs shadow-2xl backdrop-blur"
      style={{ left: x, top: y }}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Donut: part-to-whole for a few categories (max 3-4 slices).                 */
/* -------------------------------------------------------------------------- */

export function Donut({
  data,
  size = 168,
  thickness = 18,
  center,
  format = (v: number) => v.toLocaleString(),
  label,
}: {
  data: { key: string; label: string; value: number; color: string; note?: string }[];
  size?: number;
  thickness?: number;
  center?: ReactNode;
  format?: (v: number) => string;
  label: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  const gap = data.filter((d) => d.value > 0).length > 1 ? 3 : 0; // surface gap between segments
  let offset = 0;

  return (
    <div className="relative inline-block" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--viz-grid)" strokeWidth={thickness} />
        {data.map((d, i) => {
          const len = (d.value / total) * c;
          const seg = (
            <circle
              key={d.key}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={d.color}
              strokeWidth={hover === i ? thickness + 4 : thickness}
              strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
              strokeDashoffset={-offset}
              strokeLinecap="butt"
              className="cursor-pointer transition-[stroke-width] duration-200"
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            >
              <title>{`${d.label}: ${format(d.value)} (${Math.round((d.value / total) * 100)}%)`}</title>
            </circle>
          );
          offset += len;
          return d.value > 0 ? seg : null;
        })}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        {hover !== null ? (
          <>
            <span className="text-[0.7rem] font-semibold uppercase tracking-wider text-[hsl(var(--lux-muted))]">{data[hover].label}</span>
            <span className="tnum text-lg font-extrabold">{format(data[hover].value)}</span>
            <span className="text-xs text-[hsl(var(--lux-muted))]">{Math.round((data[hover].value / total) * 100)}%</span>
          </>
        ) : (
          center
        )}
      </div>
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; value?: string }[] }) {
  return (
    <ul className="space-y-2.5">
      {items.map((i) => (
        <li key={i.label} className="flex items-center justify-between gap-6 text-sm">
          <span className="flex items-center gap-2.5 text-[hsl(var(--lux-text)/0.85)]">
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: i.color }} aria-hidden />
            {i.label}
          </span>
          {i.value && <span className="tnum font-semibold">{i.value}</span>}
        </li>
      ))}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */
/* Horizontal bar list: magnitude across categories (one hue).                 */
/* -------------------------------------------------------------------------- */

export function BarList({
  data,
  color = 'var(--viz-1)',
  format = (v: number) => v.toLocaleString(),
  sub,
  onSelect,
  selected,
}: {
  data: { key: string; label: string; value: number; count?: number }[];
  color?: string;
  format?: (v: number) => string;
  sub?: (d: { count?: number }) => string;
  onSelect?: (key: string) => void;
  selected?: string;
}) {
  const [tip, setTip] = useState<{ i: number; x: number; y: number } | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="relative" onMouseLeave={() => setTip(null)}>
      <ul className="space-y-3">
        {data.map((d, i) => {
          const pct = (d.value / max) * 100;
          const Comp = onSelect ? 'button' : 'div';
          return (
            <li key={d.key}>
              <Comp
                {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(d.key), 'aria-pressed': selected === d.key } : {})}
                className={cn(
                  'group block w-full rounded-lg py-1 text-left',
                  onSelect && 'cursor-pointer',
                  selected && selected !== d.key && 'opacity-45'
                )}
                onMouseMove={(e: React.MouseEvent) => {
                  const host = (e.currentTarget as HTMLElement).closest('.relative')!.getBoundingClientRect();
                  setTip({ i, x: e.clientX - host.left, y: e.clientY - host.top });
                }}
              >
                <div className="mb-1.5 flex items-baseline justify-between gap-4 text-sm">
                  <span className="font-semibold text-[hsl(var(--lux-text)/0.9)]">{d.label}</span>
                  <span className="tnum font-bold">{format(d.value)}</span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-[var(--viz-grid)]">
                  <div
                    className="h-2.5 rounded-full transition-[width,filter] duration-700 group-hover:brightness-125"
                    style={{ width: `${Math.max(pct, 2)}%`, background: color }}
                  />
                </div>
              </Comp>
            </li>
          );
        })}
      </ul>
      {tip && data[tip.i] && (
        <Tooltip x={tip.x} y={tip.y}>
          <div className="font-semibold">{data[tip.i].label}</div>
          <div className="tnum mt-0.5 text-[hsl(var(--lux-muted))]">
            {format(data[tip.i].value)}
            {sub && ` · ${sub(data[tip.i])}`}
          </div>
        </Tooltip>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Progress ring and bar for funding status.                                   */
/* -------------------------------------------------------------------------- */

export function ProgressRing({ pct, color, size = 64, stroke = 6, children }: { pct: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="relative" style={{ width: size, height: size }} role="img" aria-label={`${Math.round(p)}% funded`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${(p / 100) * c} ${c}`}
          className="transition-[stroke-dasharray] duration-1000"
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">{children}</div>
    </div>
  );
}

export function ProgressBar({ pct, color }: { pct: number; color: string }) {
  const p = Math.max(0, Math.min(100, pct));
  return (
    <div className="h-2 w-full rounded-full bg-[var(--viz-grid)]" role="progressbar" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-2 rounded-full transition-[width] duration-1000" style={{ width: `${Math.max(p, 1.5)}%`, background: color }} />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Stat tile: a single headline number (not a chart).                          */
/* -------------------------------------------------------------------------- */

export function StatTile({ label, value, note, accent }: { label: string; value: ReactNode; note?: ReactNode; accent?: string }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border hairline bg-[hsl(var(--lux-ink-2))] p-5">
      {accent && <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: accent }} aria-hidden />}
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-[hsl(var(--lux-muted))]">{label}</p>
      <p className="tnum mt-2 text-3xl font-extrabold tracking-tight">{value}</p>
      {note && <p className="mt-1 text-xs text-[hsl(var(--lux-muted))]">{note}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Area line: one series over time, with crosshair + tooltip.                  */
/* -------------------------------------------------------------------------- */

export function AreaLine({
  points,
  color = 'var(--viz-1)',
  height = 180,
  format = (v: number) => v.toLocaleString('en-GB'),
  labelFor = (x: string) => x,
  target,
  targetLabel,
}: {
  points: { x: string; y: number }[];
  color?: string;
  height?: number;
  format?: (v: number) => string;
  labelFor?: (x: string) => string;
  target?: number;
  targetLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  if (points.length === 0) return <div className="flex items-center justify-center text-sm text-[hsl(var(--lux-muted))]" style={{ height }}>No activity yet.</div>;
  const W = 600;
  const H = height;
  const pad = 8;
  const max = Math.max(1, target ?? 0, ...points.map((p) => p.y)) * 1.08;
  const xs = (i: number) => (points.length === 1 ? W / 2 : pad + (i / (points.length - 1)) * (W - 2 * pad));
  const ys = (v: number) => H - pad - (v / max) * (H - 2 * pad);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${xs(i).toFixed(1)},${ys(p.y).toFixed(1)}`).join(' ');
  const area = `${line} L${xs(points.length - 1).toFixed(1)},${H - pad} L${xs(0).toFixed(1)},${H - pad} Z`;
  const gid = `g${Math.abs(color.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7)) % 1e6}`;

  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-label="Trend over time"
        onMouseMove={(e) => {
          const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const rel = ((e.clientX - r.left) / r.width) * W;
          let best = 0;
          points.forEach((_, i) => {
            if (Math.abs(xs(i) - rel) < Math.abs(xs(best) - rel)) best = i;
          });
          setHover(best);
        }}
      >
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.35" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map((f) => <line key={f} x1={pad} x2={W - pad} y1={pad + f * (H - 2 * pad)} y2={pad + f * (H - 2 * pad)} stroke="var(--viz-grid)" strokeWidth="1" />)}
        <line x1={pad} x2={W - pad} y1={H - pad} y2={H - pad} stroke="#3a4560" strokeWidth="1" />
        {target !== undefined && (
          <>
            <line x1={pad} x2={W - pad} y1={ys(target)} y2={ys(target)} stroke="#9aa6c4" strokeWidth="1.5" strokeDasharray="5 5" />
            {targetLabel && <text x={W - pad} y={ys(target) - 6} textAnchor="end" fontSize="11" fill="#9aa6c4">{targetLabel}</text>}
          </>
        )}
        <path d={area} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {hover !== null && (
          <>
            <line x1={xs(hover)} x2={xs(hover)} y1={pad} y2={H - pad} stroke="#9aa6c4" strokeWidth="1" />
            <circle cx={xs(hover)} cy={ys(points[hover].y)} r="5" fill={color} stroke="#0f1629" strokeWidth="2" />
          </>
        )}
        {points.length === 1 && <circle cx={xs(0)} cy={ys(points[0].y)} r="5" fill={color} />}
      </svg>
      {hover !== null && (
        <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-xl border border-white/10 bg-[#0b1122] px-3 py-2 text-xs shadow-xl" style={{ left: `${(xs(hover) / W) * 100}%` }}>
          <p className="text-[hsl(var(--lux-muted))]">{labelFor(points[hover].x)}</p>
          <p className="tnum font-bold">{format(points[hover].y)}</p>
        </div>
      )}
      <div className="mt-1 flex justify-between text-[0.7rem] text-[hsl(var(--lux-muted))]">
        <span>{labelFor(points[0].x)}</span>
        {points.length > 1 && <span>{labelFor(points[points.length - 1].x)}</span>}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Daily bars: one measure per day.                                            */
/* -------------------------------------------------------------------------- */

export function DailyBars({ data, color = 'var(--viz-1)', format = (v: number) => v.toLocaleString('en-GB'), height = 140 }: { data: { day: string; value: number }[]; color?: string; format?: (v: number) => string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const label = (d: string) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  return (
    <div className="relative" onMouseLeave={() => setHover(null)}>
      <div className="flex items-end gap-[3px] border-b border-[#3a4560]" style={{ height }}>
        {data.map((d, i) => (
          <div key={d.day} className="flex h-full flex-1 items-end" onMouseEnter={() => setHover(i)}>
            <div className="w-full rounded-t-[3px]" style={{ height: d.value ? `${Math.max(3, (d.value / max) * 100)}%` : 2, background: d.value ? color : 'var(--viz-grid)', filter: hover === i ? 'brightness(1.3)' : undefined }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[0.7rem] text-[hsl(var(--lux-muted))]">
        <span>{label(data[0]?.day ?? new Date().toISOString())}</span>
        <span>{label(data[data.length - 1]?.day ?? new Date().toISOString())}</span>
      </div>
      {hover !== null && data[hover] && (
        <div className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full rounded-xl border border-white/10 bg-[#0b1122] px-3 py-2 text-xs shadow-xl" style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}>
          <p className="text-[hsl(var(--lux-muted))]">{label(data[hover].day)}</p>
          <p className="tnum font-bold">{format(data[hover].value)}</p>
        </div>
      )}
    </div>
  );
}
