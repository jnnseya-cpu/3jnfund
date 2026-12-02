'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { CHANNEL_LABELS, type Channel, type NotificationPrefs } from '@3jn/shared/comms';
import { apiRequest } from '@/lib/api-client';

type Data = { prefs: NotificationPrefs; channels: Channel[]; optInChannels: Channel[]; categories: { name: string; channels: Channel[]; mandatory: string[] }[]; hasPhone: boolean };

/** Per-topic channel choices. In-app notices are always on; mandatory notices always reach you. */
export function NotificationPreferences() {
  const [data, setData] = useState<Data | null>(null);
  const [prefs, setPrefs] = useState<NotificationPrefs>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<Data>('/user/notifications')
      .then((d) => {
        setData(d);
        setPrefs(d.prefs ?? {});
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load.'));
  }, []);

  const isOn = (cat: string, ch: Channel) => {
    const v = prefs[cat]?.[ch];
    return data?.optInChannels.includes(ch) ? v === true : v !== false;
  };
  const toggle = (cat: string, ch: Channel) => {
    setSaved(false);
    setPrefs((p) => ({ ...p, [cat]: { ...p[cat], [ch]: !isOn(cat, ch) } }));
  };

  async function save() {
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/user/notifications', { method: 'PUT', body: { prefs } });
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  if (error && !data) return <p className="text-sm text-[#ff8a8a]">{error}</p>;
  if (!data) return <Loader2 className="animate-spin" />;

  return (
    <div className="space-y-5">
      <p className="text-sm text-[hsl(var(--lux-muted))]">
        Choose how we reach you for each topic. Notices on the site are always on. Security, money and compliance notices marked <strong>always sent</strong> reach you whatever you choose here. WhatsApp is off until you turn it on.
        {!data.hasPhone && <> SMS and WhatsApp need a phone number in international format (+...) on your <Link href="/dashboard/account" className="underline">profile</Link>.</>}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[520px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider opacity-60">
              <th className="py-2 pr-3">Topic</th>
              {data.channels.map((ch) => <th key={ch} className="px-2 py-2 text-center">{CHANNEL_LABELS[ch]}</th>)}
            </tr>
          </thead>
          <tbody>
            {data.categories.map((c) => (
              <tr key={c.name} className="border-t border-white/10">
                <td className="py-3 pr-3">
                  <p className="font-semibold">{c.name}</p>
                  {c.mandatory.length > 0 && <p className="text-xs opacity-60">Always sent: {c.mandatory.join(', ')}</p>}
                </td>
                {data.channels.map((ch) => (
                  <td key={ch} className="px-2 py-3 text-center">
                    {c.channels.includes(ch) ? (
                      <input type="checkbox" aria-label={`${c.name}: ${CHANNEL_LABELS[ch]}`} checked={isOn(c.name, ch)} onChange={() => toggle(c.name, ch)} className="h-4 w-4" />
                    ) : (
                      <span className="opacity-30">—</span>
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {error && <p className="text-sm text-[#ff8a8a]">{error}</p>}
      <button type="button" onClick={save} disabled={saving} className="btn-gold !h-10">
        {saving ? <Loader2 size={16} className="animate-spin" /> : saved ? 'Saved' : 'Save preferences'}
      </button>
    </div>
  );
}
