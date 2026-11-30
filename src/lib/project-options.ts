/** Shared option lists for creating and filtering projects. */
export const INVESTMENT_STAGES = ['Pre-seed', 'Seed', 'Early growth', 'Growth', 'Established'] as const;

export const DEAL_TYPES = [
  { value: 'Equity', label: 'Equity', blurb: 'Buy shares and own part of the company.' },
  { value: 'Royalty', label: 'Profit share', blurb: 'Receive a share of profits or revenue.' },
  { value: 'Hybrid', label: 'Hybrid', blurb: 'A mix of shares and profit share.' },
] as const;

export const dealTypeLabel = (t: string) => DEAL_TYPES.find((d) => d.value === t)?.label ?? t;

/** Broad sectors used for filtering; each maps to a keyword found in project categories. */
export const SECTOR_FILTERS = [
  { value: 'agri', label: 'Agriculture & food', match: ['agri', 'food', 'farm', 'aqua', 'beverage', 'coffee'] },
  { value: 'energy', label: 'Energy & climate', match: ['energy', 'solar', 'climate', 'renewable', 'wind', 'e-mobility'] },
  { value: 'property', label: 'Real estate', match: ['housing', 'real estate', 'property', 'construction'] },
  { value: 'tech', label: 'Technology', match: ['tech', 'ai', 'software', 'fintech', 'blockchain', 'digital'] },
  { value: 'health', label: 'Health', match: ['health', 'medical', 'pharma', 'clinic'] },
  { value: 'industry', label: 'Manufacturing & logistics', match: ['manufactur', 'logistic', 'industrial', 'automotive', 'aviation', 'mining'] },
  { value: 'consumer', label: 'Retail & consumer', match: ['retail', 'consumer', 'fashion', 'brand', 'tourism', 'hospitality', 'arts'] },
] as const;
