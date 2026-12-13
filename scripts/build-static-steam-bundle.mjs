import fs from 'node:fs';
import path from 'node:path';

const RAW_GAMES = 'c:/Users/RAUL/Downloads/steam_dataset/games.csv';
const RAW_HISTORY = 'c:/Users/RAUL/Downloads/steam_price_history.csv';
const OUT_DIR = path.resolve('c:/Users/RAUL/Downloads/AI job market/dashboard/public/data');

const MONTH_SHORT_AZ = [
  'Yan', 'Fev', 'Mar', 'Apr', 'May', 'İyn',
  'İyl', 'Avq', 'Sen', 'Okt', 'Noy', 'Dek',
];

const MONTH_MAP = {
  Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
  Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
};

const PRICE_TIERS_ORDERED = [
  { key: 'Pulsuz ($0)', short: 'Pulsuz', anchor: 0 },
  { key: 'Büdcə ($0.01–$9.99)', short: '$1–$9.99', anchor: 7.99 },
  { key: 'İndi Standart ($10–$19.99)', short: '$10–$19.99', anchor: 14.99 },
  { key: 'Orta / AA ($20–$39.99)', short: '$20–$39.99', anchor: 24.99 },
  { key: 'Premium / AAA ($40+)', short: '$40+', anchor: 49.99 },
];

function parseCsvStream(filePath, onRow) {
  return new Promise((resolve, reject) => {
    const stream = fs.createReadStream(filePath, {
      encoding: 'utf8',
      highWaterMark: 1024 * 1024,
    });
    let row = [];
    let field = '';
    let inQuotes = false;
    let prevCR = false;
    let header = null;

    stream.on('data', (chunk) => {
      for (let i = 0; i < chunk.length; i++) {
        const ch = chunk[i];
        if (prevCR) {
          prevCR = false;
          if (ch === '\n') continue;
        }
        if (inQuotes) {
          if (ch === '"') {
            if (i + 1 < chunk.length && chunk[i + 1] === '"') {
              field += '"';
              i++;
            } else {
              inQuotes = false;
            }
          } else {
            field += ch;
          }
        } else if (ch === '"') {
          inQuotes = true;
        } else if (ch === ',') {
          row.push(field);
          field = '';
        } else if (ch === '\r' || ch === '\n') {
          if (ch === '\r') prevCR = true;
          row.push(field);
          field = '';
          if (!header) header = row;
          else if (row.length > 1 || row[0] !== '') onRow(header, row);
          row = [];
        } else {
          field += ch;
        }
      }
    });
    stream.on('end', () => {
      if (field.length > 0 || row.length > 0) {
        row.push(field);
        if (header) onRow(header, row);
      }
      resolve(header);
    });
    stream.on('error', reject);
  });
}

function parseOwnersMid(label) {
  const nums = String(label || '').match(/\d+/g);
  if (!nums || nums.length === 0) return 0;
  if (nums.length === 1) return Number(nums[0]);
  return Math.round((Number(nums[0]) + Number(nums[1])) / 2);
}

function parseReleaseDate(str) {
  const s = String(str || '').trim();
  const yrMatch = s.match(/\b(19\d{2}|20\d{2})\b/);
  const year = yrMatch ? Number(yrMatch[1]) : 0;
  let month = 1;
  for (const [abbr, num] of Object.entries(MONTH_MAP)) {
    if (s.includes(abbr)) {
      month = num;
      break;
    }
  }
  return { year, month };
}

function getPriceTier(price) {
  if (price <= 0) return 'Pulsuz ($0)';
  if (price < 10) return 'Büdcə ($0.01–$9.99)';
  if (price < 20) return 'İndi Standart ($10–$19.99)';
  if (price < 40) return 'Orta / AA ($20–$39.99)';
  return 'Premium / AAA ($40+)';
}

function getSentimentLabel(rate) {
  if (rate >= 85) return 'Çox Müsbət';
  if (rate >= 70) return 'Müsbət';
  if (rate >= 50) return 'Qarışıq';
  return 'Mənfi';
}

function mean(arr) {
  if (arr.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < arr.length; i++) s += arr[i];
  return s / arr.length;
}

function medianSorted(sorted) {
  if (sorted.length === 0) return 0;
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[m - 1] + sorted[m]) / 2 : sorted[m];
}

function median(arr) {
  if (arr.length === 0) return 0;
  return medianSorted([...arr].sort((a, b) => a - b));
}

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const s = [...arr].sort((a, b) => a - b);
  const idx = (s.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return s[lo];
  return s[lo] + (s[hi] - s[lo]) * (idx - lo);
}

function formatYearMonthAz(ym) {
  const [y, mStr] = ym.split('-');
  const m = Number(mStr);
  if (!y || !m) return ym;
  return `${MONTH_SHORT_AZ[m - 1] ?? mStr} ${y}`;
}

