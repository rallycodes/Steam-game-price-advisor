import type {
  CalendarMonthHistory,
  CohortHistoryProfile,
  CohortSliceStats,
  CopilotCohortPrecomputed,
  PriceTierKey,
  SteamGameRecord,
  SteamPrecomputedBundle,
  TagCountItem,
} from '../types/steam';
import { getMonthFull, getMonthShort, tGenre, tTag, tTier, type Lang } from './steamLocale';

export interface CopilotInput {
  genre: string;
  primaryTag: string;
  secondaryTag: string;
  playtimeHours: number;
  targetMonth: number;
  isIndie: boolean;
  releaseStage: 'full' | 'early_access';
  multiOs: boolean;
  pricingStrategy: 'margin' | 'balanced' | 'volume';
  usesAi: boolean;
}

export interface LocalizedCalendarMonth extends CalendarMonthHistory {
  displayShort: string;
  displayFull: string;
}

export interface PublisherPriceResult {
  sampleSize: number;
  confidenceLabel: string;
  matchScopeLabel: string;
  historySourceLabel: string;
  recommendedPrice: number;
  recommendedTier: PriceTierKey;
  recommendedTierLabel: string;
  priceBandLow: number;
  priceBandHigh: number;
  netSalePrice: number;
  publisherNetLaunch: number;
  publisherNetOnSale: number;
  expectedPositivePct: number;
  medianPeerReviews: number;
  saturationScore: number;
  saturationLabel: string;
  launchDiscountPct: number;
  seasonalDiscountPct: number;
  targetMonthSaleSharePct: number;
  targetMonthIsCrowded: boolean;
  bestLaunchMonths: string;
  bestSaleMonths: string;
  timingRecommendation: string;
  tierCurve: CopilotCohortPrecomputed['tierCurve'];
  calendarMonths: LocalizedCalendarMonth[];
  benchmarks: SteamGameRecord[];
}

const STEAM_PRICE_POINTS = [
  2.99, 3.99, 4.99, 5.99, 7.99, 9.99, 12.99, 14.99, 17.99, 19.99, 24.99, 29.99, 34.99, 39.99,
  44.99, 49.99, 59.99, 69.99, 79.99, 89.99, 99.99,
];

function snapToSteamPrice(raw: number): number {
  const clamped = Math.min(99.99, Math.max(2.99, raw));
  let best = STEAM_PRICE_POINTS[0];
  let bestDist = Infinity;
  for (const pt of STEAM_PRICE_POINTS) {
    const d = Math.abs(pt - clamped);
    if (d < bestDist) {
      bestDist = d;
      best = pt;
    }
  }
  return best;
}

function getTierFromPrice(price: number): PriceTierKey {
  if (price <= 0) return 'Pulsuz ($0)';
  if (price < 10) return 'Büdcə ($0.01–$9.99)';
  if (price < 20) return 'İndi Standart ($10–$19.99)';
  if (price < 40) return 'Orta / AA ($20–$39.99)';
  return 'Premium / AAA ($40+)';
}

function weightedBlend(base: number, sliceVal: number, sliceCount: number, prior = 24): number {
  if (sliceCount <= 0 || sliceVal <= 0) return base;
  const w = sliceCount / (sliceCount + prior);
  return base * (1 - w) + sliceVal * w;
}

