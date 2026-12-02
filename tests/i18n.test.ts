import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pickLang } from '@3jn/shared/i18n';
import { translate } from '../apps/web/src/i18n/translate';
import { fr } from '../apps/web/src/i18n/fr';

describe('language', () => {
  it('follows the device language, French or English', () => {
    expect(pickLang('fr-CD,fr;q=0.9,en;q=0.8')).toBe('fr');
    expect(pickLang('en-US,en;q=0.9,fr;q=0.5')).toBe('en');
    expect(pickLang('ln-CD,fr;q=0.7')).toBe('fr'); // Lingala first, French understood
    expect(pickLang('sw,de;q=0.5')).toBe('en'); // nothing supported: English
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

  it('has a French translation for every text the screens pass to t()', () => {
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
        if (!(key in fr)) missing.add(`${path.relative(root, f)}: ${key}`);
      }
    }
    expect([...missing]).toEqual([]);
  });
});
