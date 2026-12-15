import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import {
  DollarSign,
  LayoutGrid,
  Maximize2,
  Menu,
  Minimize2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Tags,
  X,
} from 'lucide-react';
import { GameDetailModal } from './components/GameDetailModal';
import { GlobalFilterBar } from './components/GlobalFilterBar';
import { OverviewPage } from './pages/OverviewPage';
import type {
  HistoryByAppMap,
  PageId,
  PriceTierKey,
  SteamFilterState,
  SteamGameRecord,
  SteamPrecomputedBundle,
} from './types/steam';
import { applySteamFilters } from './utils/steamEngine';
import type { Lang } from './utils/steamLocale';

const PricingPage = lazy(() =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage }))
);
const GenresTagsPage = lazy(() =>
  import('./pages/GenresTagsPage').then((m) => ({ default: m.GenresTagsPage }))
);
const PublisherPriceTool = lazy(() =>
  import('./components/PublisherPriceTool').then((m) => ({ default: m.PublisherPriceTool }))
);

const LANG_STORAGE_KEY = 'steam_dashboard_lang_v1';

function readStoredLang(): Lang {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY) === 'en' ? 'en' : 'az';
  } catch {
    return 'az';
  }
}

interface NavDef {
  id: PageId;
  icon: typeof LayoutGrid;
  az: { label: string; subtitle: string };
  en: { label: string; subtitle: string };
}

const NAV_ITEMS: NavDef[] = [
  {
    id: 'overview',
    icon: LayoutGrid,
    az: { label: 'İdarə Paneli', subtitle: 'Tam 155,369 oyunlu Steam bazar analizi' },
    en: { label: 'Dashboard', subtitle: 'Full 155,369-game Steam market analytics' },
  },
  {
    id: 'pricing',
    icon: DollarSign,
    az: { label: 'Qiymət və Endirimlər', subtitle: 'Qiymət qrupları, endirim dalğaları və doyma' },
    en: { label: 'Pricing & Discounts', subtitle: 'Price tiers, discount waves and supply surge' },
  },
  {
    id: 'genres-tags',
    icon: Tags,
    az: { label: 'Janrlar və Teqlər', subtitle: 'Populyar teqlər, janr matrisi və oyun kataloqu' },
    en: { label: 'Genres & Tags', subtitle: 'Top tags, genre performance matrix and catalog' },
  },
];

const PRICE_TIERS_ORDERED: PriceTierKey[] = [
  'Pulsuz ($0)',
  'Büdcə ($0.01–$9.99)',
  'İndi Standart ($10–$19.99)',
  'Orta / AA ($20–$39.99)',
  'Premium / AAA ($40+)',
];

function BrandGamingIcon() {
  return (
    <svg viewBox="0 0 256 256" className="h-9 w-9" aria-hidden="true">
      <path
        fill="#3B82F6"
        fillRule="evenodd"
        d="M128 8 A120 120 0 1 1 127.99 8 Z M128 18 A110 110 0 1 0 128.01 18 Z"
      />
      <circle cx="128" cy="128" r="110" fill="#0F1522" />
      <path fill="#3B82F6" d="M72 72 C75 64 84 60 98 60 H108 C110 60 112 62 112 64 V72 H72 Z" />
      <path fill="#3B82F6" d="M184 72 C181 64 172 60 158 60 H148 C146 60 144 62 144 64 V72 H184 Z" />
      <path
        fill="#F8FAFC"
        fillRule="evenodd"
        d="M128 78 L164 78 C194 78 212 98 218 136 C222 162 212 186 194 186 C179 186 169 173 159 156 C153 146 144 144 128 144 C112 144 103 146 97 156 C87 173 77 186 62 186 C44 186 34 162 38 136 C44 98 62 78 92 78 Z
           M79 92 H93 V106 H107 V120 H93 V134 H79 V120 H65 V106 H79 Z
           M179 103 A10 10 0 1 0 179 102.9 Z
           M159 123 A10 10 0 1 0 159 122.9 Z"
      />
      <polygon fill="#3B82F6" points="128,99 139,110 128,121 117,110" />
    </svg>
  );
}