function pickReliableSlice(
  primary: CohortSliceStats | undefined,
  fallback: CohortSliceStats | undefined,
  minPaid = 8
): CohortSliceStats {
  const safeFallback: CohortSliceStats = fallback ?? {
    count: 0,
    paidCount: 0,
    medPrice: 0,
    p25Price: 0,
    p75Price: 0,
    p90Price: 0,
    medPos: 0,
  };
  if (!primary || primary.paidCount <= 0) return safeFallback;
  if (primary.paidCount >= 24 || safeFallback.paidCount <= 0) {
    return primary.paidCount >= minPaid || safeFallback.paidCount < minPaid ? primary : safeFallback;
  }
  // Smooth empirical shrinkage toward parent cohort when sub-slice sample is small (e.g. niche Studio Epic)
  const w = primary.paidCount / (primary.paidCount + 10);
  const blend = (a: number, b: number) => (b > 0 ? b * (1 - w) + a * w : a);
  return {
    count: Math.round(blend(primary.count, safeFallback.count)),
    paidCount: primary.paidCount,
    medPrice: Number(blend(primary.medPrice, safeFallback.medPrice).toFixed(2)),
    p25Price: Number(blend(primary.p25Price, safeFallback.p25Price).toFixed(2)),
    p75Price: Number(blend(primary.p75Price, safeFallback.p75Price).toFixed(2)),
    p90Price: Number(
      blend(primary.p90Price || primary.p75Price, safeFallback.p90Price || safeFallback.p75Price).toFixed(2)
    ),
    medPos: Number(blend(primary.medPos, safeFallback.medPos).toFixed(1)),
  };
}

function roundToNearestFive(pct: number, min = 15, max = 75): number {
  return Math.min(max, Math.max(min, Math.round(pct / 5) * 5));
}

function interpolateJointPubPlaySlice(
  cohort: CopilotCohortPrecomputed,
  genreCohort: CopilotCohortPrecomputed,
  isIndie: boolean,
  hours: number
): CohortSliceStats {
  const prefix = isIndie ? 'indie' : 'studio';
  const resolveBucket = (tier: 'short' | 'medium' | 'long' | 'epic'): CohortSliceStats => {
    const key = `${prefix}_${tier}` as keyof CopilotCohortPrecomputed['byPubPlay'];
    const marginFallback = pickReliableSlice(cohort.byPlaytime[tier], genreCohort.byPlaytime[tier], 5);
    const genreJoint = pickReliableSlice(genreCohort.byPubPlay?.[key], marginFallback, 5);
    return pickReliableSlice(cohort.byPubPlay?.[key], genreJoint, 5);
  };

  const sShort = resolveBucket('short');
  const sMed = resolveBucket('medium');
  const sLong = resolveBucket('long');
  const sEpic = resolveBucket('epic');

  const buildMonotonic = (getter: (s: CohortSliceStats) => number) => {
    const v1 = getter(sShort) || getter(sMed) || getter(sLong) || getter(sEpic);
    const v2 = Math.max(v1, getter(sMed) || v1);
    const v3 = Math.max(v2, getter(sLong) || v2);
    const v4 = Math.max(v3, getter(sEpic) || v3);
    return [v1, v2, v3, v4];
  };

  const [p25_1, p25_2, p25_3, p25_4] = buildMonotonic((s) => s.p25Price);
  const [med_1, med_2, med_3, med_4] = buildMonotonic((s) => s.medPrice);
  const [p75_1, p75_2, p75_3, p75_4] = buildMonotonic((s) => s.p75Price);
  const [p90_1, p90_2, p90_3, p90_4] = buildMonotonic((s) => s.p90Price || s.p75Price);

  // Enforce quartile ordering at every playtime anchor (p25 <= med <= p75 <= p90)
  const makeAnchor = (
    h: number,
    slice: CohortSliceStats,
    rawP25: number,
    rawMed: number,
    rawP75: number,
    rawP90: number
  ) => {
    const p25 = rawP25;
    const med = Math.max(p25, rawMed);
    const p75 = Math.max(med, rawP75);
    const p90 = Math.max(p75, rawP90);
    return { h, slice, p25, med, p75, p90 };
  };

  const anchors = [
    makeAnchor(3, sShort, p25_1, med_1, p75_1, p90_1),
    makeAnchor(12, sMed, p25_2, med_2, p75_2, p90_2),
    makeAnchor(35, sLong, p25_3, med_3, p75_3, p90_3),
    makeAnchor(70, sEpic, p25_4, med_4, p75_4, p90_4),
  ];

  const clamped = Math.min(80, Math.max(2, hours));
  let lo = anchors[0];
  let hi = anchors[anchors.length - 1];
  for (let i = 0; i < anchors.length - 1; i++) {
    if (clamped >= anchors[i].h && clamped <= anchors[i + 1].h) {
      lo = anchors[i];
      hi = anchors[i + 1];
      break;
    }
  }
  if (clamped <= anchors[0].h) {
    lo = anchors[0];
    hi = anchors[0];
  } else if (clamped >= anchors[anchors.length - 1].h) {
    lo = anchors[anchors.length - 1];
    hi = anchors[anchors.length - 1];
  }

  const t = hi.h === lo.h ? 0 : (clamped - lo.h) / (hi.h - lo.h);
  const lerp = (a: number, b: number) => a * (1 - t) + b * t;
  return {
    count: Math.round(lerp(lo.slice.count, hi.slice.count)),
    paidCount: Math.round(lerp(lo.slice.paidCount, hi.slice.paidCount)),
    medPrice: Number(lerp(lo.med, hi.med).toFixed(2)),
    p25Price: Number(lerp(lo.p25, hi.p25).toFixed(2)),
    p75Price: Number(lerp(lo.p75, hi.p75).toFixed(2)),
    p90Price: Number(lerp(lo.p90, hi.p90).toFixed(2)),
    medPos: Number(lerp(lo.slice.medPos, hi.slice.medPos).toFixed(1)),
  };
}

