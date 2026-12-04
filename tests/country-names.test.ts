import { describe, it, expect } from 'vitest';
import { localCountry } from '../packages/shared/src/country-names';

describe('country names in the reader’s language', () => {
  it('names a country the way readers of each language know it, and leaves anything else as written', () => {
    expect(localCountry('United Kingdom', 'pt')).toBe('Reino Unido');
    expect(localCountry('Congo, Democratic Republic of the', 'fr')).toMatch(/Congo/);
    expect(localCountry('Congo, Democratic Republic of the', 'fr')).not.toBe('Congo, Democratic Republic of the');
    expect(localCountry('United Kingdom', 'en')).toBe('United Kingdom');
    expect(localCountry('Kinshasa region', 'fr')).toBe('Kinshasa region');
  });
});
