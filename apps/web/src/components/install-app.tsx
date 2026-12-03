'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useT } from '@/lib/i18n';
import { cn } from '@/lib/utils';

type PromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/*
 * The browser offers to install the app once, early, with a "beforeinstallprompt" event (Chrome, Edge, Samsung
 * Internet on Android and computers). It is kept here, from the moment this file loads, so the button can use it
 * later. Safari (iPhone, iPad, Mac) has no such event: there the button shows how to add the app by hand.
 */
let deferred: PromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e as PromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    installed = true;
    deferred = null;
    notify();
  });
}
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

function platform() {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|Edg|Firefox/i.test(ua)) return 'mac-safari';
  if (/Android/i.test(ua)) return 'android';
  return 'other';
}

const standalone = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);

/** "Install the app": hidden inside the installed app; otherwise installs it, or shows how on this device. */
export function InstallApp({ className, label = true }: { className?: string; label?: boolean }) {
  const t = useT();
  const prompt = useSyncExternalStore(subscribe, () => deferred, () => null);
  const done = useSyncExternalStore(subscribe, () => installed, () => false);
  const [ready, setReady] = useState(false);
  const [help, setHelp] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setReady(!standalone()), []);
  useEffect(() => {
    if (!help) return;
    const close = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setHelp(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [help]);

  if (!ready || done) return null;

  async function install() {
    if (prompt) {
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      deferred = null;
      if (outcome === 'accepted') installed = true;
      notify();
      return;
    }
    setHelp((h) => !h);
  }

  const os = platform();
  const steps =
    os === 'ios'
      ? [t('Tap the Share button {icon} at the bottom (or top) of Safari.', { icon: '⬆︎' }), t('Scroll down and tap "Add to Home Screen".'), t('Tap "Add". 3JN Fund now opens from your home screen like an app.')]
      : os === 'mac-safari'
        ? [t('In the Safari menu bar, choose File, then "Add to Dock".'), t('Click "Add". 3JN Fund now opens from your Dock like an app.')]
        : os === 'android'
          ? [t('Open your browser menu (⋮ at the top right).'), t('Tap "Install app" or "Add to Home screen".'), t('Confirm. 3JN Fund now opens from your home screen like an app.')]
          : [t('Look for the install icon at the right of the address bar, or open your browser menu.'), t('Choose "Install 3JN Fund" (or "Apps", then "Install this site as an app").'), t('If your browser has no install option, open this site in Chrome or Edge.')];

  return (
    <div ref={box} className={cn('relative inline-block', className)}>
      <button type="button" onClick={install} className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-[hsl(var(--lux-text)/0.8)] hover:bg-white/[0.06] hover:text-white" aria-expanded={help}>
        <Download size={16} aria-hidden />
        {label ? t('Install the app') : <span className="sr-only">{t('Install the app')}</span>}
      </button>
      {help && (
        <div role="dialog" aria-label={t('Install the app')} className="fixed inset-x-4 bottom-4 z-[60] rounded-2xl sm:absolute sm:inset-x-auto sm:bottom-auto sm:right-0 sm:mt-2 sm:w-72 bg-[hsl(var(--lux-ink))] p-4 text-sm shadow-2xl ring-1 ring-white/10">
          <div className="flex items-start justify-between gap-3">
            <p className="font-bold">{t('Install 3JN Fund on this device')}</p>
            <button type="button" onClick={() => setHelp(false)} aria-label={t('Close')} className="-mr-1 -mt-1 rounded-full p-1 hover:bg-white/10"><X size={15} /></button>
          </div>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-[hsl(var(--lux-text)/0.85)]">
            {steps.map((s) => <li key={s}>{s}</li>)}
          </ol>
          {os === 'ios' && <p className="mt-3 flex items-center gap-2 text-xs text-[hsl(var(--lux-muted))]"><Share size={13} aria-hidden /> {t('On iPhone this works from Safari.')}</p>}
        </div>
      )}
    </div>
  );
}
