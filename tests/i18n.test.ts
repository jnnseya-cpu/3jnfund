import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pickLang } from '@3jn/shared/i18n';
import { translate } from '../apps/web/src/i18n/translate';
import { fr } from '../apps/web/src/i18n/fr';
import { es } from '../apps/web/src/i18n/es';
import { pt } from '../apps/web/src/i18n/pt';
import { sw } from '../apps/web/src/i18n/sw';
import { ar } from '../apps/web/src/i18n/ar';

const DICTS = { fr, es, pt, sw, ar };

describe('language', () => {
  it('uses English by default and the device language when we speak it', () => {
    expect(pickLang('fr-CD,fr;q=0.9,en;q=0.8')).toBe('fr');
    expect(pickLang('en-US,en;q=0.9,fr;q=0.5')).toBe('en');
    expect(pickLang('ln-CD,fr;q=0.7')).toBe('fr'); // Lingala first, French understood
    expect(pickLang('sw-KE,sw;q=0.9')).toBe('sw');
    expect(pickLang('pt-AO')).toBe('pt');
    expect(pickLang('es-419,es;q=0.9')).toBe('es');
    expect(pickLang('ar-EG')).toBe('ar');
    expect(pickLang('de-DE,ja;q=0.5')).toBe('en'); // nothing supported: English
    expect(pickLang('en;q=0.2,fr;q=0.8')).toBe('fr'); // weights count
    expect(pickLang(['fr-FR', 'en'])).toBe('fr');
    expect(pickLang(null)).toBe('en');
  });

  it('translates, fills placeholders and falls back to English', () => {
    expect(translate('fr', 'Sign in')).toBe('Se connecter');
    expect(translate('fr', '{n} days left', { n: 3 })).toBe('Encore 3 jours');
    expect(translate('fr', 'Not in the dictionary')).toBe('Not in the dictionary');
    expect(translate('en', '{n} days left', { n: 3 })).toBe('3 days left');
  });

  it('has a translation in every language for every text the screens pass to t()', () => {
    const root = path.join(__dirname, '../apps/web/src');
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((f) => (statSync(path.join(d, f)).isDirectory() ? walk(path.join(d, f)) : /\.tsx?$/.test(f) && files.push(path.join(d, f))));
    walk(root);
    const missing = new Set<string>();
    const re = /\bt\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;
    for (const f of files) {
      if (f.includes(`${path.sep}i18n${path.sep}`)) continue;
      for (const m of readFileSync(f, 'utf8').matchAll(re)) {
        const key = m[2].replace(/\\'/g, "'");
        for (const [lang, dict] of Object.entries(DICTS)) if (!(key in dict)) missing.add(`${lang} ${path.relative(root, f)}: ${key}`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