export function App() {
  const [bundle, setBundle] = useState<SteamPrecomputedBundle | null>(null);
  const [explorerGames, setExplorerGames] = useState<SteamGameRecord[]>([]);
  const [historyByApp, setHistoryByApp] = useState<HistoryByAppMap>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [priceToolOpen, setPriceToolOpen] = useState(false);
  const [inspectedGame, setInspectedGame] = useState<SteamGameRecord | null>(null);
  const [lang, setLang] = useState<Lang>(readStoredLang);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.title =
      lang === 'en'
        ? 'Steam Market Analytics & Publisher Price Advisor'
        : 'Steam Bazar Analitikası və Nəşriyyatçı Qiymət Seçimi';
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  const [filters, setFilters] = useState<SteamFilterState>({
    yearFrom: 2010,
    yearTo: 2026,
    genres: [],
    tags: [],
    priceTiers: [],
    platform: 'all',
    indieFilter: 'all',
    aiFilter: 'all',
    search: '',
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        setLoading(true);
        const [bundleRes, gamesRes, histRes] = await Promise.all([
          fetch('/data/steam_precomputed.json'),
          fetch('/data/steam_games_index.json'),
          fetch('/data/steam_history_by_app.json'),
        ]);
        if (!bundleRes.ok || !gamesRes.ok || !histRes.ok) {
          throw new Error('Əvvəlcədən hazırlanmış Steam JSON faylları yüklənmədi.');
        }
        const [bundleJson, gamesJson, histJson] = await Promise.all([
          bundleRes.json() as Promise<SteamPrecomputedBundle>,
          gamesRes.json() as Promise<SteamGameRecord[]>,
          histRes.json() as Promise<HistoryByAppMap>,
        ]);
        if (cancelled) return;

        const validYears = gamesJson.map((g) => g.release_year).filter((y) => y > 0);
        const minY = Math.min(...validYears);
        const maxY = Math.max(...validYears);

        setBundle(bundleJson);
        setExplorerGames(gamesJson);
        setHistoryByApp(histJson);
        setFilters((prev) => ({
          ...prev,
          yearFrom: minY,
          yearTo: maxY,
        }));
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Məlumatların yüklənməsində naməlum xəta');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const togglePresentationFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Tam ekran məhdud mühitdə bloklana bilər
    }
  };

  const gamesById = useMemo(() => {
    const map = new Map<string, SteamGameRecord>();
    explorerGames.forEach((g) => map.set(g.app_id, g));
    bundle?.spotlightGames.forEach((s) => map.set(s.game.app_id, s.game));
    return map;
  }, [explorerGames, bundle]);

  const yearBounds = useMemo(() => {
    const ys = Array.from(
      new Set(explorerGames.map((g) => g.release_year).filter((y) => y > 0))
    ).sort((a, b) => a - b);
    return {
      years: ys,
      minYear: ys[0] ?? 2010,
      maxYear: ys[ys.length - 1] ?? 2026,
    };
  }, [explorerGames]);

  const filterOptions = useMemo(() => {
    const genreCounts: Record<string, number> = {};
    const tagCounts: Record<string, number> = {};
    explorerGames.forEach((g) => {
      g.genres.forEach((gn) => (genreCounts[gn] = (genreCounts[gn] || 0) + 1));
      g.tags.forEach((tg) => (tagCounts[tg] = (tagCounts[tg] || 0) + 1));
    });
    return {
      years: yearBounds.years,
      genres: Object.entries(genreCounts)
        .filter(([, c]) => c >= 10)
        .map(([g]) => g),
      tags: Object.entries(tagCounts)
        .filter(([, c]) => c >= 20)
        .map(([t]) => t),
      priceTiers: PRICE_TIERS_ORDERED.filter((tier) =>
        explorerGames.some((g) => g.price_tier === tier)
      ),
    };
  }, [explorerGames, yearBounds.years]);

  const filteredGames = useMemo(
    () => applySteamFilters(explorerGames, filters),
    [explorerGames, filters]
  );

  const activeFilterCount = useMemo(() => {
    return (
      (filters.yearFrom !== yearBounds.minYear ? 1 : 0) +
      (filters.yearTo !== yearBounds.maxYear ? 1 : 0) +
      (filters.genres.length > 0 ? 1 : 0) +
      (filters.tags.length > 0 ? 1 : 0) +
      (filters.priceTiers.length > 0 ? 1 : 0) +
      (filters.platform !== 'all' ? 1 : 0) +
      (filters.indieFilter !== 'all' ? 1 : 0) +
      (filters.aiFilter !== 'all' ? 1 : 0) +
      (filters.search.trim() !== '' ? 1 : 0)
    );
  }, [filters, yearBounds]);

  const handleResetFilters = () => {
    setFilters({
      yearFrom: yearBounds.minYear,
      yearTo: yearBounds.maxYear,
      genres: [],
      tags: [],
      priceTiers: [],
      platform: 'all',
      indieFilter: 'all',
      aiFilter: 'all',
      search: '',
    });
  };

  const activeNav = NAV_ITEMS.find((n) => n.id === activePage)!;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-obsidian)] text-white">
        <div className="text-center">
          <div className="mx-auto flex justify-center">
            <BrandGamingIcon />
          </div>
          <p className="mt-4 text-sm font-medium text-[var(--color-text-inverse-muted)]">
            {lang === 'en' ? 'Loading Steam analytics bundle...' : 'Hazır Steam analitik paketi açılır...'}
          </p>
        </div>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--color-obsidian)] p-6">
        <div className="surface-card max-w-md p-6 text-center">
          <p className="text-sm font-semibold text-[var(--color-danger)]">
            {lang === 'en' ? 'Data Load Error' : 'Məlumatların Yüklənməsi Xətası'}
          </p>
          <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
            {error ?? (lang === 'en' ? 'Unable to initialize Steam analytics.' : 'Steam analitikası başladıla bilmədi.')}
          </p>
        </div>
      </div>
    );
  }

  const isFiltered = activeFilterCount > 0;

  return (
    <div className="app-shell">
      <aside
        className="hidden h-full w-[76px] shrink-0 flex-col items-center justify-between py-5 lg:flex"
        aria-label={lang === 'en' ? 'Primary navigation' : 'Əsas naviqasiya'}
      >
        <button
          type="button"
          onClick={() => setActivePage('overview')}
          className="rounded-full transition hover:scale-105"
          title={lang === 'en' ? 'Steam Market Analytics' : 'Steam Bazar Analitikası'}
          aria-label={lang === 'en' ? 'Go to dashboard' : 'İdarə panelinə keç'}
        >
          <BrandGamingIcon />
        </button>

        <nav className="flex flex-col items-center gap-3">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const label = item[lang].label;
            return (
              <div key={item.id} className="group relative flex items-center">
                <button
                  type="button"
                  onClick={() => setActivePage(item.id)}
                  aria-label={label}
                  aria-current={active ? 'page' : undefined}
                  className={`rail-btn ${active ? 'rail-btn--active' : ''}`}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={1.9} />
                </button>
                <span className="pointer-events-none absolute left-14 z-40 rounded-lg bg-[#1c1f27] px-2.5 py-1 text-xs font-medium whitespace-nowrap text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                  {label}
                </span>
              </div>
            );
          })}
        </nav>

        <div className="flex flex-col items-center gap-2.5">
          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="rail-btn"
              title={lang === 'en' ? 'Reset all filters' : 'Bütün filtrləri sıfırla'}
              aria-label={lang === 'en' ? 'Reset all filters' : 'Bütün filtrləri sıfırla'}
            >
              <RotateCcw className="h-[17px] w-[17px]" strokeWidth={1.9} />
            </button>
          )}
          <button
            type="button"
            onClick={togglePresentationFullscreen}
            className="rail-btn"
            title={
              isFullscreen
                ? lang === 'en'
                  ? 'Exit fullscreen'
                  : 'Tam ekrandan çıx'
                : lang === 'en'
                  ? 'Fullscreen presentation mode'
                  : 'Tam ekran təqdimat rejimi'
            }
            aria-label={
              isFullscreen
                ? lang === 'en'
                  ? 'Exit fullscreen'
                  : 'Tam ekrandan çıx'
                : lang === 'en'
                  ? 'Fullscreen presentation mode'
                  : 'Tam ekran təqdimat rejimi'
            }
          >
            {isFullscreen ? (
              <Minimize2 className="h-[17px] w-[17px]" strokeWidth={1.9} />
            ) : (
              <Maximize2 className="h-[17px] w-[17px]" strokeWidth={1.9} />
            )}
          </button>
        </div>
      </aside>

      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-68 flex-col bg-[var(--color-obsidian)] p-5 text-white">
            <div className="flex items-center justify-between pb-6">
              <div className="flex items-center gap-2.5">
                <BrandGamingIcon />
                <span className="text-sm font-bold tracking-tight">
                  {lang === 'en' ? 'Steam Analytics' : 'Steam Analitika'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-white/15 text-white/70 hover:text-white"
                aria-label={lang === 'en' ? 'Close menu' : 'Menyunu bağla'}
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-2">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActivePage(item.id);
                      setMobileNavOpen(false);
                    }}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-full px-4 py-2.5 text-left text-sm font-medium transition ${
                      active ? 'bg-white text-[var(--color-obsidian)]' : 'text-white/75 hover:bg-white/10'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item[lang].label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-white/10 pt-4 text-xs text-white/60">
              {bundle.macro.totalCatalogGames.toLocaleString()}{' '}
              {lang === 'en' ? 'catalog' : 'kataloq'} · {explorerGames.length.toLocaleString()}{' '}
              {lang === 'en' ? 'sample' : 'nümunə'}
            </div>
          </aside>
        </div>
      )}

      <div className="app-canvas">
        <header className="flex flex-wrap items-center justify-between gap-4 px-5 pt-6 pb-4 sm:px-7">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] text-[var(--color-text-primary)] lg:hidden"
              aria-label={lang === 'en' ? 'Open menu' : 'Menyunu aç'}
            >
              <Menu className="h-5 w-5" />
            </button>
            <div>
              <h1 className="text-[26px] leading-tight font-bold tracking-[-0.03em] text-[var(--color-text-primary)] sm:text-[30px]">
                {activeNav[lang].label}
              </h1>
              <p className="mt-0.5 text-xs font-medium text-[var(--color-text-secondary)]">
                {activeNav[lang].subtitle}
                {isFiltered && (
                  <span className="ml-2 text-[var(--color-accent)] tabular-nums">
                    · {lang === 'en' ? 'Filtered:' : 'Filtr seçimi:'}{' '}
                    {filteredGames.length.toLocaleString()} / {explorerGames.length.toLocaleString()}
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--color-text-secondary)]"
                strokeWidth={1.9}
              />
              <input
                type="search"
                value={filters.search}
                onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
                placeholder={
                  lang === 'en'
                    ? 'Search game, tag, genre, studio...'
                    : 'Oyun, teq, janr, studiya axtar...'
                }
                aria-label={lang === 'en' ? 'Search Steam games' : 'Steam oyunlarında axtarış'}
                className="h-10 w-48 rounded-full border border-transparent bg-[var(--color-surface-muted)] pr-4 pl-10 text-xs font-medium text-[var(--color-text-primary)] transition placeholder:text-[var(--color-text-secondary)] focus:border-[var(--color-border-strong)] focus:bg-white focus:outline-none sm:w-60"
              />
            </div>

            <button
              type="button"
              onClick={() => setFilterDrawerOpen((v) => !v)}
              aria-expanded={filterDrawerOpen}
              className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-semibold transition ${
                filterDrawerOpen || isFiltered
                  ? 'bg-[#13151a] text-white'
                  : 'btn-light-pill'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{lang === 'en' ? 'Filters' : 'Filtrlər'}</span>
              {isFiltered && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--color-accent)] px-1.5 text-[11px] font-bold text-white tabular-nums">
                  {activeFilterCount}
                </span>
              )}
            </button>

            <div
              role="group"
              aria-label={lang === 'en' ? 'Language switcher' : 'Dil seçimi'}
              className="relative inline-grid h-10 grid-cols-2 items-center rounded-full border border-[var(--color-border)] bg-[var(--color-surface-muted)] p-1"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#13151a] transition-transform duration-200 ease-out ${
                  lang === 'en' ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                onClick={() => setLang('az')}
                aria-pressed={lang === 'az'}
                className={`relative z-10 w-10 text-center text-xs font-semibold transition-colors ${
                  lang === 'az'
                    ? 'text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                AZ
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                className={`relative z-10 w-10 text-center text-xs font-semibold transition-colors ${
                  lang === 'en'
                    ? 'text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                EN
              </button>
            </div>
          </div>
        </header>

        <GlobalFilterBar
          isOpen={filterDrawerOpen}
          filters={filters}
          options={filterOptions}
          totalCount={explorerGames.length}
          filteredCount={filteredGames.length}
          activeFilterCount={activeFilterCount}
          lang={lang}
          onChange={setFilters}
          onReset={handleResetFilters}
          onClose={() => setFilterDrawerOpen(false)}
        />

        <main className="mx-auto w-full max-w-[1440px] min-w-0 flex-1 overflow-x-clip px-5 pt-2 pb-24 sm:px-7 lg:overflow-y-auto">
          {activePage === 'overview' && (
            <OverviewPage
              bundle={bundle}
              filteredGames={filteredGames}
              isFiltered={isFiltered}
              lang={lang}
              onNavigate={setActivePage}
              onOpenPriceTool={() => setPriceToolOpen(true)}
              onOpenFilters={() => setFilterDrawerOpen(true)}
              onSelectGenre={(genre) =>
                setFilters((prev) => ({
                  ...prev,
                  genres: prev.genres[0] === genre ? [] : [genre],
                }))
              }
              onInspectGame={setInspectedGame}
              activeGenre={filters.genres[0] ?? null}
            />
          )}
          {activePage === 'pricing' && (
            <Suspense
              fallback={
                <div className="surface-card p-12 text-center text-xs text-[var(--color-text-secondary)]">
                  {lang === 'en' ? 'Loading view...' : 'Səhifə açılır...'}
                </div>
              }
            >
              <PricingPage
                bundle={bundle}
                filteredGames={filteredGames}
                isFiltered={isFiltered}
                lang={lang}
                onResetFilters={handleResetFilters}
              />
            </Suspense>
          )}
          {activePage === 'genres-tags' && (
            <Suspense
              fallback={
                <div className="surface-card p-12 text-center text-xs text-[var(--color-text-secondary)]">
                  {lang === 'en' ? 'Loading view...' : 'Səhifə açılır...'}
                </div>
              }
            >
              <GenresTagsPage
                bundle={bundle}
                filteredGames={filteredGames}
                isFiltered={isFiltered}
                lang={lang}
                onInspectGame={setInspectedGame}
                onResetFilters={handleResetFilters}
              />
            </Suspense>
          )}
        </main>
      </div>

      <Suspense fallback={null}>
        <PublisherPriceTool
          bundle={bundle}
          gamesById={gamesById}
          explorerGames={explorerGames}
          isOpen={priceToolOpen}
          hasNestedModal={Boolean(inspectedGame)}
          lang={lang}
          onOpen={() => setPriceToolOpen(true)}
          onMinimize={() => setPriceToolOpen(false)}
          onInspectGame={setInspectedGame}
        />
      </Suspense>

      <GameDetailModal
        game={inspectedGame}
        historyByApp={historyByApp}
        lang={lang}
        onClose={() => setInspectedGame(null)}
      />
    </div>
  );
}

export default App;
