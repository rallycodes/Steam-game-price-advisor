import { useMemo } from 'react';
import { Eye, RotateCcw } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChartCard } from '../components/ChartCard';
import type { SteamGameRecord, SteamPrecomputedBundle } from '../types/steam';
import { formatCompactNum, formatPriceUsd, tGenre, tTag, type Lang } from '../utils/steamLocale';
import { median } from '../utils/steamEngine';

interface GenresTagsPageProps {
  bundle: SteamPrecomputedBundle;
  filteredGames: SteamGameRecord[];
  isFiltered: boolean;
  lang: Lang;
  onInspectGame: (game: SteamGameRecord) => void;
  onResetFilters: () => void;
}

export function GenresTagsPage({
  bundle,
  filteredGames,
  isFiltered,
  lang,
  onInspectGame,
  onResetFilters,
}: GenresTagsPageProps) {
  const tagStats = useMemo(() => {
    if (!isFiltered) {
      return bundle.tagsSummary.map((t) => ({
        rawTag: t.tag,
        tag: tTag(t.tag, lang),
        count: t.count,
        pct: t.pct,
        medPositive: t.medPositive,
        medPrice: t.medPrice,
      }));
    }

    const map: Record<string, SteamGameRecord[]> = {};
    filteredGames.forEach((g) => {
      g.tags.forEach((t) => {
        (map[t] ??= []).push(g);
      });
    });
    return Object.entries(map)
      .map(([tag, rows]) => {
        const rev = rows.filter((r) => r.total_reviews >= 10);
        const paid = rows.filter((r) => r.price > 0);
        return {
          rawTag: tag,
          tag: tTag(tag, lang),
          count: rows.length,
          pct:
            filteredGames.length > 0
              ? Number(((rows.length / filteredGames.length) * 100).toFixed(1))
              : 0,
          medPositive:
            rev.length > 0
              ? Number(median(rev.map((r) => r.positive_rate_pct)).toFixed(1))
              : 0,
          medPrice: paid.length > 0 ? Number(median(paid.map((r) => r.price)).toFixed(2)) : 0,
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [bundle.tagsSummary, filteredGames, isFiltered, lang]);

  const genreMatrix = useMemo(() => {
    if (!isFiltered) {
      return bundle.genresSummary.map((g) => ({
        genre: tGenre(g.genre, lang),
        count: g.count,
        sharePct: g.sharePct,
        medPrice: g.medPrice,
        medPositive: g.medPositive,
        medReviews: g.medReviews,
        aiPct: g.aiPct,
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
          genre: tGenre(genre, lang),
          count: rows.length,
          sharePct:
            filteredGames.length > 0 ? (rows.length / filteredGames.length) * 100 : 0,
          medPrice: paid.length > 0 ? median(paid.map((r) => r.price)) : 0,
          medPositive: rev.length > 0 ? median(rev.map((r) => r.positive_rate_pct)) : 0,
          medReviews: rev.length > 0 ? median(rev.map((r) => r.total_reviews)) : 0,
          aiPct: (rows.filter((r) => r.uses_ai).length / rows.length) * 100,
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [bundle.genresSummary, filteredGames, isFiltered, lang]);

  const topGames = useMemo(
    () => [...filteredGames].sort((a, b) => b.total_reviews - a.total_reviews).slice(0, 8),
    [filteredGames]
  );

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
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <ChartCard
          title={lang === 'en' ? 'Top 12 Steam Tags' : 'Ən Populyar 12 Oyun Teqi'}
          subtitle={
            isFiltered
              ? lang === 'en'
                ? 'Share of matching games carrying each tag (%)'
                : 'Seçilmiş oyunların neçə faizində bu teqin işləndiyi'
              : lang === 'en'
                ? 'Share across the entire 155,369-game catalog (%)'
                : 'Bütün 155,369 oyunlu kataloqda teqlərin payı (%)'
          }
          className="xl:col-span-5"
        >
          <div className="h-88 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={tagStats.slice(0, 12)}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 6, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e8ebf0" horizontal={false} />
                <XAxis
                  type="number"
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fontSize: 11, fill: '#636b7c' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="tag"
                  width={136}
                  tick={{ fontSize: 11, fill: '#111318', fontWeight: 500 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#f2f4f7' }}
                  content={({ active, payload }) => {
                    if (!active || !payload?.length) return null;
                    const row = payload[0].payload as (typeof tagStats)[number];
                    return (
                      <div className="rounded-xl bg-[#13151a] px-3 py-2 text-xs text-white shadow-lg tabular-nums">
                        <p className="font-semibold">{row.tag}</p>
                        <p className="text-[#8eb2fb]">
                          {row.pct}% ({row.count.toLocaleString()}{' '}
                          {lang === 'en' ? 'games' : 'oyun'}) ·{' '}
                          {lang === 'en' ? 'Median:' : 'Median:'} ${row.medPrice.toFixed(2)} ·{' '}
                          {row.medPositive}% {lang === 'en' ? 'positive' : 'müsbət'}
                        </p>
                      </div>
                    );
                  }}
                />
                <Bar dataKey="pct" fill="#4c7bf4" radius={[0, 6, 6, 0]} barSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard
          title={lang === 'en' ? 'Genre Performance Matrix' : 'Janrlar üzrə Performans Matrisi'}
          subtitle={
            isFiltered
              ? lang === 'en'
                ? 'Genre metrics for the current filtered slice'
                : 'Filtr kəsimi üzrə janr göstəriciləri'
              : lang === 'en'
                ? 'Volume, median price, positive ratio & AI adoption across all 155,369 games'
                : 'Tam 155,369 oyunlu kataloq üzrə janrların sayı, median qiymət, müsbət rəy və Sİ payı'
          }
          className="xl:col-span-7"
        >
          <div className="max-h-88 overflow-auto">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 bg-[var(--color-canvas-subtle)] text-[11px] font-semibold text-[var(--color-text-secondary)]">
                <tr>
                  <th className="rounded-l-lg px-3 py-2.5">{lang === 'en' ? 'Genre' : 'Janr'}</th>
                  <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Games' : 'Oyun Sayı'}</th>
                  <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Median Price' : 'Median Qiymət'}</th>
                  <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Positive %' : 'Müsbət Rəy'}</th>
                  <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Median Rev.' : 'Median Rəy'}</th>
                  <th className="rounded-r-lg px-3 py-2.5 text-right">{lang === 'en' ? 'AI %' : 'Sİ %'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border)]">
                {genreMatrix.slice(0, 12).map((g) => (
                  <tr key={g.genre} className="hover:bg-[var(--color-canvas-subtle)]">
                    <td className="px-3 py-2.5 font-semibold text-[var(--color-text-primary)]">
                      {g.genre}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[var(--color-text-secondary)] tabular-nums">
                      {g.count.toLocaleString()} ({g.sharePct.toFixed(1)}%)
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold text-[var(--color-text-primary)] tabular-nums">
                      ${g.medPrice.toFixed(2)}
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[var(--color-positive)] tabular-nums">
                      {g.medPositive.toFixed(1)}%
                    </td>
                    <td className="px-3 py-2.5 text-right font-semibold text-[var(--color-accent)] tabular-nums">
                      {Math.round(g.medReviews).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5 text-right text-[var(--color-text-secondary)] tabular-nums">
                      {g.aiPct.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </ChartCard>
      </div>

      <ChartCard
        title={
          isFiltered
            ? lang === 'en'
              ? `Matching Games (${filteredGames.length.toLocaleString()} matches)`
              : `Seçilmiş Oyunlar (${filteredGames.length.toLocaleString()} uyğun)`
            : lang === 'en'
              ? 'Top 8 Most Reviewed Steam Games'
              : 'Ən Çox Rəy Almış 8 Steam Oyunu'
        }
        subtitle={
          lang === 'en'
            ? 'Click any game to inspect monthly price & discount history'
            : 'Aylıq qiymət və endirim tarixçəsinə baxmaq üçün istənilən oyuna klikləyin'
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--color-border)] bg-[var(--color-canvas-subtle)] text-[11px] font-semibold text-[var(--color-text-secondary)]">
              <tr>
                <th className="px-3 py-2.5">{lang === 'en' ? 'Game' : 'Oyun Adı'}</th>
                <th className="px-3 py-2.5">{lang === 'en' ? 'Genres & Tags' : 'Janr və Teqlər'}</th>
                <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Release' : 'Buraxılış'}</th>
                <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Price' : 'Qiymət'}</th>
                <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Positive' : 'Müsbət Rəy'}</th>
                <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Reviews' : 'Ümumi Rəy'}</th>
                <th className="px-3 py-2.5 text-right">{lang === 'en' ? 'Details' : 'Ətraflı'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {topGames.map((g) => (
                <tr
                  key={g.app_id}
                  onClick={() => onInspectGame(g)}
                  className="cursor-pointer transition hover:bg-[var(--color-canvas-subtle)]"
                >
                  <td className="px-3 py-2.5">
                    <div className="font-semibold text-[var(--color-text-primary)]">{g.name}</div>
                    <div className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {g.developers || g.publishers || (lang === 'en' ? 'Independent' : 'Müstəqil')}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[var(--color-text-secondary)]">
                    <div className="font-medium text-[var(--color-text-primary)]">
                      {g.genres.slice(0, 2).map((gn) => tGenre(gn, lang)).join(' · ') || '—'}
                    </div>
                    <div className="text-[11px]">
                      {g.tags.slice(0, 3).map((t) => tTag(t, lang)).join(' · ') || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-[var(--color-text-secondary)] tabular-nums">
                    {g.release_year || '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-bold text-[var(--color-text-primary)] tabular-nums">
                    {formatPriceUsd(g.initial_price > 0 ? g.initial_price : g.price, lang)}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[var(--color-positive)] tabular-nums">
                    {g.total_reviews > 0 ? `${g.positive_rate_pct}%` : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-right font-semibold text-[var(--color-accent)] tabular-nums">
                    {formatCompactNum(g.total_reviews)}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onInspectGame(g);
                      }}
                      className="btn-light-pill inline-flex h-8 items-center gap-1 px-3 text-[11px]"
                    >
                      <Eye className="h-3 w-3" /> {lang === 'en' ? 'View' : 'Bax'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ChartCard>
    </div>
  );
}
