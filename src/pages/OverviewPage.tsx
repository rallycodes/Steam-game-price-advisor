import { useMemo, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  Gamepad2,
  SlidersHorizontal,
  Sparkles,
  ThumbsUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { KpiCard } from '../components/KpiCard';
import type {
  PageId,
  PriceTierKey,
  SteamGameRecord,
  SteamPrecomputedBundle,
} from '../types/steam';
import {
  formatCompactNum,
  formatPriceUsd,
  formatYearMonth,
  formatYearMonthShort,
  tGenre,
  tMatrixLabel,
  tTier,
  type Lang,
} from '../utils/steamLocale';
import { mean, median } from '../utils/steamEngine';

interface OverviewPageProps {
  bundle: SteamPrecomputedBundle;
  filteredGames: SteamGameRecord[];
  isFiltered: boolean;
  lang: Lang;
  onNavigate: (page: PageId) => void;
  onOpenPriceTool: () => void;
  onOpenFilters: () => void;
  onSelectGenre: (genre: string) => void;
  onInspectGame: (game: SteamGameRecord) => void;
  activeGenre: string | null;
}

type ChartMetric = 'onSaleSharePct' | 'avgDiscountPct' | 'avgReviewChangePct';
type RangeFilter = 'all' | '2024' | '2025';

const TIER_COLORS: Record<PriceTierKey, { color: string; swatchClass: string }> = {
  'Büdcə ($0.01–$9.99)': { color: '#4c7bf4', swatchClass: 'bg-[#4c7bf4]' },
  'İndi Standart ($10–$19.99)': { color: '#8eb2fb', swatchClass: 'bg-[#8eb2fb]' },
  'Orta / AA ($20–$39.99)': { color: '#7b8494', swatchClass: 'bg-[#7b8494]' },
  'Pulsuz ($0)': { color: '#274a9e', swatchClass: 'bg-[#274a9e]' },
  'Premium / AAA ($40+)': { color: '#dce2ec', swatchClass: 'bg-[#dce2ec]' },
};

const TIER_KEYS_ORDERED: PriceTierKey[] = [
  'Büdcə ($0.01–$9.99)',
  'İndi Standart ($10–$19.99)',
  'Orta / AA ($20–$39.99)',
  'Premium / AAA ($40+)',
];

function buildSparklinePath(
  values: number[],
  width: number,
  height: number
): { line: string; area: string } {
  if (values.length === 0) return { line: '', area: '' };
  const maxVal = Math.max(...values, 1);
  const minVal = Math.min(...values, 0);
  const span = Math.max(maxVal - minVal, 1);
  const padY = 6;
  const usableH = height - padY * 2;

  const pts = values.map((v, idx) => {
    const x = values.length === 1 ? width / 2 : (idx / (values.length - 1)) * width;
    const y = padY + usableH - ((v - minVal) / span) * usableH;
    return [x, y] as const;
  });

  const line = pts
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');
  const area = `${line} L${width},${height} L0,${height} Z`;
  return { line, area };
}

export function OverviewPage({
  bundle,
  filteredGames,
  isFiltered,
  lang,
  onNavigate,
  onOpenPriceTool,
  onOpenFilters,
  onSelectGenre,
  onInspectGame,
  activeGenre,
}: OverviewPageProps) {
  const [chartMetric, setChartMetric] = useState<ChartMetric>('onSaleSharePct');
  const [rangeFilter, setRangeFilter] = useState<RangeFilter>('all');
  const [spotlightIdx, setSpotlightIdx] = useState(0);
  const [hoveredCell, setHoveredCell] = useState<{
    tier: string;
    month: string;
    onSaleCount: number;
    avgDisc: number;
  } | null>(null);

  const kpis = useMemo(() => {
    if (!isFiltered) {
      const r2021 = bundle.macro.releasesByYear['2021'] ?? 11065;
      const r2026 = bundle.macro.releasesByYear['2026'] ?? 33026;
      const catalogGrowthPct = ((r2026 - r2021) / Math.max(r2021, 1)) * 100;
      const aiShare =
        (bundle.macro.usesAiGames / Math.max(bundle.macro.totalCatalogGames, 1)) * 100;

      return {
        count: bundle.macro.totalCatalogGames,
        medPrice: bundle.fullStats.medianPaidPrice,
        avgPrice: bundle.fullStats.meanPaidPrice,
        medPos: bundle.fullStats.medianPositiveRatePct,
        avgDiscDepth: bundle.historyStats.avgDiscountPct,
        aiShare,
        catalogGrowthPct,
        r2026,
      };
    }

    const paid = filteredGames.filter((g) => g.price > 0);
    const rev = filteredGames.filter((g) => g.total_reviews >= 10);
    return {
      count: filteredGames.length,
      medPrice: paid.length > 0 ? median(paid.map((g) => g.price)) : 0,
      avgPrice: paid.length > 0 ? mean(paid.map((g) => g.price)) : 0,
      medPos: rev.length > 0 ? median(rev.map((g) => g.positive_rate_pct)) : 0,
      avgDiscDepth: bundle.historyStats.avgDiscountPct,
      aiShare:
        filteredGames.length > 0
          ? (filteredGames.filter((g) => g.uses_ai).length / filteredGames.length) * 100
          : 0,
      catalogGrowthPct: 0,
      r2026: filteredGames.filter((g) => g.release_year === 2026).length,
    };
  }, [bundle, filteredGames, isFiltered]);

  const monthlySeries = useMemo(() => {
    return bundle.monthlySeries
      .filter((pt) => {
        if (rangeFilter === '2024') return pt.year === '2024';
        if (rangeFilter === '2025') return pt.year === '2025';
        return true;
      })
      .map((pt) => ({
        ...pt,
        shortLabel: formatYearMonthShort(pt.ym, lang),
        fullLabel: formatYearMonth(pt.ym, lang),
      }));
  }, [bundle.monthlySeries, rangeFilter, lang]);

  const peakMonth = useMemo(() => {
    if (monthlySeries.length === 0) return null;
    return [...monthlySeries].sort((a, b) => b[chartMetric] - a[chartMetric])[0];
  }, [monthlySeries, chartMetric]);

  const tierBreakdown = useMemo(() => {
    if (!isFiltered) {
      const paidTiers = TIER_KEYS_ORDERED.map((key) => bundle.priceTiers.find((t) => t.tier === key)!);
      const totalPaid = Math.max(
        paidTiers.reduce((acc, t) => acc + t.count, 0),
        1
      );
      return paidTiers.map((found) => ({
        ...found,
        pct: (found.count / totalPaid) * 100,
        displayTier: tTier(found.tier, lang),
        ...TIER_COLORS[found.tier],
      }));
    }

    const paidFiltered = filteredGames.filter((g) => g.price_tier !== 'Pulsuz ($0)');
    const total = Math.max(paidFiltered.length, 1);
    return TIER_KEYS_ORDERED.map((key) => {
      const sub = paidFiltered.filter((g) => g.price_tier === key);
      const rev = sub.filter((g) => g.total_reviews >= 10);
      return {
        tier: key,
        short: key,
        displayTier: tTier(key, lang),
        count: sub.length,
        pct: (sub.length / total) * 100,
        medPositivePct: rev.length > 0 ? median(rev.map((g) => g.positive_rate_pct)) : 0,
        medReviews: rev.length > 0 ? Math.round(median(rev.map((g) => g.total_reviews))) : 0,
        medPlaytimeHrs: 0,
        ...TIER_COLORS[key],
      };
    });
  }, [bundle.priceTiers, filteredGames, isFiltered, lang]);

  const barSegments = useMemo(() => {
    const totalCount = Math.max(
      tierBreakdown.reduce((acc, t) => acc + t.count, 0),
      1
    );
    const active = tierBreakdown.filter((t) => t.count > 0);
    return active.reduce<Array<(typeof tierBreakdown)[number] & { x: number; width: number }>>(
      (acc, t) => {
        const prev = acc[acc.length - 1];
        const x = prev ? prev.x + (prev.count / totalCount) * 100 : 0;
        const rawW = (t.count / totalCount) * 100;
        acc.push({ ...t, x, width: Math.max(rawW - 0.6, 0.8) });
        return acc;
      },
      []
    );
  }, [tierBreakdown]);

  const localizedMatrix = useMemo(
    () =>
      bundle.seasonalMatrix.map((row) => ({
        ...row,
        displayLabel: tMatrixLabel(row.label, lang),
        cells: row.cells.map((cell) => ({
          ...cell,
          displayLabel: formatYearMonth(cell.ym, lang),
        })),
      })),
    [bundle.seasonalMatrix, lang]
  );

  const peakMatrixCell = useMemo(() => {
    let best: { tier: string; month: string; onSaleCount: number; avgDisc: number } | null = null;
    for (const row of localizedMatrix) {
      for (const cell of row.cells) {
        if (!best || cell.onSaleCount > best.onSaleCount) {
          best = {
            tier: row.displayLabel,
            month: cell.displayLabel,
            onSaleCount: cell.onSaleCount,
            avgDisc: cell.avgDisc,
          };
        }
      }
    }
    return best;
  }, [localizedMatrix]);

  const matrixAxisLabels = useMemo(() => {
    const firstCells = localizedMatrix[0]?.cells ?? [];
    if (firstCells.length === 0) return [];
    const pickIndices = [0, 5, 10, firstCells.length - 1].filter(
      (i, pos, arr) => i >= 0 && i < firstCells.length && arr.indexOf(i) === pos
    );
    return pickIndices.map((i) => firstCells[i].displayLabel);
  }, [localizedMatrix]);

  const topGenres = useMemo(() => {
    if (!isFiltered) {
      return bundle.genresSummary.slice(0, 4).map((g) => ({
        rawGenre: g.genre,
        genre: tGenre(g.genre, lang),
        code: g.genre.slice(0, 2).toUpperCase(),
        count: g.count,
        sharePct: g.sharePct,
        medPrice: g.medPrice,
        medPositive: g.medPositive,
      }));
    }

    const map: Record<string, SteamGameRecord[]> = {};
    filteredGames.forEach((g) => {
      g.genres.forEach((gn) => {
        (map[gn] ??= []).push(g);
      });
    });
    return Object.entries(map)
      .map(([genre, rows]) => {
        const paid = rows.filter((r) => r.price > 0);
        const rev = rows.filter((r) => r.total_reviews >= 10);
        return {
          rawGenre: genre,
          genre: tGenre(genre, lang),
          code: genre.slice(0, 2).toUpperCase(),
          count: rows.length,
          sharePct: (rows.length / Math.max(filteredGames.length, 1)) * 100,
          medPrice: paid.length > 0 ? median(paid.map((r) => r.price)) : 0,
          medPositive: rev.length > 0 ? median(rev.map((r) => r.positive_rate_pct)) : 0,
        };
      })
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);
  }, [bundle.genresSummary, filteredGames, isFiltered, lang]);

  const spotlightList = useMemo(() => {
    if (!isFiltered) return bundle.spotlightGames;
    return filteredGames
      .filter((g) => g.total_reviews >= 50)
      .sort(
        (a, b) =>
          b.positive_rate_pct * Math.log10(b.total_reviews) -
          a.positive_rate_pct * Math.log10(a.total_reviews)
      )
      .slice(0, 6)
      .map((g) => ({
        game: g,
        series: [
          g.total_reviews * 0.45,
          g.total_reviews * 0.65,
          g.total_reviews * 0.85,
          g.total_reviews,
        ],
      }));
  }, [bundle.spotlightGames, filteredGames, isFiltered]);

  if (isFiltered && filteredGames.length === 0) {
    return (
      <div className="surface-card p-12 text-center">
        <p className="text-base font-semibold text-[var(--color-text-primary)]">
          {lang === 'en' ? 'No matching games found' : 'Cari filtrlərə uyğun oyun tapılmadı'}
        </p>
        <p className="mt-1.5 text-sm text-[var(--color-text-secondary)]">
          {lang === 'en'
            ? 'Broaden your filters or clear the search query to restore the market view.'
            : 'Bazar mənzərəsini bərpa etmək üçün filtrləri genişləndirin və ya axtarışı təmizləyin.'}
        </p>
        <button
          type="button"
          onClick={onOpenFilters}
          className="btn-dark-pill mt-5 inline-flex h-10 items-center gap-2 px-5 text-xs"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {lang === 'en' ? 'Adjust Filters' : 'Filtrləri Tənzimlə'}
        </button>
      </div>
    );
  }

  const safeIdx = spotlightList.length > 0 ? spotlightIdx % spotlightList.length : 0;
  const activeSpotlight = spotlightList[safeIdx];
  const prevSpotlight =
    spotlightList.length > 1
      ? spotlightList[(safeIdx - 1 + spotlightList.length) % spotlightList.length]
      : null;
  const nextSpotlight =
    spotlightList.length > 1
      ? spotlightList[(safeIdx + 1) % spotlightList.length]
      : null;

  const activeSpark = activeSpotlight
    ? buildSparklinePath(activeSpotlight.series, 180, 52)
    : { line: '', area: '' };
  const activeCellInfo = hoveredCell ?? peakMatrixCell;

  return (
    <div className="space-y-5">
      {/* Kaggle Dual-Dataset Provenance Section */}
      <section
        aria-label={lang === 'en' ? 'Kaggle Data Sources' : 'Kaggle Məlumat Mənbələri'}
        className="grid grid-cols-1 gap-4 md:grid-cols-2"
      >
        <article className="surface-card relative flex min-h-[124px] items-stretch justify-between overflow-hidden transition hover:border-[#4C7BF4]/45">
          <div className="flex min-w-0 flex-1 flex-col justify-between p-5">
            <div>
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#4C7BF4]" fill="currentColor" aria-hidden="true">
                  <path d="M5.5 3h3.1v9.4L14.8 6h3.9l-6.1 6.1L19 21h-3.9l-4.7-6.7-1.8 1.8V21H5.5V3z" />
                </svg>
                <span className="text-[15px] font-bold tracking-tight text-[var(--color-text-primary)]">kaggle</span>
                <span className="text-xs text-[var(--color-text-secondary)]">·</span>
                <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                  {lang === 'en' ? 'Datasets' : 'Dataset'}
                </span>
              </div>
              <h2 className="mt-2 text-base font-bold tracking-tight text-[var(--color-text-primary)]">
                {lang === 'en' ? 'Steam Games Market Catalog' : 'Steam Oyunları Bazar Kataloqu'}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {lang === 'en'
                  ? 'Genres, tags, playtime scope, indie vs. studio split, and review sentiment.'
                  : 'Janrlar, teqlər, oyun müddəti, Indie/Studio bölgüsü və rəy göstəriciləri.'}
              </p>
            </div>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="inline-flex items-center rounded-full bg-[var(--color-obsidian)] px-3 py-1 text-[11px] font-semibold text-white tabular-nums">
                {bundle.macro.totalCatalogGames.toLocaleString()} {lang === 'en' ? 'games' : 'oyun'}
              </span>
              <span className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[#F8FAFC] px-3 py-1 text-[11px] font-medium text-[var(--color-text-primary)]">
                {lang === 'en' ? '417 cohorts' : '417 kohort'}
              </span>
            </div>
          </div>

          <div className="hidden w-32 shrink-0 items-center justify-center border-l border-[var(--color-border)] bg-[#F4F7FC] sm:flex" aria-hidden="true">
            <svg viewBox="0 0 100 100" className="h-20 w-20">
              <circle cx="50" cy="50" r="34" fill="#DBEAFE" stroke="#111318" strokeWidth="1.5" />
              <path d="M50 50 L50 16 A34 34 0 0 1 83 58 Z" fill="#4C7BF4" stroke="#111318" strokeWidth="1.5" />
              <path d="M56 54 L86 62 A34 34 0 0 1 62 86 Z" fill="#FFFFFF" stroke="#111318" strokeWidth="1.5" />
              <circle cx="50" cy="50" r="8" fill="#F4F7FC" stroke="#111318" strokeWidth="1.5" />
            </svg>
          </div>
        </article>

        <article className="surface-card relative flex min-h-[124px] items-stretch justify-between overflow-hidden transition hover:border-[#4C7BF4]/45">
          <div className="flex min-w-0 flex-1 flex-col justify-between p-5">
            <div>
              <div className="flex items-center gap-2">
                <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-[#4C7BF4]" fill="currentColor" aria-hidden="true">
                  <path d="M5.5 3h3.1v9.4L14.8 6h3.9l-6.1 6.1L19 21h-3.9l-4.7-6.7-1.8 1.8V21H5.5V3z" />
                </svg>
                <span className="text-[15px] font-bold tracking-tight text-[var(--color-text-primary)]">kaggle</span>
                <span className="text-xs text-[var(--color-text-secondary)]">·</span>
                <span className="text-xs font-medium text-[var(--color-text-secondary)]">
                  {lang === 'en' ? 'Time Series' : 'Zaman Sırası'}
                </span>
              </div>
              <h2 className="mt-2 text-base font-bold tracking-tight text-[var(--color-text-primary)]">
                {lang === 'en'
                  ? 'Steam Monthly Price & Discount History'
                  : 'Steam Aylıq Qiymət və Endirim Tarixçəsi'}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {lang === 'en'
                  ? 'Historical base prices, seasonal discount depth, sale density, and revenue lift.'
                  : 'Baza qiymətləri, mövsümi endirim dərinliyi, aylıq endirim sıxlığı və gəlir artımı.'}
              </p>
            </div>
            <div className="mt-3 flex items-center gap-2.5">
              <span className="inline-flex items-center rounded-full bg-[var(--color-obsidian)] px-3 py-1 text-[11px] font-semibold text-white tabular-nums">
                {bundle.historyStats.totalRows.toLocaleString()}{' '}
                {lang === 'en' ? 'records' : 'qeyd'}
              </span>
              <span className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-[#F8FAFC] px-3 py-1 text-[11px] font-medium text-[var(--color-text-primary)] tabular-nums">
                {bundle.historyStats.uniqueGames.toLocaleString()}{' '}
                {lang === 'en' ? 'tracked titles' : 'izlənən oyun'}
              </span>
            </div>
          </div>

          <div className="hidden w-32 shrink-0 items-center justify-center border-l border-[var(--color-border)] bg-[#F4F7FC] sm:flex" aria-hidden="true">
            <svg viewBox="0 0 100 100" className="h-20 w-20">
              <rect x="18" y="54" width="14" height="28" rx="3" fill="#DBEAFE" stroke="#111318" strokeWidth="1.5" />
              <rect x="40" y="38" width="14" height="44" rx="3" fill="#FFFFFF" stroke="#111318" strokeWidth="1.5" />
              <rect x="62" y="20" width="14" height="62" rx="3" fill="#4C7BF4" stroke="#111318" strokeWidth="1.5" />
              <path d="M22 44 L47 28 L72 14" fill="none" stroke="#111318" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </div>
        </article>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 xl:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard
              title={
                isFiltered
                  ? lang === 'en'
                    ? 'Selected Games'
                    : 'Seçilmiş Oyunlar'
                  : lang === 'en'
                    ? 'Total Steam Catalog'
                    : 'Ümumi Steam Kataloqu'
              }
              value={kpis.count.toLocaleString()}
              unit={lang === 'en' ? 'games' : 'oyun'}
              pillBadge={
                !isFiltered
                  ? `+${kpis.catalogGrowthPct.toFixed(0)}% 2021→2026`
                  : `${kpis.r2026} ${lang === 'en' ? 'in 2026' : 'ədəd (2026)'}`
              }
              pillTone="dark"
              subtitle={
                !isFiltered
                  ? lang === 'en'
                    ? `100% full catalog · 2026: ${kpis.r2026.toLocaleString()} releases`
                    : `100% tam bazadan hesablanıb · 2026: ${kpis.r2026.toLocaleString()} buraxılış`
                  : lang === 'en'
                    ? 'From 3,000-game stratified sample'
                    : '3,000 oyunlu stratifikasiya olunmuş nümunədən'
              }
              icon={Gamepad2}
            />
            <KpiCard
              title={lang === 'en' ? 'Median Paid Price' : 'Median Ödənişli Qiymət'}
              value={`$${kpis.medPrice.toFixed(2)}`}
              unit={lang === 'en' ? 'retail' : 'baza qiymət'}
              subtitle={
                lang === 'en'
                  ? `Half of paid games cost less (Mean: $${kpis.avgPrice.toFixed(2)})`
                  : `Ödənişli oyunların yarısı bundan ucuzdur (Orta: $${kpis.avgPrice.toFixed(2)})`
              }
              icon={DollarSign}
            />
            <KpiCard
              title={lang === 'en' ? 'Median Positive Ratio' : 'Median Müsbət Rəy'}
              value={`${kpis.medPos.toFixed(1)}%`}
              unit={lang === 'en' ? 'approval' : 'məmnuniyyət'}
              subtitle={
                lang === 'en'
                  ? `Avg sale: -${kpis.avgDiscDepth.toFixed(0)}% · AI share: ${kpis.aiShare.toFixed(1)}%`
                  : `Orta endirim: -${kpis.avgDiscDepth.toFixed(0)}% · Sİ bəyanı: ${kpis.aiShare.toFixed(1)}%`
              }
              icon={ThumbsUp}
            />
          </div>

          <section className="obsidian-card flex flex-1 flex-col justify-between p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold tracking-[-0.015em] text-white">
                  {lang === 'en'
                    ? 'Monthly Price & Discount Dynamics'
                    : 'Aylıq Qiymət və Endirim Dinamikası'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-inverse-muted)]">
                  {chartMetric === 'onSaleSharePct'
                    ? lang === 'en'
                      ? 'Share of tracked games on discount each month (13,119 rows)'
                      : 'Hər ay endirimə çıxan izlənilən oyunların faiz payı (13,119 qeyd)'
                    : chartMetric === 'avgDiscountPct'
                      ? lang === 'en'
                        ? 'Average discount depth among discounted games (%)'
                        : 'Endirimli oyunlar üzrə orta qiymət endirimi faizi (%)'
                      : lang === 'en'
                        ? 'Monthly average review growth rate (%)'
                        : 'Aylıq orta rəy sayı artımı (%)'}
                  {peakMonth && (
                    <span className="ml-2 text-[#8eb2fb]">
                      · {lang === 'en' ? 'Peak:' : 'Pik:'} {peakMonth.fullLabel} (
                      {chartMetric === 'onSaleSharePct'
                        ? `${peakMonth.onSaleSharePct}% ${lang === 'en' ? 'on sale' : 'endirimdə'}`
                        : chartMetric === 'avgDiscountPct'
                          ? `-${peakMonth.avgDiscountPct}%`
                          : `+${peakMonth.avgReviewChangePct}%`}
                      )
                    </span>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  className="inline-flex items-center rounded-full bg-white/8 p-1 text-[11px] font-semibold"
                  role="group"
                  aria-label={lang === 'en' ? 'Chart metric' : 'Qrafik göstəricisi'}
                >
                  {(
                    [
                      { id: 'onSaleSharePct', az: 'Endirim Payı', en: 'On Sale %' },
                      { id: 'avgDiscountPct', az: 'Orta Endirim', en: 'Avg Discount' },
                      { id: 'avgReviewChangePct', az: 'Rəy Artımı', en: 'Review Lift' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setChartMetric(m.id)}
                      className={`rounded-full px-3 py-1 transition ${
                        chartMetric === m.id
                          ? 'bg-white text-[#13151a]'
                          : 'text-[var(--color-text-inverse-muted)] hover:text-white'
                      }`}
                    >
                      {lang === 'en' ? m.en : m.az}
                    </button>
                  ))}
                </div>

                <div
                  className="inline-flex items-center rounded-full bg-white/8 p-1 text-[11px] font-semibold"
                  role="group"
                  aria-label={lang === 'en' ? 'Year range' : 'İl seçimi'}
                >
                  {(
                    [
                      { id: 'all', az: 'Hamısı', en: 'All' },
                      { id: '2024', az: '2024', en: '2024' },
                      { id: '2025', az: '2025', en: '2025' },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRangeFilter(r.id)}
                      className={`rounded-full px-2.5 py-1 transition ${
                        rangeFilter === r.id
                          ? 'bg-[#4c7bf4] text-white'
                          : 'text-[var(--color-text-inverse-muted)] hover:text-white'
                      }`}
                    >
                      {lang === 'en' ? r.en : r.az}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-5 h-60 w-full min-w-0 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={monthlySeries} margin={{ top: 14, right: 14, left: 0, bottom: 2 }}>
                  <defs>
                    <linearGradient id="steamAreaFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8eb2fb" stopOpacity={0.34} />
                      <stop offset="70%" stopColor="#4c7bf4" stopOpacity={0.08} />
                      <stop offset="100%" stopColor="#13151a" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: '#9aa2b3' }}
                    axisLine={false}
                    tickLine={false}
                    dy={8}
                    interval="preserveStartEnd"
                  />
                  <YAxis
                    width={46}
                    tickFormatter={(v) => (chartMetric === 'avgDiscountPct' ? `-${v}%` : `${v}%`)}
                    tick={{ fontSize: 11, fill: '#9aa2b3' }}
                    axisLine={false}
                    tickLine={false}
                    domain={chartMetric === 'onSaleSharePct' ? [0, 100] : ['auto', 'auto']}
                  />
                  <Tooltip
                    cursor={{ stroke: 'rgba(255,255,255,0.28)', strokeWidth: 1.5 }}
                    content={({ active, payload }) => {
                      if (!active || !payload?.length) return null;
                      const pt = payload[0].payload as (typeof monthlySeries)[number];
                      return (
                        <div className="rounded-2xl bg-white px-3.5 py-2 text-xs text-[#111318] shadow-lg tabular-nums">
                          <p className="font-bold">{pt.fullLabel}</p>
                          <p className="mt-0.5 font-semibold text-[var(--color-accent)]">
                            {pt.discountedCount} / {pt.trackedGames}{' '}
                            {lang === 'en' ? 'games on sale' : 'oyun endirimdə'} ({pt.onSaleSharePct}%)
                          </p>
                          <p className="text-[11px] text-[var(--color-text-secondary)]">
                            {lang === 'en' ? 'Avg discount:' : 'Orta endirim:'} -{pt.avgDiscountPct}% ·{' '}
                            {lang === 'en' ? 'Review lift:' : 'Rəy artımı:'} +{pt.avgReviewChangePct}%
                          </p>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey={chartMetric}
                    stroke="#f1f5f9"
                    strokeWidth={2.25}
                    fill="url(#steamAreaFill)"
                    activeDot={{
                      r: 6,
                      fill: '#4c7bf4',
                      stroke: '#ffffff',
                      strokeWidth: 2.5,
                    }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>

        <aside className="surface-card flex min-w-0 flex-col justify-between p-6 xl:col-span-4">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                  {lang === 'en' ? 'Price Tier Distribution' : 'Qiymət Səviyyələri üzrə Bölgü'}
                </h2>
                <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                  {isFiltered
                    ? lang === 'en'
                      ? 'Retail price breakdown for active slice'
                      : 'Aktiv seçim üzrə baza qiymət paylanması'
                    : lang === 'en'
                      ? 'Distribution across all 155,369 catalog games'
                      : 'Bütün 155,369 oyunun qiymət qruplarına paylanması'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenFilters}
                className="btn-dark-pill inline-flex h-8 shrink-0 items-center gap-1.5 px-3.5 text-xs"
              >
                <SlidersHorizontal className="h-3 w-3" />
                {lang === 'en' ? 'Filter' : 'Filtr'}
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
              <span className="text-[34px] leading-none font-bold tracking-[-0.03em] text-[var(--color-text-primary)] tabular-nums">
                ${kpis.medPrice.toFixed(2)}
              </span>
              <span className="text-xs font-medium text-[var(--color-text-secondary)] tabular-nums">
                {lang === 'en'
                  ? `median retail (${kpis.medPos.toFixed(1)}% positive)`
                  : `median ödənişli qiymət (${kpis.medPos.toFixed(1)}% müsbət rəy)`}
              </span>
            </div>

            <div className="mt-5">
              <svg
                viewBox="0 0 100 8"
                className="h-3 w-full overflow-hidden rounded-full"
                preserveAspectRatio="none"
                role="img"
                aria-label={
                  lang === 'en'
                    ? 'Price tier distribution bar'
                    : 'Qiymət səviyyələrinin paylanma zolağı'
                }
              >
                {barSegments.map((seg) => (
                  <rect
                    key={seg.tier}
                    x={seg.x}
                    y={0}
                    width={seg.width}
                    height={8}
                    rx={2}
                    fill={seg.color}
                  />
                ))}
              </svg>
            </div>

            <ul className="mt-5 space-y-3.5">
              {tierBreakdown.map((tier) => (
                <li
                  key={tier.tier}
                  className="flex items-center justify-between gap-3 text-sm"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className={`h-3 w-3 shrink-0 rounded-[3px] ${tier.swatchClass}`} />
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--color-text-primary)]">
                        {tier.displayTier}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-secondary)] tabular-nums">
                        {tier.count.toLocaleString()} {lang === 'en' ? 'games' : 'oyun'} (
                        {tier.pct.toFixed(1)}%)
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="font-bold text-[var(--color-text-primary)]">
                      {tier.count > 0 ? `${tier.medPositivePct.toFixed(1)}%` : '—'}
                    </p>
                    <p className="text-[10px] text-[var(--color-text-secondary)]">
                      {lang === 'en' ? 'positive' : 'müsbət rəy'}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={onOpenPriceTool}
            className="btn-dark-pill mt-6 inline-flex h-11 w-full items-center justify-center gap-2 text-xs"
          >
            <span>{lang === 'en' ? 'Open Price Advisor' : 'Qiymət Seçimi Aləti'}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </aside>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
        <section className="surface-card flex min-w-0 flex-col justify-between p-6 xl:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                  {lang === 'en' ? 'Seasonal Discount Density' : 'Mövsümi Endirim Sıxlığı'}
                </h2>
                <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                  {lang === 'en'
                    ? 'Discount frequency by price tier × month'
                    : 'Qiymət qrupu × Ay üzrə endirimə çıxma tezliyi'}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-[#13151a] px-3 py-1 text-[11px] font-semibold text-white">
                {lang === 'en' ? '15 Mo.' : '15 Ay'}
              </span>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-3 text-[11px] text-[var(--color-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#e8ebf0]" />{' '}
                {lang === 'en' ? 'Low' : 'Az'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#8eb2fb]" />{' '}
                {lang === 'en' ? 'Med' : 'Orta'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#4c7bf4]" />{' '}
                {lang === 'en' ? 'High' : 'Yüksək'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-[2px] bg-[#13151a]" />{' '}
                {lang === 'en' ? 'Peak (90%+)' : 'Pik (90%+)'}
              </span>
            </div>

            <div className="mt-3.5 space-y-2">
              {localizedMatrix.map((row) => (
                <div key={row.tier} className="flex items-center gap-2">
                  <span className="w-20 shrink-0 truncate text-[10px] font-medium text-[var(--color-text-secondary)]">
                    {row.displayLabel}
                  </span>
                  <div className="grid flex-1 grid-cols-15 gap-0.5 sm:gap-1">
                    {row.cells.map((cell) => {
                      let toneClass = 'bg-[#e8ebf0]';
                      if (cell.share >= 0.9) toneClass = 'bg-[#13151a]';
                      else if (cell.share >= 0.65) toneClass = 'bg-[#4c7bf4]';
                      else if (cell.onSaleCount > 0) toneClass = 'bg-[#8eb2fb]';

                      return (
                        <button
                          key={cell.ym}
                          type="button"
                          onMouseEnter={() =>
                            setHoveredCell({
                              tier: row.displayLabel,
                              month: cell.displayLabel,
                              onSaleCount: cell.onSaleCount,
                              avgDisc: cell.avgDisc,
                            })
                          }
                          onFocus={() =>
                            setHoveredCell({
                              tier: row.displayLabel,
                              month: cell.displayLabel,
                              onSaleCount: cell.onSaleCount,
                              avgDisc: cell.avgDisc,
                            })
                          }
                          onMouseLeave={() => setHoveredCell(null)}
                          aria-label={`${row.displayLabel} — ${cell.displayLabel}: ${cell.onSaleCount} ${
                            lang === 'en' ? 'games on sale' : 'oyun endirimdə'
                          }`}
                          className={`aspect-square w-full rounded-[4px] transition-transform hover:scale-110 ${toneClass}`}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center gap-2">
              <span className="w-20 shrink-0" />
              <div className="flex flex-1 items-center justify-between text-[10px] font-medium text-[var(--color-text-muted)]">
                {matrixAxisLabels.map((lbl) => (
                  <span key={lbl}>{lbl}</span>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 border-t border-[var(--color-border)] pt-2.5 text-[11px] text-[var(--color-text-secondary)]">
            {activeCellInfo ? (
              <span className="block truncate font-medium text-[var(--color-text-primary)] tabular-nums">
                {hoveredCell
                  ? lang === 'en'
                    ? 'Selected: '
                    : 'Seçilmiş ay: '
                  : lang === 'en'
                    ? 'Busiest sale wave: '
                    : 'Ən sıx endirim: '}
                {activeCellInfo.tier} · {activeCellInfo.month} —{' '}
                <strong>
                  {activeCellInfo.onSaleCount} {lang === 'en' ? 'games' : 'oyun'}
                </strong>{' '}
                (-{activeCellInfo.avgDisc}% {lang === 'en' ? 'avg' : 'orta'})
              </span>
            ) : (
              <span>{lang === 'en' ? 'No data available' : 'Məlumat yoxdur'}</span>
            )}
          </div>
        </section>

        <section className="surface-card flex min-w-0 flex-col justify-between p-6 xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                {lang === 'en' ? 'Featured Hit Games' : 'Seçilmiş Hit Oyunlar'}
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                {lang === 'en'
                  ? `By rating & review momentum (${safeIdx + 1} / ${spotlightList.length})`
                  : `Reytinq və rəy artımına görə (${safeIdx + 1} / ${spotlightList.length})`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('genres-tags')}
              className="shrink-0 text-xs font-semibold text-[var(--color-accent)] transition hover:underline"
            >
              {lang === 'en' ? 'View all' : 'Hamısına bax'}
            </button>
          </div>

          {activeSpotlight ? (
            <div className="mt-4 flex flex-1 items-center justify-center gap-2 overflow-hidden">
              {prevSpotlight && (
                <button
                  type="button"
                  onClick={() =>
                    setSpotlightIdx(
                      (safeIdx - 1 + spotlightList.length) % spotlightList.length
                    )
                  }
                  aria-label={`${lang === 'en' ? 'Previous game:' : 'Əvvəlki oyun:'} ${prevSpotlight.game.name}`}
                  className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] text-[var(--color-text-primary)] transition hover:bg-[var(--color-surface-muted)]"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => onInspectGame(activeSpotlight.game)}
                className="obsidian-card flex h-54 min-w-0 flex-1 flex-col justify-between p-4 text-left transition hover:brightness-105"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#8eb2fb]">
                      {activeSpotlight.game.uses_ai ? (
                        <Sparkles className="h-4 w-4" />
                      ) : (
                        <Gamepad2 className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {activeSpotlight.game.name}
                      </p>
                      <p className="truncate text-[11px] text-[var(--color-text-inverse-muted)]">
                        {formatCompactNum(activeSpotlight.game.total_reviews)}{' '}
                        {lang === 'en' ? 'reviews' : 'rəy'} ·{' '}
                        {tGenre(activeSpotlight.game.genres[0] ?? 'Indie', lang)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="my-1.5 h-13 w-full">
                  <svg
                    viewBox="0 0 180 52"
                    className="h-full w-full overflow-visible"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="steamSparkFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#4c7bf4" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#4c7bf4" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    {activeSpark.area && (
                      <path d={activeSpark.area} fill="url(#steamSparkFill)" />
                    )}
                    {activeSpark.line && (
                      <path
                        d={activeSpark.line}
                        fill="none"
                        stroke="#4c7bf4"
                        strokeWidth="2.2"
                        strokeLinecap="round"
                      />
                    )}
                  </svg>
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-white/10 pt-2.5 tabular-nums">
                  <div>
                    <p className="text-[10px] text-[var(--color-text-inverse-muted)]">
                      {lang === 'en' ? 'Store price' : 'Baza qiyməti'}
                    </p>
                    <p className="text-base font-bold text-white">
                      {formatPriceUsd(
                        activeSpotlight.game.initial_price > 0
                          ? activeSpotlight.game.initial_price
                          : activeSpotlight.game.price,
                        lang
                      )}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] text-[var(--color-text-inverse-muted)]">
                      {lang === 'en' ? 'Positive rating' : 'Müsbət rəy faizi'}
                    </p>
                    <p className="text-base font-bold text-[#8eb2fb]">
                      {activeSpotlight.game.positive_rate_pct}%
                    </p>
                  </div>
                </div>
              </button>

              {nextSpotlight && (
                <button
                  type="button"
                  onClick={() => setSpotlightIdx((safeIdx + 1) % spotlightList.length)}
                  aria-label={`${lang === 'en' ? 'Next game:' : 'Növbəti oyun:'} ${nextSpotlight.game.name}`}
                  className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] text-[var(--color-text-primary)] transition hover:bg-[var(--color-surface-muted)]"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          ) : (
            <p className="py-12 text-center text-xs text-[var(--color-text-secondary)]">
              {lang === 'en' ? 'No games in current slice.' : 'Cari seçimdə oyun tapılmadı.'}
            </p>
          )}
        </section>

        <section className="surface-card flex min-w-0 flex-col justify-between p-6 md:col-span-2 xl:col-span-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                {lang === 'en' ? 'Leading Genres' : 'Aparıcı Janrlar'}
              </h2>
              <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                {lang === 'en'
                  ? 'Click any genre to filter the dashboard'
                  : 'Süzgəcləmək üçün janrın üzərinə klikləyin'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('genres-tags')}
              className="shrink-0 text-xs font-semibold text-[var(--color-accent)] transition hover:underline"
            >
              {lang === 'en' ? 'View all' : 'Hamısına bax'}
            </button>
          </div>

          <ul className="mt-4 divide-y divide-[var(--color-border)]">
            {topGenres.map((item, idx) => {
              const selected = activeGenre === item.rawGenre;
              return (
                <li key={item.rawGenre}>
                  <button
                    type="button"
                    onClick={() => onSelectGenre(item.rawGenre)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2.5 text-left transition ${
                      selected ? 'bg-[#eef3ff]' : 'hover:bg-[var(--color-canvas-subtle)]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                          idx === 0
                            ? 'bg-[#13151a] text-white'
                            : idx === 1
                              ? 'bg-[#4c7bf4] text-white'
                              : idx === 2
                                ? 'bg-[#8eb2fb] text-[#111318]'
                                : 'bg-[var(--color-surface-muted)] text-[var(--color-text-primary)]'
                        }`}
                      >
                        {item.code}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                          {item.genre}
                        </p>
                        <p className="truncate text-[11px] text-[var(--color-text-secondary)] tabular-nums">
                          {item.count.toLocaleString()} {lang === 'en' ? 'games' : 'oyun'} (
                          {item.sharePct.toFixed(0)}%) ·{' '}
                          {lang === 'en' ? 'Median:' : 'Median:'} ${item.medPrice.toFixed(2)}
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right tabular-nums">
                      <p className="text-sm font-bold text-[var(--color-text-primary)]">
                        {item.medPositive.toFixed(1)}%
                      </p>
                      <p className="text-[11px] font-medium text-[var(--color-positive)]">
                        {lang === 'en' ? 'positive' : 'müsbət rəy'}
                      </p>
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </div>
  );
}
