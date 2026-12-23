import { useMemo, useState } from 'react';
import { DollarSign, Layers, Percent, RotateCcw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import { KpiCard } from '../components/KpiCard';
import type { PriceTierKey, SteamGameRecord, SteamPrecomputedBundle } from '../types/steam';
import { mean, median, percentile } from '../utils/steamEngine';
import { tTier, tTierShort, type Lang } from '../utils/steamLocale';

interface PricingPageProps {
  bundle: SteamPrecomputedBundle;
  filteredGames: SteamGameRecord[];
  isFiltered: boolean;
  lang: Lang;
  onResetFilters: () => void;
}

const TIER_ORDER: PriceTierKey[] = [
  'Büdcə ($0.01–$9.99)',
  'İndi Standart ($10–$19.99)',
  'Orta / AA ($20–$39.99)',
  'Premium / AAA ($40+)',
];

export function PricingPage({
  bundle,
  filteredGames,
  isFiltered,
  lang,
  onResetFilters,
}: PricingPageProps) {
  const [tierMetric, setTierMetric] = useState<'medPositivePct' | 'medReviews'>('medPositivePct');

  const stats = useMemo(() => {
    if (!isFiltered) {
      return {
        meanPrice: bundle.fullStats.meanPaidPrice,
        medPrice: bundle.fullStats.medianPaidPrice,
        p25: bundle.fullStats.p25PaidPrice,
        p75: bundle.fullStats.p75PaidPrice,
        discShare: bundle.historyStats.discountedSharePct,
        avgDisc: bundle.historyStats.avgDiscountPct,
      };
    }

    const paid = filteredGames.filter((g) => g.price > 0).map((g) => g.price);
    return {
      meanPrice: mean(paid),
      medPrice: median(paid),
      p25: percentile(paid, 0.25),
      p75: percentile(paid, 0.75),
      discShare: bundle.historyStats.discountedSharePct,
      avgDisc: bundle.historyStats.avgDiscountPct,
    };
  }, [bundle, filteredGames, isFiltered]);

  const byTier = useMemo(() => {
    if (!isFiltered) {
      return bundle.priceTiers.map((t) => ({
        ...t,
        displayTier: tTier(t.tier, lang),
        displayShort: tTierShort(t.tier, lang),
      }));
    }
    return TIER_ORDER.map((tier) => {
      const sub = filteredGames.filter((g) => g.price_tier === tier);
      const rev = sub.filter((g) => g.total_reviews >= 10);
      return {
        tier,
        short: tier,
        displayTier: tTier(tier, lang),
        displayShort: tTierShort(tier, lang),
        count: sub.length,
        pct: (sub.length / Math.max(filteredGames.length, 1)) * 100,
        medPositivePct:
          rev.length > 0 ? Number(median(rev.map((g) => g.positive_rate_pct)).toFixed(1)) : 0,
        medReviews: rev.length > 0 ? Math.round(median(rev.map((g) => g.total_reviews))) : 0,
        medPlaytimeHrs: 0,
      };
    }).filter((d) => d.count > 0);
  }, [bundle.priceTiers, filteredGames, isFiltered, lang]);

  const yearlyReleases = useMemo(() => {
    return Object.entries(bundle.macro.releasesByYear)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([year, count]) => ({ year, count }));
  }, [bundle.macro.releasesByYear]);

  if (isFiltered && filteredGames.length === 0) {
    return (
      <div className="surface-card p-12 text-center text-sm text-[var(--color-text-secondary)]">
        <p>{lang === 'en' ? 'No games match the active filters.' : 'Cari filtrlərə uyğun oyun tapılmadı.'}</p>
        <button
          type="button"
          onClick={onResetFilters}
          className="btn-dark-pill mt-4 inline-flex h-9 items-center gap-2 px-4 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{lang === 'en' ? 'Reset filters' : 'Filtrləri sıfırla'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard
          title={lang === 'en' ? 'Average Paid Price' : 'Orta Ödənişli Qiymət'}
          value={`$${stats.meanPrice.toFixed(2)}`}
          unit="USD"
          subtitle={
            lang === 'en'
              ? `Median retail: $${stats.medPrice.toFixed(2)} (${isFiltered ? 'filtered slice' : `${bundle.macro.paidGames.toLocaleString()} paid games`})`
              : `Median baza qiymət: $${stats.medPrice.toFixed(2)} (${isFiltered ? 'filtr kəsimi' : `${bundle.macro.paidGames.toLocaleString()} ödənişli oyun`})`
          }
          icon={DollarSign}
        />
        <KpiCard
          title={lang === 'en' ? 'Core 50% Price Range' : 'Orta 50% Qiymət Aralığı'}
          value={`$${stats.p25.toFixed(2)} – $${stats.p75.toFixed(2)}`}
          subtitle={
            lang === 'en'
              ? '25th to 75th percentile of paid Steam games'
              : 'Ödənişli oyunların 25-ci – 75-ci faiz diapazonu'
          }
          icon={Layers}
        />
        <KpiCard
          title={lang === 'en' ? 'Average Discount Depth' : 'Orta Endirim Dərinliyi'}
          value={`-${stats.avgDisc.toFixed(1)}%`}
          pillBadge={
            lang === 'en'
              ? `${stats.discShare.toFixed(0)}% of months on sale`
              : `Ayların ${stats.discShare.toFixed(0)}%-də endirimdə`
          }
          pillTone="dark"
          subtitle={
            lang === 'en'
              ? 'Average price drop during sales (13,119 monthly records)'
              : 'Endirim vaxtı orta qiymət düşüşü (651 oyun · 13,119 ay)'
          }
          icon={Percent}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <ChartCard
          variant="dark"
          title={lang === 'en' ? 'Performance by Price Tier' : 'Qiymət Səviyyəsinə görə Performans'}
          subtitle={
            tierMetric === 'medPositivePct'
              ? lang === 'en'
                ? 'Median positive review ratio (%) per price tier'
                : 'Hər qiymət qrupunda median müsbət rəy faizi (%)'
              : lang === 'en'
                ? 'Median total reviews per price tier'
                : 'Hər qiymət qrupunda median ümumi rəy sayı'
          }
          className="xl:col-span-7"
          rightSlot={
            <div className="inline-flex items-center rounded-full bg-white/10 p-1 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setTierMetric('medPositivePct')}
                className={`rounded-full px-3 py-1 transition ${
                  tierMetric === 'medPositivePct'
                    ? 'bg-white text-[#13151a]'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {lang === 'en' ? 'Positive %' : 'Müsbət Rəy %'}
              </button>
              <button
                type="button"
                onClick={() => setTierMetric('medReviews')}
                className={`rounded-full px-3 py-1 transition ${
                  tierMetric === 'medReviews'
                    ? 'bg-white text-[#13151a]'
                    : 'text-white/70 hover:text-white'
                }`}
              >
                {lang === 'en' ? 'Median Reviews' : 'Median Rəy Sayı'}
              </button>
            </div>
          }
        >
          <div className="h-72 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={byTier} margin={{ top: 12, right: 12, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" vertical={false} />
                <XAxis
                  dataKey="displayShort"
                  tick={{ fontSize: 11, fill: '#cbd5e1', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) =>
                    tierMetric === 'medPositivePct' ? `${v}%` : Number(v).toLocaleString()
                  }
                  tick={{ fontSize: 11, fill: '#9aa2b3' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as (typeof byTier)[number];
                    return (
                      <div className="rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[#111318] shadow-lg tabular-nums">
                        <p>
                          {row.displayTier} ({row.count.toLocaleString()}{' '}
                          {lang === 'en' ? 'games' : 'oyun'})
                        </p>
                        <p className="mt-0.5 text-[var(--color-accent)]">
                          {lang === 'en' ? 'Positive:' : 'Müsbət rəy:'} {row.medPositivePct}% ·{' '}
                          {lang === 'en' ? 'Median:' : 'Median rəy:'}{' '}
                          {row.medReviews.toLocaleString()}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey={tierMetric} radius={[10, 10, 4, 4]} barSize={46}>
                  {byTier.map((entry, idx) => (
                    <Cell
                      key={entry.tier}
                      fill={idx === 2 ? '#4c7bf4' : idx === 1 ? '#8eb2fb' : '#64748b'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title={
            lang === 'en'
              ? 'Annual Steam Release Surge (2018–2026)'
              : 'İllik Steam Buraxılış Partlayışı (2018–2026)'
          }
          subtitle={
            lang === 'en'
              ? `Yearly release growth across all ${bundle.macro.totalCatalogGames.toLocaleString()} games`
              : `Bütün ${bundle.macro.totalCatalogGames.toLocaleString()} oyunlu kataloqda illik rəqabət artımı`
          }
          className="xl:col-span-5"
        >
          <div className="h-52 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={yearlyReleases} margin={{ top: 8, right: 8, left: -12, bottom: 2 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e8ebf0" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#636b7c' }} axisLine={false} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  tick={{ fontSize: 11, fill: '#636b7c' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f2f4f7' }}
                  formatter={(v: unknown) => [
                    `${Number(v).toLocaleString()} ${lang === 'en' ? 'new games' : 'yeni oyun'}`,
                    lang === 'en' ? 'Releases' : 'Buraxılış',
                  ]}
                  contentStyle={{ borderRadius: '12px', border: '1px solid #e8ebf0', fontSize: '12px' }}
                />
                <Bar dataKey="count" radius={[6, 6, 0, 0]} barSize={26}>
                  {yearlyReleases.map((entry) => (
                    <Cell
                      key={entry.year}
                      fill={entry.year === '2026' ? '#13151a' : entry.year >= '2024' ? '#4c7bf4' : '#8eb2fb'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-3 rounded-xl bg-[var(--color-canvas-subtle)] p-3 text-xs text-[var(--color-text-secondary)] tabular-nums">
            {lang === 'en' ? (
              <>
                <strong className="text-[var(--color-text-primary)]">Saturation insight:</strong>{' '}
                Out of {bundle.macro.modern2021Plus.toLocaleString()} games released in 2021–2026,{' '}
                <strong className="text-[var(--color-accent)]">
                  {((bundle.macro.modern2021Under50Reviews / bundle.macro.modern2021Plus) * 100).toFixed(1)}%
                </strong>{' '}
                never crossed 50 reviews.
              </>
            ) : (
              <>
                <strong className="text-[var(--color-text-primary)]">Doyma faktı:</strong>{' '}
                2021–2026-cı illərdə çıxan {bundle.macro.modern2021Plus.toLocaleString()} oyunun{' '}
                <strong className="text-[var(--color-accent)]">
                  {((bundle.macro.modern2021Under50Reviews / bundle.macro.modern2021Plus) * 100).toFixed(1)}%
                </strong>
                -i 50 rəy həddini keçə bilməyib.
              </>
            )}
          </p>
        </ChartCard>
      </div>
    </div>
  );
}
