export type PriceTierKey =
  | 'Pulsuz ($0)'
  | 'Büdcə ($0.01–$9.99)'
  | 'İndi Standart ($10–$19.99)'
  | 'Orta / AA ($20–$39.99)'
  | 'Premium / AAA ($40+)';

export interface SteamGameRecord {
  app_id: string;
  name: string;
  release_date: string;
  release_year: number;
  release_month: number;
  price: number;
  initial_price: number;
  discount_pct: number;
  estimated_owners_mid: number;
  estimated_owners_label: string;
  peak_ccu: number;
  positive: number;
  negative: number;
  total_reviews: number;
  positive_rate_pct: number;
  recommendations: number;
  avg_playtime_min: number;
  avg_playtime_hrs: number;
  median_playtime_min: number;
  metacritic_score: number;
  windows: boolean;
  mac: boolean;
  linux: boolean;
  platformCount: number;
  genres: string[];
  tags: string[];
  developers: string;
  publishers: string;
  uses_ai: boolean;
  has_price_history: boolean;
  is_indie: boolean;
  price_tier: PriceTierKey;
  releaseYearMonth: string;
  sentiment_label: 'Çox Müsbət' | 'Müsbət' | 'Qarışıq' | 'Mənfi';
}

export interface CompactHistoryPoint {
  ym: string;
  b: number;
  l: number;
  d: number;
  ds: number;
  rc: number;
  tr: number;
}

export type HistoryByAppMap = Record<string, CompactHistoryPoint[]>;

export interface SteamMacroAudit {
  totalCatalogGames: number;
  reviewed10PlusGames: number;
  paidGames: number;
  freeGames: number;
  indieGames: number;
  usesAiGames: number;
  modern2021Plus: number;
  modern2021Under50Reviews: number;
  releasesByYear: Record<string, number>;
}

export interface PrecomputedPriceTier {
  tier: PriceTierKey;
  short: string;
  count: number;
  pct: number;
  medPositivePct: number;
  medReviews: number;
  medPlaytimeHrs: number;
}

export interface PrecomputedGenreSummary {
  genre: string;
  count: number;
  sharePct: number;
  medPrice: number;
  medPositive: number;
  medReviews: number;
  aiPct: number;
}

export interface PrecomputedTagSummary {
  tag: string;
  count: number;
  pct: number;
  medPrice: number;
  medPositive: number;
  recent2024Plus: number;
}

export interface SegmentSummary {
  count: number;
  sharePct: number;
  medPrice: number;
  medPos: number;
  medRev: number;
}

export interface MonthlySeriesPoint {
  ym: string;
  year: string;
  shortLabel: string;
  fullLabel: string;
  trackedGames: number;
  discountedCount: number;
  onSaleSharePct: number;
  avgDiscountPct: number;
  avgReviewChangePct: number;
}

export interface SeasonalMatrixRow {
  tier: PriceTierKey;
  label: string;
  cells: Array<{
    ym: string;
    label: string;
    onSaleCount: number;
    share: number;
    avgDisc: number;
  }>;
}

export interface CohortSliceStats {
  count: number;
  paidCount: number;
  medPrice: number;
  p25Price: number;
  p75Price: number;
  p90Price: number;
  medPos: number;
}

export interface CohortHistoryProfile {
  trackedGames: number;
  historyRows: number;
  onSaleSharePct: number;
  medianBasePrice: number;
  p75BasePrice: number;
  studioMedBasePrice?: number;
  medianLowestPrice: number;
  medianDiscountPct: number;
  discountP25: number;
  discountP75: number;
  avgRevLiftSale: number;
  avgRevLiftFull: number;
}

export interface TagCountItem {
  tag: string;
  count: number;
}

export interface TripletCohortStats {
  n: number;
  med: number;
  p25: number;
  p75: number;
  pos: number;
  medRev: number;
  recentShare: number;
  histGames: number;
  histRows: number;
  histBase: number;
  histDisc: number;
  histDiscP25: number;
  histDiscP75: number;
}

