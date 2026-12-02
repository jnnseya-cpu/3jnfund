import { describe, it, expect } from 'vitest';
import { Client, uniqueEmail, sentEmails } from './helpers';

const waitFor = async <T>(fn: () => T | undefined, ms = 5000): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) {
    const v = fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('timed out waiting for an email');
    await new Promise((r) => setTimeout(r, 100));
  }
};

async function signupWith(headers: Record<string, string>) {
  const c = new Client();
  const email = uniqueEmail('lang');
  const r = await c.req('POST', '/api/v1/auth/signup', { email, password: 'Secret-pass-1', name: 'Amani Mbuyi', role: 'INVESTOR', country: 'Kenya' }, headers);
  expect(r.status).toBe(201);
  return { c, email, user: r.data.user };
}

describe('emails and notices in the user’s language', () => {
  it('follows the device language at sign-up and sends French emails and notices', async () => {
    const { c, email, user } = await signupWith({ 'Accept-Language': 'fr-CD,fr;q=0.9,en;q=0.5' });
    expect(user.preferredLanguage).toBe('fr');
    const notes = await c.get('/api/v1/notifications');
    expect(notes.data.map((n: any) => n.title)).toContain('Bienvenue sur 3JN Fund');
    const welcome = await waitFor(() => sentEmails(email).find((m) => m.subject.startsWith('Bienvenue')));
    expect(welcome.text).toMatch(/^Bonjour Amani,/);
    expect(welcome.text).toContain('Ouvrir 3JN Fund');
    expect(welcome.html).toContain('lang="fr"');
    expect(welcome.html).toContain('Vous recevez cet e-mail');

    // Password reset email in French too.
    expect((await new Client().post('/api/v1/auth/forgot-password', { email })).status).toBe(200);
    const reset = await waitFor(() => sentEmails(email).find((m) => m.subject === 'Réinitialisez votre mot de passe 3JN Fund'));
    expect(reset.text).toMatch(/Quelqu’un a demandé à réinitialiser/);
    expect(reset.html).toContain('Choisir un nouveau mot de passe');
  });

  it('keeps English for English devices, and a saved choice wins over the device', async () => {
    const en = await signupWith({ 'Accept-Language': 'en-GB,en;q=0.9' });
    expect(en.user.preferredLanguage).toBe('en');
    expect((await en.c.get('/api/v1/notifications')).data.map((n: any) => n.title)).toContain('Welcome to 3JN Fund');

    const picked = await signupWith({ 'Accept-Language': 'fr-FR', Cookie: 'jn_lang=en' });
    expect(picked.user.preferredLanguage).toBe('en');
  });

  it('switches the account language with the picker (profile) and on sign-in from a device set to French', async () => {
    const { c, email } = await signupWith({ 'Accept-Language': 'en' });
    const r = await c.patch('/api/v1/user/profile', { preferredLanguage: 'fr' });
    expect(r.status).toBe(200);
    expect((await c.get('/api/v1/auth/me')).data.user.preferredLanguage).toBe('fr');
    expect((await c.patch('/api/v1/user/profile', { preferredLanguage: 'de' })).status).toBe(400);
    await c.patch('/api/v1/user/profile', { preferredLanguage: 'en' });

    const other = new Client();
    const login = await other.req('POST', '/api/v1/auth/login', { email, password: 'Secret-pass-1' }, { Cookie: 'jn_lang=fr' });
    expect(login.status).toBe(200);
    expect(login.data.user.preferredLanguage).toBe('fr');
  });

  it('sends Spanish and Arabic welcome notices and emails from the device language', async () => {
    const es = await signupWith({ 'Accept-Language': 'es-ES,es;q=0.9' });
    expect(es.user.preferredLanguage).toBe('es');
    expect((await es.c.get('/api/v1/notifications')).data.map((n: any) => n.title)).toContain('Bienvenido a 3JN Fund');
    const esMail = await waitFor(() => sentEmails(es.email).find((m) => m.subject.startsWith('Bienvenido')));
    expect(esMail.text).toMatch(/^Hola, Amani:/);
    expect(esMail.html).toContain('lang="es"');

    const ar = await signupWith({ 'Accept-Language': 'ar' });
    expect(ar.user.preferredLanguage).toBe('ar');
    expect((await ar.c.get('/api/v1/notifications')).data.map((n: any) => n.title)).toContain('مرحبًا بك في 3JN Fund');
    const arMail = await waitFor(() => sentEmails(ar.email).find((m) => m.subject.includes('3JN Fund') && m.text.startsWith('مرحبًا')));
    expect(arMail.html).toContain('dir="rtl"');
  });
});
