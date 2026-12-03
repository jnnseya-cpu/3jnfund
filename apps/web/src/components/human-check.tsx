'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api-client';
import { useI18n } from '@/lib/i18n';

type Provider = 'turnstile' | 'recaptcha' | 'hcaptcha';
type Widget = {
  render: (el: HTMLElement, opts: Record<string, unknown>) => string | number;
  reset: (id?: string | number) => void;
};

const SCRIPTS: Record<Provider, string> = {
  turnstile: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit',
  recaptcha: 'https://www.google.com/recaptcha/api.js?render=explicit',
  hcaptcha: 'https://js.hcaptcha.com/1/api.js?render=explicit',
};

function api(p: Provider): Widget | undefined {
  const w = window as unknown as Record<string, Widget | undefined>;
  return p === 'turnstile' ? w.turnstile : p === 'recaptcha' ? w.grecaptcha : w.hcaptcha;
}

const loading: Partial<Record<Provider, Promise<void>>> = {};
function loadScript(p: Provider) {
  if (api(p)?.render) return Promise.resolve();
  loading[p] ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPTS[p];
    s.async = true;
    s.defer = true;
    s.onload = () => {
      // reCAPTCHA finishes setting itself up after its script loads.
      const wait = () => (api(p)?.render ? resolve() : setTimeout(wait, 50));
      wait();
    };
    s.onerror = () => {
      delete loading[p];
      reject(new Error('Could not load the check'));
    };
    document.head.appendChild(s);
  });
  return loading[p]!;
}

/**
 * The "I am human" check for sign-up, sign-in and password reset. Shows the widget the server is set up with
 * (Cloudflare Turnstile, Google reCAPTCHA or hCaptcha); when none is set up it shows nothing and `ready` is true.
 * Call `reset()` after a failed submission: each answer can be used once.
 */
export function useHumanCheck() {
  const { lang } = useI18n();
  const [config, setConfig] = useState<{ provider: Provider | null; siteKey: string | null } | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | number | null>(null);

  useEffect(() => {
    apiRequest<{ provider: Provider | null; siteKey: string | null }>('/auth/human-check')
      .then(setConfig)
      .catch(() => setConfig({ provider: null, siteKey: null }));
  }, []);

  useEffect(() => {
    const p = config?.provider;
    if (!p || !config?.siteKey || !box.current || widgetId.current !== null) return;
    let cancelled = false;
    loadScript(p)
      .then(() => {
        if (cancelled || !box.current || widgetId.current !== null) return;
        widgetId.current = api(p)!.render(box.current, {
          sitekey: config.siteKey,
          theme: 'dark',
          ...(p === 'turnstile' ? { language: lang } : { hl: lang }),
          callback: (t: string) => setToken(t),
          'expired-callback': () => setToken(null),
          'error-callback': () => setToken(null),
        });
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [config, lang]);

  const reset = useCallback(() => {
    setToken(null);
    const p = config?.provider;
    if (p && widgetId.current !== null) api(p)?.reset(widgetId.current);
  }, [config]);

  const required = Boolean(config?.provider && config.siteKey);
  return {
    /** True once the check is passed, or when no check is set up. */
    ready: config !== null && (!required || Boolean(token)),
    token: token ?? undefined,
    reset,
    element: required ? <HumanCheckBox boxRef={box} failed={failed} /> : null,
  };
}

function HumanCheckBox({ boxRef, failed }: { boxRef: React.RefObject<HTMLDivElement>; failed: boolean }) {
  const { t } = useI18n();
  return (
    <div>
      <div ref={boxRef} className="min-h-[65px]" />
      {failed && <p role="alert" className="mt-2 text-xs text-[hsl(var(--lux-danger))]">{t('The "I am human" check could not load. Check your connection, turn off any blocker for this site, and reload the page.')}</p>}
    </div>
  );
}