const MONTH_FULL_AZ = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'İyun',
  'İyul',
  'Avqust',
  'Sentyabr',
  'Oktyabr',
  'Noyabr',
  'Dekabr',
];

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. Parse ALL 13,119 rows of steam_price_history.csv
  const historyPoints = [];
  const historyByApp = {};
  const phAppIds = new Set();

  await parseCsvStream(RAW_HISTORY, (h, r) => {
    if (r.length !== h.length) return;
    const app_id = r[0].trim();
    const monthStr = r[3].trim();
    if (!/^\d{4}-\d{2}/.test(monthStr)) return;
    const year_month = monthStr.slice(0, 7);
    const base_price = Number(r[4]) || 0;
    const lowest_price = Number(r[5]) || 0;
    const is_discounted = base_price > 0 && lowest_price < base_price;
    const discount_pct = is_discounted
      ? Number((((base_price - lowest_price) / base_price) * 100).toFixed(1))
      : 0;
    const pctRaw = r[12].trim();
    const review_change_pct =
      pctRaw === '-' || pctRaw === '' ? 0 : Number(pctRaw.replace('%', '').replace('+', '')) || 0;

    const pt = {
      ym: year_month,
      b: base_price,
      l: lowest_price,
      d: discount_pct,
      ds: Number(r[7]) || 0,
      rc: Number(review_change_pct.toFixed(2)),
      tr: Math.round(Number(r[11]) || 0),
    };

    phAppIds.add(app_id);
    historyPoints.push({
      app_id,
      year_month,
      base_price,
      lowest_price,
      discount_pct,
      is_discounted,
      review_change_pct: pt.rc,
    });
    (historyByApp[app_id] ??= []).push(pt);
  });

  // Sort each app's monthly history
  for (const list of Object.values(historyByApp)) {
    list.sort((a, b) => a.ym.localeCompare(b.ym));
  }

  // 2. Stream ALL 155,369 games in games.csv
  const allGames = [];
  const paidPrices = [];
  const reviewedPositiveRates = [];
  const macro = {
    totalCatalogGames: 0,
    reviewed10PlusGames: 0,
    paidGames: 0,
    freeGames: 0,
    indieGames: 0,
    usesAiGames: 0,
    modern2021Plus: 0,
    modern2021Under50Reviews: 0,
    releasesByYear: {},
  };

  const NON_GAME_GENRES = new Set([
    'Utilities',
    'Audio Production',
    'Video Production',
    'Design & Illustration',
    'Web Publishing',
    'Animation & Modeling',
    'Software Training',
    'Photo Editing',
  ]);
  const NON_COMMERCIAL_RE = /\b(playtest|demo|soundtrack|beta)\b/i;

  const recoverMsrp = (appId, currentPrice, rawInitialPrice, discPct) => {
    if (rawInitialPrice > currentPrice * 1.02) return rawInitialPrice;
    const pts = historyByApp[appId];
    if (pts && pts.length > 0) {
      let maxBase = 0;
      for (const p of pts) if (p.b > maxBase) maxBase = p.b;
      if (maxBase > currentPrice * 1.02) return maxBase;
    }
    if (currentPrice > 0 && discPct > 0 && discPct < 95) {
      const recovered = currentPrice / (1 - discPct / 100);
      if (recovered >= 2.99) return Math.max(2.99, Math.round(recovered) - 0.01);
      return Number(recovered.toFixed(2));
    }
    return currentPrice;
  };

  let idx = null;
  await parseCsvStream(RAW_GAMES, (h, r) => {
    if (!idx) idx = Object.fromEntries(h.map((c, i) => [c, i]));
    if (r.length !== h.length) return;

    const app_id = r[idx['AppID']].trim();
    const name = r[idx['Name']].trim();
    const release_date = r[idx['Release date']].trim();
    const { year: release_year, month: release_month } = parseReleaseDate(release_date);
    const price = Number(r[idx['Price']]) || 0;
    const rawInitialPrice = Number(r[idx['Initial price']]) || 0;
    const discount_pct = Number(r[idx['Discount percent']] || r[idx['Discount']]) || 0;
    const initial_price = recoverMsrp(app_id, price, rawInitialPrice, discount_pct);
    const estimated_owners_label = r[idx['Estimated owners']].trim();
    const estimated_owners_mid = parseOwnersMid(estimated_owners_label);
    const peak_ccu = Number(r[idx['Peak CCU']]) || 0;
    const positive = Number(r[idx['Positive']]) || 0;
    const negative = Number(r[idx['Negative']]) || 0;
    const total_reviews = positive + negative;
    const positive_rate_pct =
      total_reviews > 0 ? Number(((positive / total_reviews) * 100).toFixed(1)) : 0;
    const recommendations = Number(r[idx['Recommendations']]) || 0;
    const avg_playtime_min = Number(r[idx['Average playtime forever']]) || 0;
    const median_playtime_min = Number(r[idx['Median playtime forever']]) || 0;
    const metacritic_score = Number(r[idx['Metacritic score']]) || 0;
    const windows = r[idx['Windows']].toLowerCase() === 'true';
    const mac = r[idx['Mac']].toLowerCase() === 'true';
    const linux = r[idx['Linux']].toLowerCase() === 'true';
    const genres = r[idx['Genres']]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    const tags = r[idx['Tags']]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12);
    const developers = r[idx['Developers']].split(',')[0]?.trim() || '';
    const publishers = r[idx['Publishers']].split(',')[0]?.trim() || '';
    const uses_ai = r[idx['Uses AI']].toLowerCase() === 'true';
    const has_price_history = phAppIds.has(app_id);

    macro.totalCatalogGames++;
    if (initial_price > 0) {
      macro.paidGames++;
      paidPrices.push(initial_price);
    } else {
      macro.freeGames++;
    }
    if (genres.includes('Indie')) macro.indieGames++;
    if (uses_ai) macro.usesAiGames++;
    if (release_year >= 2018 && release_year <= 2026) {
      macro.releasesByYear[release_year] = (macro.releasesByYear[release_year] || 0) + 1;
    }
    if (release_year >= 2021) {
      macro.modern2021Plus++;
      if (total_reviews < 50) macro.modern2021Under50Reviews++;
    }
    if (total_reviews >= 10) {
      macro.reviewed10PlusGames++;
      reviewedPositiveRates.push(positive_rate_pct);
    }

    allGames.push({
      app_id,
      name: name || `App ${app_id}`,
      release_date,
      release_year,
      release_month,
      price: Number(price.toFixed(2)),
      initial_price: Number(initial_price.toFixed(2)),
      discount_pct,
      estimated_owners_mid,
      estimated_owners_label,
      peak_ccu,
      positive,
      negative,
      total_reviews,
      positive_rate_pct,
      recommendations,
      avg_playtime_min,
      avg_playtime_hrs: Number((avg_playtime_min / 60).toFixed(1)),
      median_playtime_min,
      metacritic_score,
      windows,
      mac,
      linux,
      platformCount: (windows ? 1 : 0) + (mac ? 1 : 0) + (linux ? 1 : 0),
      genres,
      tags,
      developers,
      publishers,
      uses_ai,
      has_price_history,
      is_indie: genres.includes('Indie'),
      price_tier: getPriceTier(initial_price),
      releaseYearMonth: `${release_year}-${String(release_month).padStart(2, '0')}`,
      sentiment_label: getSentimentLabel(positive_rate_pct),
    });
  });

  console.log('Total games parsed:', allGames.length);

  // Exclude playtests, demos, soundtracks, and non-game software from Pricing Advisor commercial cohorts
  const commercialGames = allGames.filter(
    (g) => !NON_COMMERCIAL_RE.test(g.name) && !g.genres.some((gn) => NON_GAME_GENRES.has(gn))
  );
  console.log('Commercial game pool for Price Advisor:', commercialGames.length);

  // Build app lookup for price history tier mapping
  const gameMap = new Map(allGames.map((g) => [g.app_id, g]));

  // 3. Full-Catalog Price Stats & Price Tiers (ALL 155,369 games)
  paidPrices.sort((a, b) => a - b);
  reviewedPositiveRates.sort((a, b) => a - b);
  const fullStats = {
    medianPaidPrice: Number(medianSorted(paidPrices).toFixed(2)),
    meanPaidPrice: Number(mean(paidPrices).toFixed(2)),
    p25PaidPrice: Number(percentile(paidPrices, 0.25).toFixed(2)),
    p75PaidPrice: Number(percentile(paidPrices, 0.75).toFixed(2)),
    medianPositiveRatePct: Number(medianSorted(reviewedPositiveRates).toFixed(1)),
  };

  const tierMap = Object.fromEntries(
    PRICE_TIERS_ORDERED.map((t) => [
      t.key,
      { count: 0, posRates: [], reviews: [], playtimes: [] },
    ])
  );
  for (const g of allGames) {
    const bucket = tierMap[g.price_tier];
    bucket.count++;
    if (g.total_reviews >= 10) {
      bucket.posRates.push(g.positive_rate_pct);
      bucket.reviews.push(g.total_reviews);
      bucket.playtimes.push(g.avg_playtime_hrs);
    }
  }
  const priceTiers = PRICE_TIERS_ORDERED.map((t) => {
    const b = tierMap[t.key];
    return {
      tier: t.key,
      short: t.short,
      count: b.count,
      pct: Number(((b.count / allGames.length) * 100).toFixed(1)),
      medPositivePct: b.posRates.length > 0 ? Number(median(b.posRates).toFixed(1)) : 0,
      medReviews: b.reviews.length > 0 ? Math.round(median(b.reviews)) : 0,
      medPlaytimeHrs: b.playtimes.length > 0 ? Number(median(b.playtimes).toFixed(1)) : 0,
    };
  });

  // 4. Full-Catalog Genres & Tags (ALL 155,369 games)
  const genreBuckets = {};
  const tagBuckets = {};
  for (const g of allGames) {
    const msrp = g.initial_price > 0 ? g.initial_price : g.price;
    for (const gn of g.genres) {
      const b = (genreBuckets[gn] ??= {
        count: 0,
        aiCount: 0,
        paidPrices: [],
        posRates: [],
        reviews: [],
      });
      b.count++;
      if (g.uses_ai) b.aiCount++;
      if (msrp > 0) b.paidPrices.push(msrp);
      if (g.total_reviews >= 10) {
        b.posRates.push(g.positive_rate_pct);
        b.reviews.push(g.total_reviews);
      }
    }
    for (const tg of g.tags) {
      const b = (tagBuckets[tg] ??= {
        count: 0,
        recent2024Plus: 0,
        paidPrices: [],
        posRates: [],
      });
      b.count++;
      if (g.release_year >= 2024) b.recent2024Plus++;
      if (msrp > 0) b.paidPrices.push(msrp);
      if (g.total_reviews >= 10) b.posRates.push(g.positive_rate_pct);
    }
  }

  const genresSummary = Object.entries(genreBuckets)
    .filter(([, b]) => b.count >= 100)
    .map(([genre, b]) => ({
      genre,
      count: b.count,
      sharePct: Number(((b.count / allGames.length) * 100).toFixed(1)),
      medPrice: b.paidPrices.length > 0 ? Number(median(b.paidPrices).toFixed(2)) : 0,
      medPositive: b.posRates.length > 0 ? Number(median(b.posRates).toFixed(1)) : 0,
      medReviews: b.reviews.length > 0 ? Math.round(median(b.reviews)) : 0,
      aiPct: Number(((b.aiCount / b.count) * 100).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count);

  const tagsSummary = Object.entries(tagBuckets)
    .filter(([, b]) => b.count >= 300)
    .map(([tag, b]) => ({
      tag,
      count: b.count,
      pct: Number(((b.count / allGames.length) * 100).toFixed(1)),
      medPrice: b.paidPrices.length > 0 ? Number(median(b.paidPrices).toFixed(2)) : 0,
      medPositive: b.posRates.length > 0 ? Number(median(b.posRates).toFixed(1)) : 0,
      recent2024Plus: b.recent2024Plus,
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 60);

  // 5. Full-Catalog Platform & AI & Indie vs Studio Comparison
  const summarizeGroup = (filterFn) => {
    let count = 0;
    const paid = [];
    const pos = [];
    const revs = [];
    for (const g of allGames) {
      if (!filterFn(g)) continue;
      count++;
      if (g.price > 0) paid.push(g.price);
      if (g.total_reviews >= 10) {
        pos.push(g.positive_rate_pct);
        revs.push(g.total_reviews);
      }
    }
    return {
      count,
      sharePct: Number(((count / allGames.length) * 100).toFixed(1)),
      medPrice: paid.length > 0 ? Number(median(paid).toFixed(2)) : 0,
      medPos: pos.length > 0 ? Number(median(pos).toFixed(1)) : 0,
      medRev: revs.length > 0 ? Math.round(median(revs)) : 0,
    };
  };

  const segments = {
    windowsOnly: summarizeGroup((g) => g.platformCount === 1),
    multiOs: summarizeGroup((g) => g.platformCount >= 2),
    usesAi: summarizeGroup((g) => g.uses_ai),
    nonAi: summarizeGroup((g) => !g.uses_ai),
    indie: summarizeGroup((g) => g.is_indie),
    studio: summarizeGroup((g) => !g.is_indie),
  };

  // 6. Monthly Price History Series & 15-month Seasonal Matrix (ALL 13,119 rows)
  const byMonth = {};
  const matrixMap = new Map();
  const discountedAll = [];
  const fullPriceAll = [];

  for (const h of historyPoints) {
    (byMonth[h.year_month] ??= []).push(h);
    if (h.is_discounted) discountedAll.push(h);
    else fullPriceAll.push(h);

    const g = gameMap.get(h.app_id);
    const tier = g?.price_tier ?? getPriceTier(h.base_price);
    const k = `${tier}__${h.year_month}`;
    const entry = matrixMap.get(k) ?? { total: 0, onSale: 0, discSum: 0 };
    entry.total++;
    if (h.is_discounted) {
      entry.onSale++;
      entry.discSum += h.discount_pct;
    }
    matrixMap.set(k, entry);
  }

  const monthlySeries = Object.entries(byMonth)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([ym, rows]) => {
      const disc = rows.filter((r) => r.is_discounted);
      const [yStr, mStr] = ym.split('-');
      return {
        ym,
        year: yStr,
        shortLabel: `${MONTH_SHORT_AZ[Number(mStr) - 1] ?? mStr} '${yStr.slice(2)}`,
        fullLabel: formatYearMonthAz(ym),
        trackedGames: rows.length,
        discountedCount: disc.length,
        onSaleSharePct: Number(((disc.length / Math.max(rows.length, 1)) * 100).toFixed(1)),
        avgDiscountPct: disc.length > 0 ? Number(mean(disc.map((r) => r.discount_pct)).toFixed(1)) : 0,
        avgReviewChangePct: Number(mean(rows.map((r) => r.review_change_pct)).toFixed(2)),
      };
    });

  const matrixMonths = monthlySeries.map((m) => m.ym).slice(-15);
  const MATRIX_TIERS = [
    { key: 'Büdcə ($0.01–$9.99)', label: 'Büdcə ($1–$9)' },
    { key: 'İndi Standart ($10–$19.99)', label: 'İndi ($10–$19)' },
    { key: 'Orta / AA ($20–$39.99)', label: 'Orta ($20–$39)' },
    { key: 'Premium / AAA ($40+)', label: 'AAA ($40+)' },
  ];
  const seasonalMatrix = MATRIX_TIERS.map((mt) => ({
    tier: mt.key,
    label: mt.label,
    cells: matrixMonths.map((ym) => {
      const entry = matrixMap.get(`${mt.key}__${ym}`);
      const onSaleCount = entry?.onSale ?? 0;
      const share = entry && entry.total > 0 ? entry.onSale / entry.total : 0;
      const avgDisc = entry && entry.onSale > 0 ? Math.round(entry.discSum / entry.onSale) : 0;
      return {
        ym,
        label: formatYearMonthAz(ym),
        onSaleCount,
        share: Number(share.toFixed(2)),
        avgDisc,
      };
    }),
  }));

  const historyStats = {
    totalRows: historyPoints.length,
    uniqueGames: phAppIds.size,
    discountedSharePct: Number(((discountedAll.length / Math.max(historyPoints.length, 1)) * 100).toFixed(1)),
    avgDiscountPct: discountedAll.length > 0 ? Number(mean(discountedAll.map((h) => h.discount_pct)).toFixed(1)) : 0,
    medianDiscountPct: discountedAll.length > 0 ? Number(median(discountedAll.map((h) => h.discount_pct)).toFixed(1)) : 0,
    avgRevOnSale: discountedAll.length > 0 ? Number(mean(discountedAll.map((h) => h.review_change_pct)).toFixed(2)) : 0,
    avgRevFullPrice: fullPriceAll.length > 0 ? Number(mean(fullPriceAll.map((h) => h.review_change_pct)).toFixed(2)) : 0,
  };

  // 7. Full Calendar Month & Price-Tier Dataset 2 Summaries (ALL 13,119 rows)
  const historyCalendar = Array.from({ length: 12 }, (_, idxM) => {
    const monthNum = idxM + 1;
    const rows = historyPoints.filter((h) => Number(h.year_month.split('-')[1]) === monthNum);
    const onSale = rows.filter((r) => r.is_discounted);
    const fullP = rows.filter((r) => !r.is_discounted);
    return {
      month: monthNum,
      shortAz: MONTH_SHORT_AZ[idxM],
      nameAz: MONTH_FULL_AZ[idxM],
      totalObs: rows.length,
      onSaleSharePct: Number(((onSale.length / Math.max(rows.length, 1)) * 100).toFixed(1)),
      avgDiscountPct: onSale.length > 0 ? Number(mean(onSale.map((r) => r.discount_pct)).toFixed(1)) : 0,
      medianDiscountPct: onSale.length > 0 ? Number(median(onSale.map((r) => r.discount_pct)).toFixed(1)) : 0,
      avgRevLiftSale: onSale.length > 0 ? Number(mean(onSale.map((r) => r.review_change_pct)).toFixed(2)) : 0,
      avgRevLiftFull: fullP.length > 0 ? Number(mean(fullP.map((r) => r.review_change_pct)).toFixed(2)) : 0,
    };
  });

  const tierHistory = {};
  for (const t of PRICE_TIERS_ORDERED) {
    const tRows = historyPoints.filter((h) => {
      const g = gameMap.get(h.app_id);
      return (g?.price_tier ?? getPriceTier(h.base_price)) === t.key;
    });
    const tApps = new Set(tRows.map((r) => r.app_id));
    const onSale = tRows.filter((r) => r.is_discounted);
    const fullP = tRows.filter((r) => !r.is_discounted);
    tierHistory[t.key] = {
      trackedGames: tApps.size,
      historyRows: tRows.length,
      onSaleSharePct: Number(((onSale.length / Math.max(tRows.length, 1)) * 100).toFixed(1)),
      medianDiscountPct: onSale.length > 0 ? Number(median(onSale.map((r) => r.discount_pct)).toFixed(1)) : 0,
      discountP25: onSale.length > 0 ? Number(percentile(onSale.map((r) => r.discount_pct), 0.25).toFixed(1)) : 0,
      discountP75: onSale.length > 0 ? Number(percentile(onSale.map((r) => r.discount_pct), 0.75).toFixed(1)) : 0,
      avgDiscountPct: onSale.length > 0 ? Number(mean(onSale.map((r) => r.discount_pct)).toFixed(1)) : 0,
      medianBasePrice: tRows.length > 0 ? Number(median(tRows.map((r) => r.base_price)).toFixed(2)) : 0,
      p75BasePrice: tRows.length > 0 ? Number(percentile(tRows.map((r) => r.base_price), 0.75).toFixed(2)) : 0,
      medianLowestPrice: onSale.length > 0 ? Number(median(onSale.map((r) => r.lowest_price)).toFixed(2)) : 0,
      avgRevLiftSale: onSale.length > 0 ? Number(mean(onSale.map((r) => r.review_change_pct)).toFixed(2)) : 0,
      avgRevLiftFull: fullP.length > 0 ? Number(mean(fullP.map((r) => r.review_change_pct)).toFixed(2)) : 0,
    };
  }

  // 8. Pre-computed Dual-Dataset Price Tool Cohorts across ALL 145,324 commercial games & 13,119 history rows
  const META_EXCLUSIONS = new Set(['Free To Play', 'Early Access']);
  const topGenreKeys = genresSummary
    .filter((g) => !META_EXCLUSIONS.has(g.genre))
    .slice(0, 10)
    .map((g) => g.genre);
  const topTagKeys = tagsSummary
    .filter((t) => !META_EXCLUSIONS.has(t.tag) && t.tag !== 'Indie')
    .slice(0, 38)
    .map((t) => t.tag);

  function summarizeSlice(sub) {
    const getMsrp = (p) => (p.initial_price > 0 ? p.initial_price : p.price);
    const commercialPaid = sub.filter((p) => getMsrp(p) >= 2.99);
    const rev = sub.filter((p) => p.total_reviews >= 10);
    const strongModern = commercialPaid.filter(
      (p) => p.release_year >= 2019 && p.total_reviews >= 15 && p.positive_rate_pct >= 72
    );
    const strongPaid = commercialPaid.filter(
      (p) => p.total_reviews >= 15 && p.positive_rate_pct >= 72
    );
    const pricePool =
      strongModern.length >= 12 ? strongModern : strongPaid.length >= 8 ? strongPaid : commercialPaid;
    const msrps = pricePool.map(getMsrp);
    return {
      count: sub.length,
      paidCount: commercialPaid.length,
      medPrice: msrps.length > 0 ? Number(median(msrps).toFixed(2)) : 0,
      p25Price: msrps.length > 0 ? Number(percentile(msrps, 0.25).toFixed(2)) : 0,
      p75Price: msrps.length > 0 ? Number(percentile(msrps, 0.75).toFixed(2)) : 0,
      p90Price: msrps.length > 0 ? Number(percentile(msrps, 0.9).toFixed(2)) : 0,
      medPos: rev.length > 0 ? Number(median(rev.map((p) => p.positive_rate_pct)).toFixed(1)) : 0,
    };
  }

  function computeCohortStats(peers, labelScope) {
    const tierCurve = PRICE_TIERS_ORDERED.map((t) => {
      const sub = peers.filter((p) => p.price_tier === t.key);
      const revSub = sub.filter((p) => p.total_reviews >= 10);
      const medRev = revSub.length > 0 ? Math.round(median(revSub.map((x) => x.total_reviews))) : 0;
      const medPos = revSub.length > 0 ? Number(median(revSub.map((x) => x.positive_rate_pct)).toFixed(1)) : 0;
      const sampleWeight = Math.min(1, sub.length / 25);
      const liquidityScore = Math.min(
        20,
        (sub.length / Math.max(peers.length, 1)) * 42 + Math.log10(sub.length + 1) * 3
      );
      const qualityScore = medPos * 0.55;
      const tractionScore = Math.min(25, Math.log10(medRev + 10) * 6.5);
      const score =
        revSub.length >= 5
          ? Number(((qualityScore + tractionScore + liquidityScore) * sampleWeight).toFixed(1))
          : 0;
      return {
        tier: t.key,
        shortLabel: t.short,
        count: sub.length,
        medianReviews: medRev,
        medianPositivePct: medPos,
        score,
      };
    });

    const getMsrp = (p) => (p.initial_price > 0 ? p.initial_price : p.price);
    const paidPeers = peers.filter((p) => getMsrp(p) >= 2.99);
    const winningTier = [...tierCurve]
      .filter((t) => t.tier !== 'Pulsuz ($0)' && t.count >= 15)
      .sort((a, b) => b.score - a.score)[0];

    const strongModernAll = paidPeers.filter(
      (p) => p.release_year >= 2019 && p.total_reviews >= 15 && p.positive_rate_pct >= 72
    );
    const strongPaidAll = paidPeers.filter((p) => p.total_reviews >= 15 && p.positive_rate_pct >= 72);
    const anchorPool =
      strongModernAll.length >= 15 ? strongModernAll : strongPaidAll.length >= 8 ? strongPaidAll : paidPeers;
    const anchorPrices = anchorPool.map(getMsrp);
    const baseRecPrice = anchorPrices.length > 0 ? Number(median(anchorPrices).toFixed(2)) : 14.99;
    const p25Price = anchorPrices.length > 0 ? Number(percentile(anchorPrices, 0.25).toFixed(2)) : 9.99;
    const p75Price = anchorPrices.length > 0 ? Number(percentile(anchorPrices, 0.75).toFixed(2)) : 19.99;

    const revPeers = peers.filter((p) => p.total_reviews >= 10);
    const expectedPositivePct =
      revPeers.length > 0 ? Number(median(revPeers.map((p) => p.positive_rate_pct)).toFixed(1)) : 76.0;
    const medianPeerReviews =
      revPeers.length > 0 ? Math.round(median(revPeers.map((p) => p.total_reviews))) : 0;

    const recentShare =
      peers.length > 0 ? peers.filter((p) => p.release_year >= 2024).length / peers.length : 0.4;

    const byPublisherModel = {
      indie: summarizeSlice(peers.filter((p) => p.is_indie)),
      studio: summarizeSlice(peers.filter((p) => !p.is_indie)),
    };

    const byPlaytime = {
      short: summarizeSlice(peers.filter((p) => p.avg_playtime_hrs > 0 && p.avg_playtime_hrs < 5)),
      medium: summarizeSlice(peers.filter((p) => p.avg_playtime_hrs >= 5 && p.avg_playtime_hrs < 20)),
      long: summarizeSlice(peers.filter((p) => p.avg_playtime_hrs >= 20 && p.avg_playtime_hrs < 60)),
      epic: summarizeSlice(peers.filter((p) => p.avg_playtime_hrs >= 60)),
    };

    const byPubPlay = {
      indie_short: summarizeSlice(peers.filter((p) => p.is_indie && p.avg_playtime_hrs > 0 && p.avg_playtime_hrs < 5)),
      indie_medium: summarizeSlice(peers.filter((p) => p.is_indie && p.avg_playtime_hrs >= 5 && p.avg_playtime_hrs < 20)),
      indie_long: summarizeSlice(peers.filter((p) => p.is_indie && p.avg_playtime_hrs >= 20 && p.avg_playtime_hrs < 60)),
      indie_epic: summarizeSlice(peers.filter((p) => p.is_indie && p.avg_playtime_hrs >= 60)),
      studio_short: summarizeSlice(peers.filter((p) => !p.is_indie && p.avg_playtime_hrs > 0 && p.avg_playtime_hrs < 5)),
      studio_medium: summarizeSlice(peers.filter((p) => !p.is_indie && p.avg_playtime_hrs >= 5 && p.avg_playtime_hrs < 20)),
      studio_long: summarizeSlice(peers.filter((p) => !p.is_indie && p.avg_playtime_hrs >= 20 && p.avg_playtime_hrs < 60)),
      studio_epic: summarizeSlice(peers.filter((p) => !p.is_indie && p.avg_playtime_hrs >= 60)),
    };

    const aiRev = revPeers.filter((p) => p.uses_ai);
    const nonAiRev = revPeers.filter((p) => !p.uses_ai);
    const aiDeltaPosPct =
      aiRev.length >= 8 && nonAiRev.length >= 8
        ? Number((median(aiRev.map((p) => p.positive_rate_pct)) - median(nonAiRev.map((p) => p.positive_rate_pct))).toFixed(1))
        : 0;

    const isEarlyAccess = (p) =>
      p.genres.includes('Early Access') || p.tags.includes('Early Access');
    const byReleaseStage = {
      earlyAccess: summarizeSlice(peers.filter(isEarlyAccess)),
      full: summarizeSlice(peers.filter((p) => !isEarlyAccess(p))),
    };

    const byPlatform = {
      singleOs: summarizeSlice(peers.filter((p) => p.platformCount <= 1)),
      multiOs: summarizeSlice(peers.filter((p) => p.platformCount >= 2)),
    };

    const f2pPeers = peers.filter((p) => p.price === 0 || p.genres.includes('Free To Play'));
    const f2pRev = f2pPeers.filter((p) => p.total_reviews >= 10);
    const f2p = {
      count: f2pPeers.length,
      medPos: f2pRev.length > 0 ? Number(median(f2pRev.map((p) => p.positive_rate_pct)).toFixed(1)) : 0,
      medRev: f2pRev.length > 0 ? Math.round(median(f2pRev.map((p) => p.total_reviews))) : 0,
    };

    // Dataset 2 real history matched by app_id inside this cohort
    const peerHistRows = [];
    const studioHistRows = [];
    let trackedGames = 0;
    for (const p of peers) {
      const pts = historyByApp[p.app_id];
      if (pts && pts.length > 0) {
        trackedGames++;
        for (const row of pts) {
          peerHistRows.push(row);
          if (!p.is_indie) studioHistRows.push(row);
        }
      }
    }
    const peerOnSale = peerHistRows.filter((r) => r.ds);
    const peerFull = peerHistRows.filter((r) => !r.ds);
    const history = {
      trackedGames,
      historyRows: peerHistRows.length,
      onSaleSharePct:
        peerHistRows.length > 0 ? Number(((peerOnSale.length / peerHistRows.length) * 100).toFixed(1)) : 0,
      medianBasePrice:
        peerHistRows.length > 0 ? Number(median(peerHistRows.map((r) => r.b)).toFixed(2)) : 0,
      p75BasePrice:
        peerHistRows.length > 0 ? Number(percentile(peerHistRows.map((r) => r.b), 0.75).toFixed(2)) : 0,
      studioMedBasePrice:
        studioHistRows.length > 0 ? Number(median(studioHistRows.map((r) => r.b)).toFixed(2)) : 0,
      medianLowestPrice:
        peerOnSale.length > 0 ? Number(median(peerOnSale.map((r) => r.l)).toFixed(2)) : 0,
      medianDiscountPct:
        peerOnSale.length > 0 ? Number(median(peerOnSale.map((r) => r.d)).toFixed(1)) : 0,
      discountP25:
        peerOnSale.length > 0 ? Number(percentile(peerOnSale.map((r) => r.d), 0.25).toFixed(1)) : 0,
      discountP75:
        peerOnSale.length > 0 ? Number(percentile(peerOnSale.map((r) => r.d), 0.75).toFixed(1)) : 0,
      avgRevLiftSale:
        peerOnSale.length > 0 ? Number(mean(peerOnSale.map((r) => r.rc)).toFixed(2)) : 0,
      avgRevLiftFull:
        peerFull.length > 0 ? Number(mean(peerFull.map((r) => r.rc)).toFixed(2)) : 0,
    };

    // Collect top paid benchmarks across ALL 4 paid price tiers so AAA/Mid/Indie selections always find relevant peers
    const benchmarkIdSet = new Set();
    const sortedPaidPeers = [...peers]
      .filter((p) => p.price > 0 && getMsrp(p) > 0 && p.total_reviews >= 40)
      .sort(
        (a, b) =>
          b.total_reviews * (b.positive_rate_pct / 100) -
          a.total_reviews * (a.positive_rate_pct / 100)
      );
    for (const tierKey of [
      'Büdcə ($0.01–$9.99)',
      'İndi Standart ($10–$19.99)',
      'Orta / AA ($20–$39.99)',
      'Premium / AAA ($40+)',
    ]) {
      let addedForTier = 0;
      for (const p of sortedPaidPeers) {
        if (p.price_tier === tierKey && !benchmarkIdSet.has(p.app_id)) {
          benchmarkIdSet.add(p.app_id);
          addedForTier++;
          if (addedForTier >= 3) break;
        }
      }
    }
    const benchmarkIds = Array.from(benchmarkIdSet);

    return {
      sampleSize: peers.length,
      matchScopeLabel: labelScope,
      baseRecPrice,
      p25Price,
      p75Price,
      recommendedTier: winningTier?.tier ?? 'İndi Standart ($10–$19.99)',
      expectedPositivePct,
      medianPeerReviews,
      recentShare: Number(recentShare.toFixed(3)),
      tierCurve,
      byPublisherModel,
      byPlaytime,
      byPubPlay,
      byReleaseStage,
      byPlatform,
      f2p,
      aiDeltaPosPct,
      history,
      benchmarkIds,
    };
  }

  function computeTripletStats(peers) {
    const getMsrp = (p) => (p.initial_price > 0 ? p.initial_price : p.price);
    const paid = peers.filter((p) => getMsrp(p) > 0);
    const strong = paid.filter((p) => p.total_reviews >= 20 && p.positive_rate_pct >= 75);
    const pool = (strong.length >= 8 ? strong : paid).map(getMsrp);
    const rev = peers.filter((p) => p.total_reviews >= 10);
    const hRows = [];
    let hGames = 0;
    for (const p of peers) {
      const pts = historyByApp[p.app_id];
      if (pts && pts.length > 0) {
        hGames++;
        for (const r of pts) hRows.push(r);
      }
    }
    const hSale = hRows.filter((r) => r.ds);
    return {
      n: peers.length,
      med: pool.length > 0 ? Number(median(pool).toFixed(2)) : 0,
      p25: pool.length > 0 ? Number(percentile(pool, 0.25).toFixed(2)) : 0,
      p75: pool.length > 0 ? Number(percentile(pool, 0.75).toFixed(2)) : 0,
      pos: rev.length > 0 ? Number(median(rev.map((p) => p.positive_rate_pct)).toFixed(1)) : 0,
      medRev: rev.length > 0 ? Math.round(median(rev.map((p) => p.total_reviews))) : 0,
      recentShare:
        peers.length > 0
          ? Number((peers.filter((p) => p.release_year >= 2024).length / peers.length).toFixed(3))
          : 0.4,
      histGames: hGames,
      histRows: hRows.length,
      histBase: hRows.length > 0 ? Number(median(hRows.map((r) => r.b)).toFixed(2)) : 0,
      histDisc: hSale.length > 0 ? Number(median(hSale.map((r) => r.d)).toFixed(1)) : 0,
      histDiscP25: hSale.length > 0 ? Number(percentile(hSale.map((r) => r.d), 0.25).toFixed(1)) : 0,
      histDiscP75: hSale.length > 0 ? Number(percentile(hSale.map((r) => r.d), 0.75).toFixed(1)) : 0,
    };
  }

  const copilotCohorts = {};
  const tagsByGenre = {};
  const secondaryTagsByKey = {};
  const tripletCohorts = {};

  for (const gn of topGenreKeys) {
    const gnPeers = commercialGames.filter((g) => g.genres.includes(gn));
    copilotCohorts[`G:${gn}`] = computeCohortStats(
      gnPeers,
      `Tam 155,369 kataloqda "${gn}" janrı (${gnPeers.length.toLocaleString()} oyun)`
    );

    const gValidTags = [];
    for (const tg of topTagKeys) {
      if (tg.toLowerCase() === gn.toLowerCase()) continue;
      const bothPeers = gnPeers.filter((g) => g.tags.includes(tg));
      if (bothPeers.length >= 25) {
        gValidTags.push({ tag: tg, count: bothPeers.length });
        const gtKey = `GT:${gn}|${tg}`;
        copilotCohorts[gtKey] = computeCohortStats(
          bothPeers,
          `Tam 155,369 kataloqda "${gn} + ${tg}" (${bothPeers.length.toLocaleString()} oyun)`
        );

        // Cascading secondary tags inside GT:genre|tag (excluding redundant genre/primaryTag)
        const secCandidates = [];
        for (const tg2 of topTagKeys) {
          if (tg2 === tg || tg2.toLowerCase() === gn.toLowerCase()) continue;
          const triPeers = bothPeers.filter((g) => g.tags.includes(tg2));
          if (triPeers.length >= 20) {
            secCandidates.push({ tag: tg2, count: triPeers.length, peers: triPeers });
          }
        }
        secCandidates.sort((a, b) => b.count - a.count);
        const topSecs = secCandidates.slice(0, 8);
        secondaryTagsByKey[gtKey] = topSecs.map((s) => ({ tag: s.tag, count: s.count }));
        for (const s of topSecs) {
          tripletCohorts[`${gn}|${tg}|${s.tag}`] = computeTripletStats(s.peers);
        }
      }
    }
    tagsByGenre[gn] = gValidTags.sort((a, b) => b.count - a.count);
    secondaryTagsByKey[`G:${gn}`] = tagsByGenre[gn].slice(0, 8);
  }
  for (const tg of topTagKeys) {
    const tgPeers = commercialGames.filter((g) => g.tags.includes(tg));
    copilotCohorts[`T:${tg}`] = computeCohortStats(
      tgPeers,
      `Tam 155,369 kataloqda "${tg}" teqi (${tgPeers.length.toLocaleString()} oyun)`
    );
  }

  // 9. Spotlight 6 Games (tracked in price history, high reviews)
  const spotlightGames = allGames
    .filter((g) => g.has_price_history && g.total_reviews >= 2000)
    .sort(
      (a, b) =>
        b.positive_rate_pct * Math.log10(b.total_reviews) -
        a.positive_rate_pct * Math.log10(a.total_reviews)
    )
    .slice(0, 6)
    .map((g) => {
      const pts = (historyByApp[g.app_id] ?? []).slice(-12);
      return {
        game: g,
        series: pts.map((p) => p.tr),
      };
    });

  // 10. Build an UNBIASED Stratified 3,000-game Browser Explorer Index (pre-parsed JSON)
  const selectedIds = new Set();
  const explorerGames = [];
  const addGame = (g) => {
    if (!g || selectedIds.has(g.app_id)) return;
    selectedIds.add(g.app_id);
    explorerGames.push(g);
  };

  for (const g of allGames) if (g.has_price_history) addGame(g);
  for (const c of Object.values(copilotCohorts)) {
    for (const bid of c.benchmarkIds) addGame(gameMap.get(bid));
  }

  const remaining = allGames.filter((g) => !selectedIds.has(g.app_id) && g.release_year >= 2018);
  const step = Math.max(1, Math.floor(remaining.length / (3000 - explorerGames.length)));
  for (let i = 0; i < remaining.length && explorerGames.length < 3000; i += step) {
    addGame(remaining[i]);
  }

  const precomputed = {
    generatedAt: new Date().toISOString(),
    macro,
    fullStats,
    priceTiers,
    genresSummary,
    tagsSummary,
    segments,
    historyStats,
    historyCalendar,
    tierHistory,
    monthlySeries,
    seasonalMatrix,
    spotlightGames,
    copilotMeta: {
      topGenres: topGenreKeys,
      topTags: topTagKeys,
      tagsByGenre,
      secondaryTagsByKey,
    },
    copilotCohorts,
    tripletCohorts,
  };

  fs.writeFileSync(
    path.join(OUT_DIR, 'steam_precomputed.json'),
    JSON.stringify(precomputed),
    'utf8'
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'steam_games_index.json'),
    JSON.stringify(explorerGames),
    'utf8'
  );
  fs.writeFileSync(
    path.join(OUT_DIR, 'steam_history_by_app.json'),
    JSON.stringify(historyByApp),
    'utf8'
  );

  // Remove CSVs so Vercel serves only fast pre-processed static JSON
  for (const oldFile of ['steam_market_games.csv', 'steam_price_history.csv', 'steam_macro_audit.json']) {
    const p = path.join(OUT_DIR, oldFile);
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  console.log('Precomputed bundle written!');
  console.log('Full stats:', fullStats);
  console.log('Copilot cohorts precomputed:', Object.keys(copilotCohorts).length);
  console.log('Explorer stratified games:', explorerGames.length);
  console.log('Files in public/data:');
  for (const f of fs.readdirSync(OUT_DIR)) {
    console.log(' ', f, (fs.statSync(path.join(OUT_DIR, f)).size / 1024).toFixed(1), 'KB');
  }
}

main();
