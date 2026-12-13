import fs from 'node:fs';
import path from 'node:path';

const RAW_GAMES = 'c:/Users/RAUL/Downloads/steam_dataset/games.csv';
const RAW_HISTORY = 'c:/Users/RAUL/Downloads/steam_price_history.csv';
const OUT_DIR = path.resolve('c:/Users/RAUL/Downloads/AI job market/dashboard/public/data');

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

function escapeCsv(val) {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function parseOwnersMid(label) {
  const nums = String(label || '').match(/\d+/g);
  if (!nums || nums.length === 0) return 0;
  if (nums.length === 1) return Number(nums[0]);
  return Math.round((Number(nums[0]) + Number(nums[1])) / 2);
}

const MONTH_MAP = {
  Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
  Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
};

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

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });

  // 1. Clean steam_price_history.csv
  const phCleanRows = [];
  const phAppIds = new Set();
  const phHeader = await parseCsvStream(RAW_HISTORY, (h, r) => {
    if (r.length !== h.length) return;
    const appId = r[0].trim();
    const monthStr = r[3].trim();
    if (!/^\d{4}-\d{2}/.test(monthStr)) return;
    phAppIds.add(appId);
    const pctRaw = r[12].trim();
    const pctNum =
      pctRaw === '-' || pctRaw === '' ? 0 : Number(pctRaw.replace('%', '').replace('+', '')) || 0;
    phCleanRows.push([
      appId,
      r[1].trim(),
      r[2].trim(),
      monthStr.slice(0, 7),
      Number(r[4]) || 0,
      Number(r[5]) || 0,
      Number(r[6]) || 0,
      Number(r[7]) || 0,
      r[8].trim(),
      Math.round(Number(r[9]) || 0),
      Math.round(Number(r[10]) || 0),
      Math.round(Number(r[11]) || 0),
      pctNum.toFixed(2),
      r[13].trim(),
    ]);
  });

  const phOutHeader = [
    'app_id', 'game_name', 'release_date', 'year_month', 'base_price', 'lowest_price',
    'price_changes', 'days_on_sale', 'publisher', 'positive', 'negative',
    'total_reviews', 'review_change_pct', 'rating_label',
  ];
  fs.writeFileSync(
    path.join(OUT_DIR, 'steam_price_history.csv'),
    [phOutHeader.join(','), ...phCleanRows.map((r) => r.map(escapeCsv).join(','))].join('\n'),
    'utf8'
  );

  // 2. Stream games.csv for macro stats + curated 2,500 games
  const macro = {
    totalCatalogGames: 0,
    paidGames: 0,
    freeGames: 0,
    indieGames: 0,
    usesAiGames: 0,
    modern2021Plus: 0,
    modern2021Under50Reviews: 0,
    releasesByYear: {},
  };

  const historyMatches = [];
  const modernPool = [];
  let idx = null;

  await parseCsvStream(RAW_GAMES, (h, r) => {
    if (!idx) idx = Object.fromEntries(h.map((c, i) => [c, i]));
    if (r.length !== h.length) return;

    macro.totalCatalogGames++;
    const appId = r[idx['AppID']].trim();
    const name = r[idx['Name']].trim();
    const relRaw = r[idx['Release date']].trim();
    const { year, month } = parseReleaseDate(relRaw);
    const price = Number(r[idx['Price']]) || 0;
    const initialPrice = Number(r[idx['Initial price']]) || price;
    const discountPct = Number(r[idx['Discount percent']] || r[idx['Discount']]) || 0;
    const ownersLabel = r[idx['Estimated owners']].trim();
    const ownersMid = parseOwnersMid(ownersLabel);
    const peakCcu = Number(r[idx['Peak CCU']]) || 0;
    const positive = Number(r[idx['Positive']]) || 0;
    const negative = Number(r[idx['Negative']]) || 0;
    const totalReviews = positive + negative;
    const positiveRate = totalReviews > 0 ? Number(((positive / totalReviews) * 100).toFixed(1)) : 0;
    const recommendations = Number(r[idx['Recommendations']]) || 0;
    const avgPlaytime = Number(r[idx['Average playtime forever']]) || 0;
    const medPlaytime = Number(r[idx['Median playtime forever']]) || 0;
    const metacritic = Number(r[idx['Metacritic score']]) || 0;
    const windows = r[idx['Windows']].toLowerCase() === 'true' ? 1 : 0;
    const mac = r[idx['Mac']].toLowerCase() === 'true' ? 1 : 0;
    const linux = r[idx['Linux']].toLowerCase() === 'true' ? 1 : 0;
    const genres = r[idx['Genres']]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6)
      .join('|');
    const tags = r[idx['Tags']]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 12)
      .join('|');
    const developers = r[idx['Developers']].split(',')[0]?.trim() || '';
    const publishers = r[idx['Publishers']].split(',')[0]?.trim() || '';
    const usesAi = r[idx['Uses AI']].toLowerCase() === 'true' ? 1 : 0;
    const hasPriceHistory = phAppIds.has(appId) ? 1 : 0;

    if (price === 0) macro.freeGames++;
    else macro.paidGames++;
    if (genres.includes('Indie')) macro.indieGames++;
    if (usesAi) macro.usesAiGames++;
    if (year >= 2018 && year <= 2026) {
      macro.releasesByYear[year] = (macro.releasesByYear[year] || 0) + 1;
    }
    if (year >= 2021) {
      macro.modern2021Plus++;
      if (totalReviews < 50) macro.modern2021Under50Reviews++;
    }

    if (!name || !genres) return;

    const record = {
      totalReviews,
      row: [
        appId, name, relRaw, year, month, price.toFixed(2), initialPrice.toFixed(2),
        discountPct, ownersMid, ownersLabel, peakCcu, positive, negative, totalReviews,
        positiveRate, recommendations, avgPlaytime, medPlaytime, metacritic,
        windows, mac, linux, genres, tags, developers, publishers, usesAi, hasPriceHistory,
      ],
    };

    if (hasPriceHistory) {
      historyMatches.push(record);
    } else if (year >= 2021 && totalReviews >= 100) {
      modernPool.push(record);
    }
  });

  modernPool.sort((a, b) => b.totalReviews - a.totalReviews);
  const targetCurated = [...historyMatches, ...modernPool.slice(0, 2500 - historyMatches.length)];

  const gamesOutHeader = [
    'app_id', 'name', 'release_date', 'release_year', 'release_month', 'price', 'initial_price',
    'discount_pct', 'estimated_owners_mid', 'estimated_owners_label', 'peak_ccu',
    'positive', 'negative', 'total_reviews', 'positive_rate_pct', 'recommendations',
    'avg_playtime_min', 'median_playtime_min', 'metacritic_score',
    'windows', 'mac', 'linux', 'genres', 'tags', 'developers', 'publishers',
    'uses_ai', 'has_price_history',
  ];

  fs.writeFileSync(
    path.join(OUT_DIR, 'steam_market_games.csv'),
    [gamesOutHeader.join(','), ...targetCurated.map((g) => g.row.map(escapeCsv).join(','))].join('\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(OUT_DIR, 'steam_macro_audit.json'),
    JSON.stringify(macro, null, 2),
    'utf8'
  );

  console.log('Done! Price history rows:', phCleanRows.length, '(header cols:', phHeader.length, ')');
  console.log('Curated games:', targetCurated.length, '(history matches:', historyMatches.length, ')');
  console.log('Macro:', JSON.stringify(macro));
}

main();
