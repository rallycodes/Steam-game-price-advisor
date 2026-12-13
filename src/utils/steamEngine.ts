import type { SteamFilterState, SteamGameRecord } from '../types/steam';
import { tGenre, tTag, tTier } from './steamLocale';

export function applySteamFilters(
  games: SteamGameRecord[],
  filters: SteamFilterState
): SteamGameRecord[] {
  const q = filters.search.trim().toLowerCase();

  return games.filter((g) => {
    if (g.release_year > 0) {
      if (g.release_year < filters.yearFrom || g.release_year > filters.yearTo) return false;
    }
    if (filters.genres.length > 0 && !filters.genres.some((gn) => g.genres.includes(gn))) {
      return false;
    }
    if (filters.tags.length > 0 && !filters.tags.some((tg) => g.tags.includes(tg))) {
      return false;
    }
    if (filters.priceTiers.length > 0 && !filters.priceTiers.includes(g.price_tier)) {
      return false;
    }
    if (filters.platform === 'multi' && g.platformCount < 2) return false;
    if (filters.platform === 'mac' && !g.mac) return false;
    if (filters.platform === 'linux' && !g.linux) return false;
    if (filters.indieFilter === 'indie' && !g.is_indie) return false;
    if (filters.indieFilter === 'studio' && g.is_indie) return false;
    if (filters.aiFilter === 'ai' && !g.uses_ai) return false;
    if (filters.aiFilter === 'non-ai' && g.uses_ai) return false;

    if (q) {
      const hay = [
        g.app_id,
        g.name,
        g.developers,
        g.publishers,
        g.price_tier,
        tTier(g.price_tier, 'en'),
        ...g.genres,
        ...g.genres.map((gn) => tGenre(gn, 'az')),
        ...g.tags,
        ...g.tags.map((tg) => tTag(tg, 'az')),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function exportGamesToCsv(
  games: SteamGameRecord[],
  filename = 'steam_bazar_analizi.csv'
): void {
  const headers = [
    'app_id',
    'oyun_adi',
    'buraxilis_ili',
    'qiymet_usd',
    'qiymet_kateqoriyasi',
    'musbet_rey_faizi',
    'umumi_reyler',
    'texmini_sahibler',
    'pik_aktiv_oyuncu',
    'orta_oyun_saati',
    'janrlar',
    'teqler',
    'indi_oyunu',
    'si_istifadesi',
  ];

  const escape = (val: string | number | boolean) => {
    const s = String(val);
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = games.map((g) =>
    [
      g.app_id,
      g.name,
      g.release_year,
      g.price.toFixed(2),
      g.price_tier,
      g.positive_rate_pct,
      g.total_reviews,
      g.estimated_owners_mid,
      g.peak_ccu,
      g.avg_playtime_hrs,
      g.genres.map((gn) => tGenre(gn, 'az')).join('|'),
      g.tags.map((tg) => tTag(tg, 'az')).join('|'),
      g.is_indie ? 'Bəli' : 'Xeyr',
      g.uses_ai ? 'Bəli' : 'Xeyr',
    ]
      .map(escape)
      .join(',')
  );

  const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function mean(vals: number[]): number {
  if (vals.length === 0) return 0;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function median(vals: number[]): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1] + s[mid]) / 2 : s[mid];
}

export function percentile(vals: number[], p: number): number {
  if (vals.length === 0) return 0;
  const s = [...vals].sort((a, b) => a - b);
  const idx = (s.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}
