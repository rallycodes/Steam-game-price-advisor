import type { PriceTierKey } from '../types/steam';

export type Lang = 'az' | 'en';

export const MONTH_SHORT_AZ = [
  'Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn',
  'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek',
];

export const MONTH_SHORT_EN = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const MONTH_FULL_AZ = [
  'Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'İyun',
  'İyul', 'Avqust', 'Sentyabr', 'Oktyabr', 'Noyabr', 'Dekabr',
];

export const MONTH_FULL_EN = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const TIER_EN_MAP: Record<PriceTierKey, { full: string; short: string }> = {
  'Pulsuz ($0)': { full: 'Free ($0)', short: 'Free ($0)' },
  'Büdcə ($0.01–$9.99)': { full: 'Budget ($0.01–$9.99)', short: 'Budget ($1–$9)' },
  'İndi Standart ($10–$19.99)': { full: 'Indie Standard ($10–$19.99)', short: 'Indie ($10–$19)' },
  'Orta / AA ($20–$39.99)': { full: 'Mid-Tier / AA ($20–$39.99)', short: 'Mid ($20–$39)' },
  'Premium / AAA ($40+)': { full: 'Premium / AAA ($40+)', short: 'AAA ($40+)' },
};

const TIER_SHORT_EN_BY_AZ_LABEL: Record<string, string> = {
  'Büdcə ($1–$9)': 'Budget ($1–$9)',
  'İndi ($10–$19)': 'Indie ($10–$19)',
  'Orta ($20–$39)': 'Mid ($20–$39)',
  'AAA ($40+)': 'AAA ($40+)',
  Pulsuz: 'Free',
};

const TIER_AZ_DISPLAY: Record<PriceTierKey, string> = {
  'Pulsuz ($0)': 'Pulsuz ($0)',
  'Büdcə ($0.01–$9.99)': 'Aşağı büdcəli ($0.01–$9.99)',
  'İndi Standart ($10–$19.99)': 'Indie Standart ($10–$19.99)',
  'Orta / AA ($20–$39.99)': 'Orta səviyyə / AA ($20–$39.99)',
  'Premium / AAA ($40+)': 'Premium / AAA ($40+)',
};

const TIER_MATRIX_AZ_DISPLAY: Record<string, string> = {
  'Büdcə ($1–$9)': 'Aşağı büdcəli ($1–$9)',
  'İndi ($10–$19)': 'Indie Standart ($10–$19)',
  'Orta ($20–$39)': 'Orta səviyyə / AA ($20–$39)',
};

export const tGenre = (g: string, _lang: Lang = 'az'): string => g;

export const tTag = (t: string, _lang: Lang = 'az'): string => t.replaceAll('_', ' ');

export const tTier = (tier: PriceTierKey, lang: Lang = 'az'): string =>
  lang === 'en' ? (TIER_EN_MAP[tier]?.full ?? tier) : (TIER_AZ_DISPLAY[tier] ?? tier);

export const tTierShort = (tier: PriceTierKey, lang: Lang = 'az'): string => {
  if (lang === 'en') return TIER_EN_MAP[tier]?.short ?? tier;
  if (tier === 'Pulsuz ($0)') return 'Pulsuz';
  if (tier === 'Büdcə ($0.01–$9.99)') return '$1–$9.99';
  if (tier === 'İndi Standart ($10–$19.99)') return '$10–$19.99';
  if (tier === 'Orta / AA ($20–$39.99)') return '$20–$39.99';
  return '$40+';
};

export const tMatrixLabel = (azLabel: string, lang: Lang = 'az'): string =>
  lang === 'en'
    ? (TIER_SHORT_EN_BY_AZ_LABEL[azLabel] ?? azLabel)
    : (TIER_MATRIX_AZ_DISPLAY[azLabel] ?? azLabel);

export function getMonthShort(monthNum: number, lang: Lang = 'az'): string {
  const arr = lang === 'en' ? MONTH_SHORT_EN : MONTH_SHORT_AZ;
  return arr[monthNum - 1] ?? String(monthNum);
}

export function getMonthFull(monthNum: number, lang: Lang = 'az'): string {
  const arr = lang === 'en' ? MONTH_FULL_EN : MONTH_FULL_AZ;
  return arr[monthNum - 1] ?? String(monthNum);
}

export function formatYearMonth(ym: string, lang: Lang = 'az'): string {
  const [y, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!y || !m) return ym;
  return `${getMonthShort(m, lang)} ${y}`;
}

export function formatYearMonthShort(ym: string, lang: Lang = 'az'): string {
  const [y, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!y || !m) return ym;
  return `${getMonthShort(m, lang)} '${y.slice(2)}`;
}

// Keep backwards alias cleanly if referenced directly
export const formatYearMonthAz = (ym: string): string => formatYearMonth(ym, 'az');

export function formatPriceUsd(n: number, lang: Lang = 'az'): string {
  if (n === 0) return lang === 'en' ? 'Free ($0)' : 'Pulsuz ($0)';
  return `$${n.toFixed(2)}`;
}

export function formatCompactNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

export function formatPlaytimeHours(minutes: number, lang: Lang = 'az'): string {
  if (minutes <= 0) return lang === 'en' ? '0 hrs' : '0 saat';
  const hrs = minutes / 60;
  if (hrs < 1) return `${Math.round(minutes)} ${lang === 'en' ? 'min' : 'dəq'}`;
  return `${hrs.toFixed(1)} ${lang === 'en' ? 'hrs' : 'saat'}`;
}