export function getTagsForGenre(bundle: SteamPrecomputedBundle, genre: string): TagCountItem[] {
  const list = bundle.copilotMeta.tagsByGenre?.[genre];
  if (list && list.length > 0) {
    return list.filter((item) => item.tag.toLowerCase() !== genre.toLowerCase());
  }
  return bundle.copilotMeta.topTags
    .filter((tag) => tag.toLowerCase() !== genre.toLowerCase())
    .map((tag) => ({ tag, count: 0 }));
}

export function getSecondaryTagsFor(
  bundle: SteamPrecomputedBundle,
  genre: string,
  primaryTag: string
): TagCountItem[] {
  const gtKey = `GT:${genre}|${primaryTag}`;
  const list =
    bundle.copilotMeta.secondaryTagsByKey?.[gtKey] ??
    bundle.copilotMeta.secondaryTagsByKey?.[`G:${genre}`] ??
    [];
  return list.filter(
    (item) => item.tag !== primaryTag && item.tag.toLowerCase() !== genre.toLowerCase()
  );
}

export function normalizeCascadingInput(
  bundle: SteamPrecomputedBundle,
  draft: CopilotInput
): CopilotInput {
  const validTags = getTagsForGenre(bundle, draft.genre);
  const tagExists = validTags.some((item) => item.tag === draft.primaryTag);
  const primaryTag = tagExists
    ? draft.primaryTag
    : validTags.find((t) => t.tag === 'Singleplayer')?.tag ?? validTags[0]?.tag ?? '';

  const validSecTags = getSecondaryTagsFor(bundle, draft.genre, primaryTag);
  const secExists =
    draft.secondaryTag !== '' && validSecTags.some((item) => item.tag === draft.secondaryTag);
  const secondaryTag = secExists ? draft.secondaryTag : '';

  const isIndie = draft.genre === 'Indie' ? true : draft.isIndie;
  const playtimeHours = Number.isFinite(draft.playtimeHours)
    ? Math.min(80, Math.max(2, Math.round(draft.playtimeHours)))
    : 12;

  return {
    ...draft,
    primaryTag,
    secondaryTag,
    isIndie,
    playtimeHours,
  };
}

