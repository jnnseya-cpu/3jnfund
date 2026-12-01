/** Public marketplace figures, computed by the backend from live data and shown by the landing page. */
export type MarketplaceBucket = { key: string; label: string; raised: number; count: number };

export type MarketplaceStats = {
  byRisk: { key: 'LOWER' | 'MODERATE' | 'HIGH' | 'VERY_HIGH'; count: number }[];
  currency: string;
  totalRaised: number;
  totalTarget: number;
  liveCount: number;
  fundedCount: number;
  investorCount: number;
  countryCount: number;
  bySector: MarketplaceBucket[];
  byType: MarketplaceBucket[];
  byStage: MarketplaceBucket[];
};
