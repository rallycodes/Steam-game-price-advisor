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

const GENRE_MAP_AZ: Record<string, string> = {
  Indie: 'İndi (Indie)',
  Action: 'Ekşn',
  Adventure: 'Macəra',
  Simulation: 'Simulyasiya',
  RPG: 'RPG (Rol Oyunu)',
  Strategy: 'Strategiya',
  Casual: 'Kasual',
  'Early Access': 'Erkən Çıxış',
  'Free To Play': 'Pulsuz Oyun',
  'Massively Multiplayer': 'MMO (Çoxoyunçulu)',
  Sports: 'İdman',
  Racing: 'Yarış',
  Violent: 'Sərt Məzmun',
  Gore: 'Ekstremal Ekşn',
  'Design & Illustration': 'Dizayn və İllüstrasiya',
  Utilities: 'Utilitlər',
  Education: 'Təhsil',
  'Video Production': 'Video İstehsalı',
  'Audio Production': 'Audio İstehsalı',
  'Game Development': 'Oyun İnkişafı',
  'Software Training': 'Proqram Təlimi',
  'Animation & Modeling': 'Animasiya və Modelləşdirmə',
  'Web Publishing': 'Veb Nəşriyyat',
  'Photo Editing': 'Foto Redaktə',
};

const TAG_MAP_AZ: Record<string, string> = {
  Singleplayer: 'Təkoyunçulu',
  Action: 'Ekşn',
  Adventure: 'Macəra',
  Multiplayer: 'Çoxoyunçulu',
  RPG: 'RPG',
  Simulation: 'Simulyasiya',
  'Story Rich': 'Güclü Süjet',
  Strategy: 'Strategiya',
  Exploration: 'Kəşfiyyat',
  'First-Person': 'Birinci Şəxs',
  Indie: 'İndi (Indie)',
  'Open World': 'Açıq Dünya',
  Atmospheric: 'Atmosferik',
  Casual: 'Kasual',
  '2D': '2D Qrafika',
  '3D': '3D Qrafika',
  'Co-op': 'Kooperativ (Co-op)',
  Sandbox: 'Sərbəst Dünya (Sandbox)',
  Shooter: 'Atıcı (Shooter)',
  'Third Person': 'Üçüncü Şəxs',
  'Pixel Graphics': 'Piksel Qrafika',
  'Online Co-Op': 'Onlayn Co-op',
  'Action-Adventure': 'Ekşn-Macəra',
  Cute: 'Şirin Üslub',
  FPS: 'FPS (Birinci Şəxs Atıcı)',
  Roguelike: 'Roguelike',
  Roguelite: 'Roguelite',
  'Action Roguelike': 'Ekşn Roguelike',
  Deckbuilder: 'Kart Qurma (Deckbuilder)',
  Survival: 'Sağqalma (Survival)',
  Horror: 'Qorxu (Horror)',
  'Psychological Horror': 'Psixoloji Qorxu',
  Puzzle: 'Tapmaca (Puzzle)',
  Platformer: 'Platformer',
  '2D Platformer': '2D Platformer',
  Anime: 'Anime Üslubu',
  Fantasy: 'Fentezi',
  'Sci-fi': 'Elmi Fantastika',
  Comedy: 'Komediya',
  Funny: 'Əyləncəli',
  Building: 'Tikinti',
  Crafting: 'Sənətkarlıq (Crafting)',
  Management: 'İdarəetmə',
  'City Builder': 'Şəhər Qurma',
  'Turn-Based': 'Növbəli Sistem',
  'Turn-Based Combat': 'Növbəli Döyüş',
  'Early Access': 'Erkən Çıxış',
  'Great Soundtrack': 'Güclü Musiqi',
  Relaxing: 'Rahatladıcı (Cozy)',
  Colorful: 'Rəngarəng',
  Difficult: 'Çətin Mexanika',
  'Replay Value': 'Təkrar Oynanma',
  'Character Customization': 'Personaj Fərdiləşdirmə',
  'Female Protagonist': 'Qadın Baş Qəhrəman',
  'Family Friendly': 'Ailə Dostu',
  'Point & Click': 'Point & Click',
  Arcade: 'Arkad',
  PvP: 'PvP (Oyunçuya Qarşı)',
  PvE: 'PvE (Ətraf Mühitə Qarşı)',
  'Souls-like': 'Souls-like',
  Metroidvania: 'Metroidvania',
  'Visual Novel': 'Vizual Roman',
  'Card Game': 'Kart Oyunu',
  VR: 'VR (Virtual Reallıq)',
  'Free to Play': 'Pulsuz',
  Realistic: 'Realist Qrafika',
  Stealth: 'Gizlilik (Stealth)',
  'Tower Defense': 'Qala Müdafiəsi',
  'Base Building': 'Baza Qurma',
  'Hack and Slash': 'Hack and Slash',
  'Top-Down': 'Yuxarıdan Görünüş',
  'Choices Matter': 'Seçimlər Önəmlidir',
  'Dark Fantasy': 'Qaranlıq Fentezi',
  Mystery: 'Sirr / Detektiv',
  Retro: 'Retro',
};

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
  'Büdcə ($0.01–$9.99)': 'Ekonom ($0.01–$9.99)',
  'İndi Standart ($10–$19.99)': 'Standart / İndi ($10–$19.99)',
  'Orta / AA ($20–$39.99)': 'Orta / AA ($20–$39.99)',
  'Premium / AAA ($40+)': 'Premium / AAA ($40+)',
};

const TIER_MATRIX_AZ_DISPLAY: Record<string, string> = {
  'Büdcə ($1–$9)': 'Ekonom ($1–$9)',
  'İndi ($10–$19)': 'Standart ($10–$19)',
};

export const tGenre = (g: string, lang: Lang = 'az'): string =>
  lang === 'en' ? g : (GENRE_MAP_AZ[g] ?? g);

export const tTag = (t: string, lang: Lang = 'az'): string =>
  lang === 'en' ? t.replaceAll('_', ' ') : (TAG_MAP_AZ[t] ?? t);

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
