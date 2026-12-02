import { ImageResponse } from 'next/og';

export const alt = '3JN Fund: the worldwide equity and revenue-share crowdfunding platform';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

/** The picture shown when the site is shared on social media and messaging apps. */
export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: 72, background: 'linear-gradient(135deg,#080b17 0%,#0b1a2e 55%,#0a3d2a 100%)', color: '#f1efe8', fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18, fontSize: 34, fontWeight: 700 }}>
          <div style={{ display: 'flex', width: 54, height: 54, borderRadius: 27, border: '10px solid #d9c99f', borderRightColor: '#1f8a4c', borderBottomColor: '#1f8a4c' }} />
          3JN Fund
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', fontSize: 30, color: '#d9c99f', fontWeight: 600 }}>Worldwide crowdfunding platform</div>
          <div style={{ display: 'flex', fontSize: 84, fontWeight: 800, lineHeight: 1.02 }}>Back it early. Own it for real.</div>
          <div style={{ display: 'flex', fontSize: 32, color: '#c3c7d2' }}>Real shares or a share of revenue in vetted, AI risk-rated businesses.</div>
        </div>
        <div style={{ display: 'flex', gap: 28, fontSize: 26, color: '#a9adb8' }}>
          <span>Equity</span>
          <span>·</span>
          <span>Revenue share</span>
          <span>·</span>
          <span>Full refund if a raise falls short</span>
        </div>
      </div>
    ),
    size
  );
}