export interface CalendarMonthHistory {
  month: number;
  shortAz: string;
  nameAz: string;
  totalObs: number;
  onSaleSharePct: number;
  avgDiscountPct: number;
  medianDiscountPct: number;
  avgRevLiftSale: number;
  avgRevLiftFull: number;
}

export interface CopilotCohortPrecomputed {
  sampleSize: number;
  matchScopeLabel: string;
  baseRecPrice: number;
  p25Price: number;
  p75Price: number;
  recommendedTier: PriceTierKey;
  expectedPositivePct: number;
  medianPeerReviews: number;
  recentShare: number;
  tierCurve: Array<{
    tier: PriceTierKey;
    shortLabel: string;
    count: number;
    medianReviews: number;
    medianPositivePct: number;
    score: number;
  }>;
  byPublisherModel: {
    indie: CohortSliceStats;
    studio: CohortSliceStats;
  };
  byPlaytime: {
    short: CohortSliceStats;
    medium: CohortSliceStats;
    long: CohortSliceStats;
    epic: CohortSliceStats;
  };
  byPubPlay: {
    indie_short: CohortSliceStats;
    indie_medium: CohortSliceStats;
    indie_long: CohortSliceStats;
    indie_epic: CohortSliceStats;
    studio_short: CohortSliceStats;
    studio_medium: CohortSliceStats;
    studio_long: CohortSliceStats;
    studio_epic: CohortSliceStats;
  };
  byReleaseStage: {
    earlyAccess: CohortSliceStats;
    full: CohortSliceStats;
  };
  byPlatform: {
    singleOs: CohortSliceStats;
    multiOs: CohortSliceStats;
  };
  f2p: {
    count: number;
    medPos: number;
    medRev: number;
  };
  aiDeltaPosPct: number;
  history: CohortHistoryProfile;
  benchmarkIds: string[];
}

export interface SteamPrecomputedBundle {
  generatedAt: string;
  macro: SteamMacroAudit;
  fullStats: {
    medianPaidPrice: number;
    meanPaidPrice: number;
    p25PaidPrice: number;
    p75PaidPrice: number;
    medianPositiveRatePct: number;
  };
  priceTiers: PrecomputedPriceTier[];
  genresSummary: PrecomputedGenreSummary[];
  tagsSummary: PrecomputedTagSummary[];
  segments: {
    windowsOnly: SegmentSummary;
    multiOs: SegmentSummary;
    usesAi: SegmentSummary;
    nonAi: SegmentSummary;
    indie: SegmentSummary;
    studio: SegmentSummary;
  };
  historyStats: {
    totalRows: number;
    uniqueGames: number;
    discountedSharePct: number;
    avgDiscountPct: number;
    medianDiscountPct: number;
    avgRevOnSale: number;
    avgRevFullPrice: number;
  };
  historyCalendar: CalendarMonthHistory[];
  tierHistory: Record<PriceTierKey, CohortHistoryProfile>;
  monthlySeries: MonthlySeriesPoint[];
  seasonalMatrix: SeasonalMatrixRow[];
  spotlightGames: Array<{
    game: SteamGameRecord;
    series: number[];
  }>;
  copilotMeta: {
    topGenres: string[];
    topTags: string[];
    tagsByGenre: Record<string, TagCountItem[]>;
    secondaryTagsByKey: Record<string, TagCountItem[]>;
  };
  copilotCohorts: Record<string, CopilotCohortPrecomputed>;
  tripletCohorts: Record<string, TripletCohortStats>;
}

export interface SteamFilterState {
  yearFrom: number;
  yearTo: number;
  genres: string[];
  tags: string[];
  priceTiers: PriceTierKey[];
  platform: 'all' | 'multi' | 'mac' | 'linux';
  indieFilter: 'all' | 'indie' | 'studio';
  aiFilter: 'all' | 'ai' | 'non-ai';
  search: string;
}

export type PageId = 'overview' | 'pricing' | 'genres-tags';