export function resolvePublisherPrice(
  bundle: SteamPrecomputedBundle,
  gamesById: Map<string, SteamGameRecord>,
  explorerGames: SteamGameRecord[],
  rawInput: CopilotInput,
  lang: Lang = 'az'
): PublisherPriceResult {
  const input = normalizeCascadingInput(bundle, rawInput);
  const gtKey = `GT:${input.genre}|${input.primaryTag}`;
  const tKey = `T:${input.primaryTag}`;
  const gKey = `G:${input.genre}`;
  const tripletKey = input.secondaryTag
    ? `${input.genre}|${input.primaryTag}|${input.secondaryTag}`
    : '';

  const cohort =
    bundle.copilotCohorts[gtKey] ??
    bundle.copilotCohorts[tKey] ??
    bundle.copilotCohorts[gKey] ??
    Object.values(bundle.copilotCohorts)[0];

  const genreCohort = bundle.copilotCohorts[gKey] ?? cohort;
  const triplet = tripletKey ? bundle.tripletCohorts?.[tripletKey] : undefined;

  const effectiveSampleSize = triplet ? triplet.n : cohort.sampleSize;
  const gLabel = tGenre(input.genre, lang);
  const pTagLabel = tTag(input.primaryTag, lang);
  const sTagLabel = input.secondaryTag ? tTag(input.secondaryTag, lang) : '';

  const matchScopeLabel = triplet
    ? lang === 'en'
      ? `Commercial catalog · "${gLabel} + ${pTagLabel} + ${sTagLabel}" (${triplet.n.toLocaleString()} games)`
      : `Kommersiya kataloqu · "${gLabel} + ${pTagLabel} + ${sTagLabel}" (${triplet.n.toLocaleString()} oyun)`
    : lang === 'en'
      ? `Commercial catalog · "${gLabel} + ${pTagLabel}" (${cohort.sampleSize.toLocaleString()} games)`
      : `Kommersiya kataloqu · "${gLabel} + ${pTagLabel}" (${cohort.sampleSize.toLocaleString()} oyun)`;

  const confidenceLabel =
    effectiveSampleSize >= 250
      ? lang === 'en'
        ? 'High Confidence'
        : 'Yüksək İnam'
      : effectiveSampleSize >= 40
        ? lang === 'en'
          ? 'Medium Confidence'
          : 'Orta İnam'
        : lang === 'en'
          ? 'Broad Sample'
          : 'Ümumiləşdirilmiş';

  const densityRatio = Math.min(1, effectiveSampleSize / (bundle.macro.totalCatalogGames * 0.08));
  const aiPenalty = input.usesAi ? 5 : 0;
  const recentShare = triplet ? triplet.recentShare : cohort.recentShare;
  const saturationScore = Math.min(
    96,
    Math.max(15, Math.round(densityRatio * 62 + recentShare * 30 + aiPenalty))
  );
  const saturationLabel =
    saturationScore >= 68
      ? lang === 'en'
        ? 'High Saturation'
        : 'Yüksək Doyma'
      : saturationScore >= 42
        ? lang === 'en'
          ? 'Moderate Competition'
          : 'Orta Rəqabət'
        : lang === 'en'
          ? 'Low Competition'
          : 'Aşağı Rəqabət';

  // Dataset 1 Joint Paid Pricing Anchor (Publisher Model × Playtime Scope, true MSRP quartiles)
  const jointSlice = interpolateJointPubPlaySlice(
    cohort,
    genreCohort,
    input.isIndie,
    input.playtimeHours
  );
  const fullSlice = pickReliableSlice(cohort.byReleaseStage.full, genreCohort.byReleaseStage.full);
  const eaRawSlice = pickReliableSlice(
    cohort.byReleaseStage.earlyAccess,
    genreCohort.byReleaseStage.earlyAccess
  );
  const singleOsSlice = pickReliableSlice(cohort.byPlatform.singleOs, genreCohort.byPlatform.singleOs);
  const multiOsSlice = pickReliableSlice(cohort.byPlatform.multiOs, genreCohort.byPlatform.multiOs);

  let d1P25 = jointSlice.p25Price || cohort.p25Price;
  let d1Mid = jointSlice.medPrice || cohort.baseRecPrice;
  let d1P75 = jointSlice.p75Price || cohort.p75Price;
  let d1P90 = jointSlice.p90Price || d1P75;

  // Apply bounded multiplicative niche offset from exact 3-tag triplet without discarding Studio/Playtime tier
  if (triplet && triplet.n >= 20 && triplet.med > 0 && cohort.baseRecPrice > 0) {
    const rawScale = triplet.med / cohort.baseRecPrice;
    const boundedScale = Math.min(1.4, Math.max(0.7, rawScale));
    const tWeight = triplet.n / (triplet.n + 35);
    const scale = 1 * (1 - tWeight) + boundedScale * tWeight;
    d1P25 *= scale;
    d1Mid *= scale;
    d1P75 *= scale;
    d1P90 *= scale;
  }

  // Relative modifiers for Early Access & Multi-OS (Full 1.0 & Windows stay at 1.0 — never overwrite Studio/Epic!)
  const eaRatio =
    input.releaseStage === 'early_access' && fullSlice.medPrice > 0 && eaRawSlice.medPrice > 0
      ? Math.min(0.95, Math.max(0.72, eaRawSlice.medPrice / fullSlice.medPrice))
      : input.releaseStage === 'early_access'
        ? 0.85
        : 1;

  const platRatio =
    input.multiOs && singleOsSlice.medPrice > 0 && multiOsSlice.medPrice > 0
      ? Math.min(1.12, Math.max(0.94, multiOsSlice.medPrice / singleOsSlice.medPrice))
      : 1;

  const modifierScale = eaRatio * platRatio;
  d1P25 *= modifierScale;
  d1Mid *= modifierScale;
  d1P75 *= modifierScale;
  d1P90 *= modifierScale;

  let d1StrategyTarget = d1Mid;
  if (input.pricingStrategy === 'margin') {
    d1StrategyTarget = d1P75 * 0.2 + d1P90 * 0.8;
  } else if (input.pricingStrategy === 'volume') {
    d1StrategyTarget = d1P25 * 0.55 + d1Mid * 0.45;
  }

  // Hierarchical Dataset 2 History Lookup (13,119 monthly records)
  let histProfile: CohortHistoryProfile = cohort.history;
  let historySourceLabel =
    lang === 'en'
      ? `History: ${cohort.history.trackedGames} peer games (${cohort.history.historyRows.toLocaleString()} mo.)`
      : `Tarixçə: ${cohort.history.trackedGames} oxşar oyun (${cohort.history.historyRows.toLocaleString()} ay)`;

  if (triplet && triplet.histRows >= 36) {
    histProfile = {
      trackedGames: triplet.histGames,
      historyRows: triplet.histRows,
      onSaleSharePct: cohort.history.onSaleSharePct,
      medianBasePrice: triplet.histBase,
      p75BasePrice: Math.max(triplet.histBase, cohort.history.p75BasePrice || triplet.histBase),
      studioMedBasePrice: cohort.history.studioMedBasePrice,
      medianLowestPrice: 0,
      medianDiscountPct: triplet.histDisc,
      discountP25: triplet.histDiscP25,
      discountP75: triplet.histDiscP75,
      avgRevLiftSale: cohort.history.avgRevLiftSale,
      avgRevLiftFull: cohort.history.avgRevLiftFull,
    };
    historySourceLabel =
      lang === 'en'
        ? `History: ${triplet.histGames} exact niche games (${triplet.histRows.toLocaleString()} mo.)`
        : `Tarixçə: ${triplet.histGames} dəqiq niş oyunu (${triplet.histRows.toLocaleString()} ay)`;
  } else if (cohort.history.historyRows < 36) {
    if (genreCohort.history.historyRows >= 36) {
      histProfile = genreCohort.history;
      historySourceLabel =
        lang === 'en'
          ? `History: ${genreCohort.history.trackedGames} ${gLabel} games (${genreCohort.history.historyRows.toLocaleString()} mo.)`
          : `Tarixçə: ${genreCohort.history.trackedGames} "${gLabel}" oyunu (${genreCohort.history.historyRows.toLocaleString()} ay)`;
    } else {
      const prelimTier = getTierFromPrice(snapToSteamPrice(d1StrategyTarget));
      histProfile =
        bundle.tierHistory[prelimTier] ?? bundle.tierHistory['İndi Standart ($10–$19.99)'];
      historySourceLabel =
        lang === 'en'
          ? `History: ${tTier(prelimTier, 'en')} (${histProfile.trackedGames} games / ${histProfile.historyRows.toLocaleString()} mo.)`
          : `Tarixçə: ${prelimTier} (${histProfile.trackedGames} oyun / ${histProfile.historyRows.toLocaleString()} ay)`;
    }
  }

  // Condition Dataset 2 calibration on the matching price tier & studio scope so Indie history never dilutes Studio/AAA
  const prelimTier = getTierFromPrice(snapToSteamPrice(d1StrategyTarget));
  const tierHistAnchor =
    bundle.tierHistory[prelimTier] ?? bundle.tierHistory['İndi Standart ($10–$19.99)'];

  const cohortHistAnchor =
    input.pricingStrategy === 'margin'
      ? !input.isIndie && (histProfile.studioMedBasePrice ?? 0) > 0
        ? Math.max(histProfile.studioMedBasePrice ?? 0, histProfile.p75BasePrice || histProfile.medianBasePrice)
        : histProfile.p75BasePrice || histProfile.medianBasePrice
      : !input.isIndie && (histProfile.studioMedBasePrice ?? 0) > 0
        ? histProfile.studioMedBasePrice ?? histProfile.medianBasePrice
        : histProfile.medianBasePrice;

  const tierAnchorPrice =
    input.pricingStrategy === 'margin'
      ? tierHistAnchor.p75BasePrice || tierHistAnchor.medianBasePrice
      : tierHistAnchor.medianBasePrice;

  const matchedHistAnchor =
    cohortHistAnchor > 0 && tierAnchorPrice > 0
      ? cohortHistAnchor * 0.45 + tierAnchorPrice * 0.55
      : tierAnchorPrice || cohortHistAnchor;

  const d2Weight =
    matchedHistAnchor > 0 ? Math.min(0.22, histProfile.historyRows / 3500) : 0;
  const fusedRaw = d1StrategyTarget * (1 - d2Weight) + matchedHistAnchor * d2Weight;
  const recommendedPrice = snapToSteamPrice(fusedRaw);
  const recommendedTier = getTierFromPrice(recommendedPrice);
  const recommendedTierLabel = tTier(recommendedTier, lang);

  const priceBandLow = snapToSteamPrice(
    input.pricingStrategy === 'margin'
      ? Math.max(recommendedPrice * 0.72, Math.min(recommendedPrice * 0.88, d1P75))
      : Math.max(recommendedPrice * 0.65, Math.min(recommendedPrice * 0.85, d1P25))
  );
  const priceBandHigh = snapToSteamPrice(
    input.pricingStrategy === 'margin'
      ? Math.min(99.99, Math.max(recommendedPrice * 1.15, d1P90 * 1.12))
      : Math.min(recommendedPrice * 1.4, Math.max(recommendedPrice * 1.18, d1P75))
  );

  // Condition seasonal discount on both cohort history and the price tier's real discount ceiling
  const tierHist =
    bundle.tierHistory[recommendedTier] ?? bundle.tierHistory['İndi Standart ($10–$19.99)'];
  const cohortDiscRaw =
    input.pricingStrategy === 'margin'
      ? histProfile.discountP25 || Math.max(20, (histProfile.medianDiscountPct || 40) - 15)
      : input.pricingStrategy === 'volume'
        ? histProfile.discountP75 || Math.min(70, (histProfile.medianDiscountPct || 50) + 15)
        : histProfile.medianDiscountPct || bundle.historyStats.medianDiscountPct || 45;
  const tierDiscRaw =
    input.pricingStrategy === 'margin'
      ? tierHist.discountP25 || 30
      : input.pricingStrategy === 'volume'
        ? tierHist.discountP75 || 60
        : tierHist.medianDiscountPct || 45;

  const blendedDisc = cohortDiscRaw * 0.55 + tierDiscRaw * 0.45;
  // Cap maximum discount so net promotional price respects Steam's practical $1.99 floor
  const maxSaneDiscPct =
    recommendedPrice <= 3.99
      ? 30
      : recommendedPrice <= 5.99
        ? 50
        : Math.min(70, Math.floor(((recommendedPrice - 1.99) / recommendedPrice) * 100));
  const seasonalDiscountPct = roundToNearestFive(
    Math.min(maxSaneDiscPct, blendedDisc),
    15,
    maxSaneDiscPct
  );
  const netSalePrice = Number(
    Math.max(1.99, recommendedPrice * (1 - seasonalDiscountPct / 100)).toFixed(2)
  );

  const publisherNetLaunch = Number((recommendedPrice * 0.7).toFixed(2));
  const publisherNetOnSale = Number((netSalePrice * 0.7).toFixed(2));

  const calendarMonths: LocalizedCalendarMonth[] = bundle.historyCalendar.map((m) => ({
    ...m,
    displayShort: getMonthShort(m.month, lang),
    displayFull: getMonthFull(m.month, lang),
  }));

  const monthEntry =
    calendarMonths.find((c) => c.month === input.targetMonth) ?? calendarMonths[0];
  const targetMonthSaleSharePct = monthEntry?.onSaleSharePct ?? 80;
  const targetMonthIsCrowded = targetMonthSaleSharePct >= 88;

  const launchDiscountPct = targetMonthIsCrowded
    ? input.pricingStrategy === 'volume'
      ? 25
      : 20
    : targetMonthSaleSharePct >= 78
      ? 15
      : 10;

  const cleanestMonths = [...calendarMonths]
    .sort((a, b) => a.onSaleSharePct - b.onSaleSharePct)
    .slice(0, 3)
    .map((m) => m.displayFull);
  const bestSaleMonthsList = [...calendarMonths]
    .sort((a, b) => b.onSaleSharePct - a.onSaleSharePct)
    .slice(0, 3)
    .map((m) => m.displayFull);

  const bestLaunchMonths = cleanestMonths.join(', ');
  const bestSaleMonths = bestSaleMonthsList.join(', ');

  const timingRecommendation = targetMonthIsCrowded
    ? lang === 'en'
      ? `${monthEntry.displayFull} overlaps major Steam sales (${targetMonthSaleSharePct}% catalog discounted). Launch with a -${launchDiscountPct}% debut discount or shift to ${cleanestMonths[0]}/${cleanestMonths[1]}.`
      : `${monthEntry.displayFull} ayında Steam oyunlarının ${targetMonthSaleSharePct}%-i endirimdədir. Görünürlük üçün -${launchDiscountPct}% debüt endirimi verin və ya ${cleanestMonths[0]}/${cleanestMonths[1]} aylarını seçin.`
    : lang === 'en'
      ? `${monthEntry.displayFull} is a clean launch window (only ${targetMonthSaleSharePct}% discounted). Launch at $${recommendedPrice.toFixed(2)} with a -${launchDiscountPct}% debut discount, then drop -${seasonalDiscountPct}% in ${bestSaleMonthsList[0]}.`
      : `${monthEntry.displayFull} ayı təmiz buraxılış pəncərəsidir (yalnız ${targetMonthSaleSharePct}% endirim sıxlığı). $${recommendedPrice.toFixed(2)} qiymətini -${launchDiscountPct}% debütlə açın, ilk böyük dalğada (${bestSaleMonthsList[0]}) -${seasonalDiscountPct}% tətbiq edin.`;

  let expectedPos = triplet
    ? weightedBlend(cohort.expectedPositivePct, triplet.pos, triplet.n, 25)
    : cohort.expectedPositivePct;
  if (jointSlice.paidCount > 0 && jointSlice.medPos > 0) {
    expectedPos = weightedBlend(expectedPos, jointSlice.medPos, jointSlice.paidCount, 18);
  }
  if (input.releaseStage === 'early_access' && eaRawSlice.medPos > 0 && fullSlice.medPos > 0) {
    expectedPos += (eaRawSlice.medPos - fullSlice.medPos) * 0.4;
  }
  if (input.multiOs && multiOsSlice.medPos > 0 && singleOsSlice.medPos > 0) {
    expectedPos += (multiOsSlice.medPos - singleOsSlice.medPos) * 0.4;
  }
  if (input.usesAi && cohort.aiDeltaPosPct !== 0) {
    expectedPos += cohort.aiDeltaPosPct * 0.5;
  }
  const expectedPositivePct = Number(Math.min(96.5, Math.max(55, expectedPos)).toFixed(1));

  // Match paid commercial benchmarks using reconstructed MSRP & active price tier
  const seen = new Set<string>();
  const candidatePool: SteamGameRecord[] = [];
  for (const id of cohort.benchmarkIds) {
    const g = gamesById.get(id);
    if (g && !seen.has(g.app_id)) {
      seen.add(g.app_id);
      candidatePool.push(g);
    }
  }
  for (const g of explorerGames) {
    if (
      !seen.has(g.app_id) &&
      (g.initial_price > 0 || g.price > 0) &&
      g.total_reviews >= 50 &&
      g.genres.includes(input.genre) &&
      g.tags.includes(input.primaryTag)
    ) {
      seen.add(g.app_id);
      candidatePool.push(g);
    }
  }

  const benchmarks = candidatePool
    .filter((g) => (g.initial_price > 0 ? g.initial_price : g.price) > 0)
    .sort((a, b) => {
      const scoreGame = (g: SteamGameRecord) => {
        const msrp = g.initial_price > 0 ? g.initial_price : g.price;
        let s = Math.log10(Math.max(g.total_reviews, 10)) * 2;
        if (input.secondaryTag && g.tags.includes(input.secondaryTag)) s += 14;
        if (g.is_indie === input.isIndie) s += 8;
        if (g.price_tier === recommendedTier) s += 14;
        s += Math.max(0, 12 - Math.abs(msrp - recommendedPrice) * 0.4);
        if (
          input.releaseStage === 'early_access' &&
          (g.genres.includes('Early Access') || g.tags.includes('Early Access'))
        ) {
          s += 4;
        }
        if (input.multiOs && g.platformCount >= 2) s += 2;
        return s;
      };
      return scoreGame(b) - scoreGame(a);
    })
    .slice(0, 3);

  return {
    sampleSize: effectiveSampleSize,
    confidenceLabel,
    matchScopeLabel,
    historySourceLabel,
    recommendedPrice,
    recommendedTier,
    recommendedTierLabel,
    priceBandLow: Math.min(recommendedPrice, priceBandLow),
    priceBandHigh: Math.max(recommendedPrice, priceBandHigh),
    netSalePrice,
    publisherNetLaunch,
    publisherNetOnSale,
    expectedPositivePct,
    medianPeerReviews: triplet ? triplet.medRev : cohort.medianPeerReviews,
    saturationScore,
    saturationLabel,
    launchDiscountPct,
    seasonalDiscountPct,
    targetMonthSaleSharePct,
    targetMonthIsCrowded,
    bestLaunchMonths,
    bestSaleMonths,
    timingRecommendation,
    tierCurve: cohort.tierCurve,
    calendarMonths,
    benchmarks,
  };
}
