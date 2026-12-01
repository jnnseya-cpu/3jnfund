/** Shared option lists for creating and filtering projects. */
export const INVESTMENT_STAGES = ['Pre-seed', 'Seed', 'Early growth', 'Growth', 'Established'] as const;

export const DEAL_TYPES = [
  { value: 'Equity', label: 'Equity share', short: 'Equity', blurb: 'Buy shares and own part of the company. The founder always keeps at least 51%.' },
  { value: 'Royalty', label: 'Royalty / revenue share', short: 'Revenue share', blurb: 'Receive a share of revenue, paid regularly, until you are repaid an agreed multiple.' },
] as const;

export const dealTypeLabel = (t: string) => DEAL_TYPES.find((d) => d.value === t)?.label ?? t;

/**
 * Broad sectors used for filtering. Each keyword matches the start of a word in
 * the project category (so "ai" matches "AI-powered" but not "Retail").
 */
export const SECTOR_FILTERS = [
  { value: 'agri', label: 'Agriculture & food', match: ['agri', 'food', 'farm', 'aqua', 'beverage', 'coffee', 'fisher'] },
  { value: 'energy', label: 'Energy & climate', match: ['energy', 'solar', 'climate', 'renewable', 'wind', 'e-mobility'] },
  { value: 'property', label: 'Real estate', match: ['housing', 'real estate', 'property', 'construction'] },
  { value: 'tech', label: 'Technology', match: ['tech', 'ai', 'software', 'fintech', 'blockchain', 'digital', 'saas'] },
  { value: 'health', label: 'Health', match: ['health', 'medical', 'pharma', 'clinic'] },
  { value: 'industry', label: 'Manufacturing & logistics', match: ['manufactur', 'logistic', 'industrial', 'automotive', 'aviation', 'mining'] },
  { value: 'consumer', label: 'Retail & consumer', match: ['retail', 'consumer', 'fashion', 'brand', 'tourism', 'hospitality', 'arts'] },
] as const;

export function categoryMatches(category: string, keyword: string) {
  return new RegExp(`(^|[^a-z])${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(category);
}

/** Sectors a founder can choose when starting (master specification, section 16). */
export const SECTORS = [
  'Agriculture', 'Agritech', 'Food and beverage', 'Energy', 'Infrastructure', 'Construction', 'Real estate', 'Manufacturing',
  'Technology', 'Artificial intelligence', 'Fintech', 'Healthcare', 'Education', 'Transport', 'Logistics', 'E-commerce', 'Retail',
  'Tourism and hospitality', 'Media', 'Creative industries', 'Telecommunications', 'Environment', 'Water', 'Waste and recycling',
  'Mining', 'Professional services', 'Social enterprise', 'Biotech', 'Cybersecurity', 'Sports', 'Other',
] as const;
