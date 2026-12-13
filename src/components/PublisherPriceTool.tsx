import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Eye, Maximize2, Minimize2, Plus, RotateCcw, X } from 'lucide-react';
import { SelectMenu, type SelectOption } from './SelectMenu';
import type { SteamGameRecord, SteamPrecomputedBundle } from '../types/steam';
import {
  formatCompactNum,
  getMonthFull,
  tGenre,
  tTag,
  tTierShort,
  type Lang,
} from '../utils/steamLocale';
import {
  getSecondaryTagsFor,
  getTagsForGenre,
  normalizeCascadingInput,
  resolvePublisherPrice,
  type CopilotInput,
} from '../utils/steamMlAndCopilot';

interface PublisherPriceToolProps {
  bundle: SteamPrecomputedBundle;
  gamesById: Map<string, SteamGameRecord>;
  explorerGames: SteamGameRecord[];
  isOpen: boolean;
  hasNestedModal: boolean;
  lang: Lang;
  onOpen: () => void;
  onMinimize: () => void;
  onInspectGame: (game: SteamGameRecord) => void;
}

const STORAGE_KEY = 'steam_price_tool_input_v2';

const STRATEGY_OPTIONS: Array<{ value: CopilotInput['pricingStrategy']; az: string; en: string }> = [
  { value: 'volume', az: 'Həcm', en: 'Volume' },
  { value: 'balanced', az: 'Balanslı', en: 'Balanced' },
  { value: 'margin', az: 'Premium', en: 'Premium' },
];

function createDefaultInput(bundle: SteamPrecomputedBundle): CopilotInput {
  const defaultGenre = bundle.copilotMeta.topGenres[0] ?? 'Indie';
  const tags = getTagsForGenre(bundle, defaultGenre);
  const defaultTag = tags.find((t) => t.tag === 'Singleplayer')?.tag ?? tags[0]?.tag ?? '';
  return {
    genre: defaultGenre,
    primaryTag: defaultTag,
    secondaryTag: '',
    playtimeHours: 12,
    targetMonth: 4,
    isIndie: true,
    releaseStage: 'full',
    multiOs: false,
    pricingStrategy: 'balanced',
    usesAi: false,
  };
}

function loadInitialInput(bundle: SteamPrecomputedBundle): CopilotInput {
  const fallback = createDefaultInput(bundle);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<CopilotInput>;
    if (!parsed || typeof parsed !== 'object') return fallback;
    const genre =
      typeof parsed.genre === 'string' && bundle.copilotMeta.topGenres.includes(parsed.genre)
        ? parsed.genre
        : fallback.genre;
    const merged: CopilotInput = {
      genre,
      primaryTag: typeof parsed.primaryTag === 'string' ? parsed.primaryTag : fallback.primaryTag,
      secondaryTag:
        typeof parsed.secondaryTag === 'string' ? parsed.secondaryTag : fallback.secondaryTag,
      playtimeHours:
        typeof parsed.playtimeHours === 'number' ? parsed.playtimeHours : fallback.playtimeHours,
      targetMonth:
        typeof parsed.targetMonth === 'number' && parsed.targetMonth >= 1 && parsed.targetMonth <= 12
          ? Math.round(parsed.targetMonth)
          : fallback.targetMonth,
      isIndie: typeof parsed.isIndie === 'boolean' ? parsed.isIndie : fallback.isIndie,
      releaseStage: parsed.releaseStage === 'early_access' ? 'early_access' : 'full',
      multiOs: typeof parsed.multiOs === 'boolean' ? parsed.multiOs : fallback.multiOs,
      pricingStrategy:
        parsed.pricingStrategy === 'volume' ||
        parsed.pricingStrategy === 'margin' ||
        parsed.pricingStrategy === 'balanced'
          ? parsed.pricingStrategy
          : fallback.pricingStrategy,
      usesAi: typeof parsed.usesAi === 'boolean' ? parsed.usesAi : fallback.usesAi,
    };
    return normalizeCascadingInput(bundle, merged);
  } catch {
    return fallback;
  }
}

export function PublisherPriceTool({
  bundle,
  gamesById,
  explorerGames,
  isOpen,
  hasNestedModal,
  lang,
  onOpen,
  onMinimize,
  onInspectGame,
}: PublisherPriceToolProps) {
  const { topGenres } = bundle.copilotMeta;
  const bubbleRef = useRef<HTMLButtonElement>(null);
  const minimizeRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const sliderId = useId();

  const [input, setInput] = useState<CopilotInput>(() => loadInitialInput(bundle));
  const [nicheExpanded, setNicheExpanded] = useState(false);

  const updateInput = (patch: Partial<CopilotInput>) => {
    setInput((prev) => {
      const next = normalizeCascadingInput(bundle, { ...prev, ...patch });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors in restricted browsers
      }
      return next;
    });
  };

  const resetInput = () => {
    const fresh = createDefaultInput(bundle);
    setInput(fresh);
    setNicheExpanded(false);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  };

  const genreOptions = useMemo<SelectOption[]>(
    () => topGenres.map((g) => ({ value: g, label: tGenre(g, lang) })),
    [topGenres, lang]
  );

  const primaryTagOptions = useMemo<SelectOption[]>(
    () =>
      getTagsForGenre(bundle, input.genre).map((item) => ({
        value: item.tag,
        label: tTag(item.tag, lang),
        hint: item.count > 0 ? formatCompactNum(item.count) : undefined,
      })),
    [bundle, input.genre, lang]
  );

  const secondaryTagOptions = useMemo<SelectOption[]>(() => {
    const dynamicSecs = getSecondaryTagsFor(bundle, input.genre, input.primaryTag);
    return [
      { value: '', label: lang === 'en' ? 'Any (no secondary tag)' : 'Hamısı (əlavə niş yoxdur)' },
      ...dynamicSecs.map((item) => ({
        value: item.tag,
        label: tTag(item.tag, lang),
        hint: formatCompactNum(item.count),
      })),
    ];
  }, [bundle, input.genre, input.primaryTag, lang]);

  const monthOptions = useMemo<SelectOption[]>(
    () =>
      bundle.historyCalendar.map((m) => {
        const cleanTag =
          m.onSaleSharePct < 75
            ? lang === 'en'
              ? 'clean'
              : 'təmiz'
            : m.onSaleSharePct >= 90
              ? lang === 'en'
                ? 'peak'
                : 'pik'
              : lang === 'en'
                ? 'sales'
                : 'endirim';
        return {
          value: String(m.month),
          label: getMonthFull(m.month, lang),
          hint: `${m.onSaleSharePct}% ${cleanTag}`,
        };
      }),
    [bundle.historyCalendar, lang]
  );

  const result = useMemo(
    () => resolvePublisherPrice(bundle, gamesById, explorerGames, input, lang),
    [bundle, gamesById, explorerGames, input, lang]
  );

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      minimizeRef.current?.focus();
    } else if (!isOpen && wasOpenRef.current) {
      bubbleRef.current?.focus();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || hasNestedModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onMinimize();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, hasNestedModal, onMinimize]);

  const paidTiers = useMemo(
    () => result.tierCurve.filter((t) => t.tier !== 'Pulsuz ($0)'),
    [result.tierCurve]
  );
  const maxTierScore = useMemo(
    () => Math.max(1, ...paidTiers.map((t) => t.score)),
    [paidTiers]
  );

  const isIndieLocked = input.genre === 'Indie';
  const showSecondaryPicker = nicheExpanded || input.secondaryTag !== '';

  if (!isOpen) {
    return (
      <div className="pointer-events-none fixed right-0 bottom-5 left-0 z-40 flex justify-center lg:left-[76px]">
        <button
          ref={bubbleRef}
          type="button"
          onClick={onOpen}
          aria-expanded={false}
          aria-label={
            lang === 'en' ? 'Open Publisher Price Advisor' : 'Nəşriyyatçı Qiymət Seçimi Alətini Aç'
          }
          className="pointer-events-auto inline-flex min-h-11 items-center gap-3 rounded-full border border-white/15 bg-[#13151a] px-4 py-2 text-xs font-semibold text-white shadow-[0_12px_32px_rgba(14,16,20,0.28)] transition hover:bg-[#1c1f27] active:scale-[0.98]"
        >
          <span className="h-2 w-2 shrink-0 rounded-full bg-[var(--color-accent)]" />
          <span>{lang === 'en' ? 'Price Advisor' : 'Qiymət Seçimi'}</span>
          <span className="h-3.5 w-px bg-white/15" aria-hidden="true" />
          <span className="font-mono text-xs font-bold text-[#8eb2fb] tabular-nums">
            ${result.recommendedPrice.toFixed(2)}
          </span>
          <Maximize2 className="h-3.5 w-3.5 text-[var(--color-text-inverse-muted)]" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="publisher-price-tool-title"
      className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[var(--color-obsidian)] lg:p-3"
    >
      <div className="flex flex-1 flex-col overflow-hidden bg-[var(--color-canvas)] lg:rounded-[24px]">
        <header className="flex items-center justify-between gap-4 border-b border-[var(--color-border)] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="publisher-price-tool-title"
              className="text-lg font-bold tracking-[-0.02em] text-[var(--color-text-primary)]"
            >
              {lang === 'en' ? 'Publisher Price Advisor' : 'Nəşriyyatçı Qiymət Seçimi'}
            </h2>
            <p className="truncate text-xs text-[var(--color-text-secondary)]">
              {lang === 'en'
                ? `Calibrated on ${bundle.macro.totalCatalogGames.toLocaleString()} games & ${bundle.historyStats.totalRows.toLocaleString()} monthly history records`
                : `${bundle.macro.totalCatalogGames.toLocaleString()} oyunlu kataloq və ${bundle.historyStats.totalRows.toLocaleString()} aylıq qiymət tarixçəsi əsasında`}
            </p>
          </div>

          <button
            ref={minimizeRef}
            type="button"
            onClick={onMinimize}
            aria-label={lang === 'en' ? 'Minimize to bubble' : 'Baloncuğa kiçilt'}
            className="btn-dark-pill inline-flex h-10 shrink-0 items-center gap-2 px-4 text-xs"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>{lang === 'en' ? 'Minimize' : 'Kiçilt'}</span>
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-6 sm:px-8">
          <div className="mx-auto grid w-full max-w-[1160px] grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Left: Golden-Balance Hybrid Inputs (Dual Selects, Continuous Slider, Segmented Controls, Switches) */}
            <section
              aria-label={lang === 'en' ? 'Game profile' : 'Oyun profili'}
              className="surface-card space-y-5 p-5 lg:col-span-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {lang === 'en' ? 'Game Profile' : 'Oyun Profili'}
                </h3>
                <button
                  type="button"
                  onClick={resetInput}
                  className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] transition hover:bg-[var(--color-surface-muted)] hover:text-[var(--color-text-primary)]"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{lang === 'en' ? 'Reset' : 'Sıfırla'}</span>
                </button>
              </div>

              {/* 1. Paired Portal SelectMenus */}
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2.5">
                  <SelectMenu
                    id="pt-genre"
                    label={lang === 'en' ? 'Genre' : 'Janr'}
                    value={input.genre}
                    options={genreOptions}
                    searchable
                    lang={lang}
                    onChange={(val) => updateInput({ genre: val })}
                  />

                  <SelectMenu
                    id="pt-tag"
                    label={lang === 'en' ? 'Core tag' : 'Əsas teq'}
                    value={input.primaryTag}
                    options={primaryTagOptions}
                    searchable
                    align="right"
                    lang={lang}
                    onChange={(val) => updateInput({ primaryTag: val })}
                  />
                </div>

                {!showSecondaryPicker ? (
                  secondaryTagOptions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setNicheExpanded(true)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[var(--color-border-strong)] px-3 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] transition hover:border-[var(--color-accent)] hover:text-[var(--color-accent)]"
                    >
                      <Plus className="h-3 w-3" />
                      <span>
                        {lang === 'en'
                          ? `Refine sub-niche (${secondaryTagOptions.length - 1})`
                          : `Nişi dəqiqləşdir (${secondaryTagOptions.length - 1})`}
                      </span>
                    </button>
                  )
                ) : (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                        {lang === 'en' ? 'Sub-niche tag' : 'İkinci niş teqi'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          updateInput({ secondaryTag: '' });
                          setNicheExpanded(false);
                        }}
                        aria-label={lang === 'en' ? 'Clear sub-niche' : 'İkinci nişi sil'}
                        className="inline-flex items-center gap-0.5 text-[11px] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                    <SelectMenu
                      id="pt-secondary-tag"
                      ariaLabel={lang === 'en' ? 'Sub-niche tag' : 'İkinci niş teqi'}
                      value={input.secondaryTag}
                      options={secondaryTagOptions}
                      searchable
                      lang={lang}
                      onChange={(val) => updateInput({ secondaryTag: val })}
                    />
                  </div>
                )}
              </div>

              {/* 2. Continuous Playtime Slider + 1-Tap Scale Segmented Control */}
              <div className="space-y-4 border-t border-[var(--color-border)] pt-4">
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <label
                      htmlFor={sliderId}
                      className="text-[11px] font-medium text-[var(--color-text-secondary)]"
                    >
                      {lang === 'en' ? 'Estimated playtime' : 'Orta oyun müddəti'}
                    </label>
                    <span className="rounded-full bg-[var(--color-surface-muted)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--color-text-primary)] tabular-nums">
                      {input.playtimeHours >= 80 ? '80+' : input.playtimeHours}{' '}
                      {lang === 'en' ? 'hrs' : 'saat'}
                    </span>
                  </div>
                  <input
                    id={sliderId}
                    type="range"
                    min={2}
                    max={80}
                    step={1}
                    value={input.playtimeHours}
                    onChange={(e) => updateInput({ playtimeHours: Number(e.target.value) })}
                    className="range-slider"
                  />
                  <div className="mt-1 flex justify-between text-[10px] text-[var(--color-text-muted)] tabular-nums">
                    <span>{lang === 'en' ? '2h short' : '2s qısa'}</span>
                    <span>{lang === 'en' ? '20h' : '20s'}</span>
                    <span>{lang === 'en' ? '80h+ epic' : '80s+ epik'}</span>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {lang === 'en' ? 'Publisher scale' : 'Nəşr miqyası'}
                    </span>
                    {isIndieLocked && (
                      <span className="text-[11px] text-[var(--color-text-muted)]">
                        {lang === 'en' ? 'Indie genre active' : 'İndi janrı aktivdir'}
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-1 rounded-xl bg-[var(--color-surface-muted)] p-1">
                    <button
                      type="button"
                      onClick={() => updateInput({ isIndie: true })}
                      className={`h-8 rounded-lg text-xs font-semibold transition ${
                        input.isIndie
                          ? 'bg-[#13151a] text-white'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {lang === 'en' ? 'Indie Team' : 'İndi (Indie)'}
                    </button>
                    <button
                      type="button"
                      disabled={isIndieLocked}
                      title={
                        isIndieLocked
                          ? lang === 'en'
                            ? 'Locked to Indie when Genre is Indie'
                            : 'İndi janrı seçildikdə Studiya deaktiv olur'
                          : undefined
                      }
                      onClick={() => updateInput({ isIndie: false })}
                      className={`h-8 rounded-lg text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                        !input.isIndie
                          ? 'bg-[#13151a] text-white'
                          : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {lang === 'en' ? 'Studio / AA+' : 'Studiya'}
                    </button>
                  </div>
                </div>
              </div>

              {/* 3. Hairline Switch Rows for Booleans */}
              <div className="divide-y divide-[var(--color-border)] border-t border-[var(--color-border)] pt-1">
                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs font-medium text-[var(--color-text-primary)]">
                    {lang === 'en' ? 'Early Access launch' : 'Erkən Çıxış (Early Access)'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={input.releaseStage === 'early_access'}
                    aria-label={lang === 'en' ? 'Early Access launch' : 'Erkən Çıxış'}
                    onClick={() =>
                      updateInput({
                        releaseStage:
                          input.releaseStage === 'early_access' ? 'full' : 'early_access',
                      })
                    }
                    className="switch-track shrink-0"
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs font-medium text-[var(--color-text-primary)]">
                    {lang === 'en' ? 'Mac & Linux support' : 'Mac & Linux dəstəyi'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={input.multiOs}
                    aria-label={lang === 'en' ? 'Mac & Linux support' : 'Mac & Linux dəstəyi'}
                    onClick={() => updateInput({ multiOs: !input.multiOs })}
                    className="switch-track shrink-0"
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>

                <div className="flex items-center justify-between py-2.5">
                  <span className="text-xs font-medium text-[var(--color-text-primary)]">
                    {lang === 'en' ? 'AI content disclosure' : 'Sİ istifadəsi bəyanı'}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={input.usesAi}
                    aria-label={lang === 'en' ? 'AI content disclosure' : 'Sİ istifadəsi bəyanı'}
                    onClick={() => updateInput({ usesAi: !input.usesAi })}
                    className="switch-track shrink-0"
                  >
                    <span className="switch-thumb" />
                  </button>
                </div>
              </div>

              {/* 4. Discrete Strategy Tabs + Smart Portal Month Picker */}
              <div className="space-y-3.5 border-t border-[var(--color-border)] pt-4">
                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-[var(--color-text-secondary)]">
                    {lang === 'en' ? 'Pricing focus' : 'Qiymət strategiyası'}
                  </span>
                  <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--color-surface-muted)] p-1">
                    {STRATEGY_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => updateInput({ pricingStrategy: opt.value })}
                        className={`h-8 rounded-lg text-[11px] font-semibold transition ${
                          input.pricingStrategy === opt.value
                            ? 'bg-[#13151a] text-white'
                            : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {lang === 'en' ? opt.en : opt.az}
                      </button>
                    ))}
                  </div>
                </div>

                <SelectMenu
                  id="pt-month"
                  label={lang === 'en' ? 'Target launch month' : 'Planlanan buraxılış ayı'}
                  value={String(input.targetMonth)}
                  options={monthOptions}
                  lang={lang}
                  onChange={(val) => updateInput({ targetMonth: Number(val) })}
                />
              </div>
            </section>

            {/* Right Side Content (Preserved Structure) */}
            <div className="space-y-4 lg:col-span-8">
              <section
                aria-label={lang === 'en' ? 'Recommended price' : 'Tövsiyə edilən qiymət'}
                className="obsidian-card p-6"
              >
                <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-[11px] font-semibold text-[#8eb2fb]">
                        {result.recommendedTierLabel}
                      </span>
                      <span className="inline-block rounded-full border border-white/15 px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-text-inverse-muted)]">
                        {result.confidenceLabel} · {result.sampleSize.toLocaleString()}{' '}
                        {lang === 'en' ? 'games' : 'oyun'}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-baseline gap-3">
                      <span className="text-[44px] leading-none font-bold tracking-[-0.03em] text-white tabular-nums">
                        ${result.recommendedPrice.toFixed(2)}
                      </span>
                      <span className="text-xs font-medium text-[var(--color-text-inverse-muted)] tabular-nums">
                        {lang === 'en' ? 'safe corridor:' : 'təhlükəsiz aralıq:'} $
                        {result.priceBandLow.toFixed(2)} – ${result.priceBandHigh.toFixed(2)}
                      </span>
                    </div>

                    <p className="mt-2.5 text-xs text-[var(--color-text-inverse-muted)] tabular-nums">
                      {lang === 'en'
                        ? 'Net proceeds after Steam 30% cut:'
                        : 'Steam 30% komissiyadan sonra xalis gəlir:'}{' '}
                      <strong className="text-white">${result.publisherNetLaunch.toFixed(2)}</strong>{' '}
                      {lang === 'en' ? 'at launch' : 'buraxılışda'} ·{' '}
                      <strong className="text-[#8eb2fb]">${result.publisherNetOnSale.toFixed(2)}</strong>{' '}
                      {lang === 'en' ? 'on sale' : 'endirimdə'}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-5 border-t border-white/10 pt-4 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6 tabular-nums">
                    <div>
                      <p className="text-[11px] text-[var(--color-text-inverse-muted)]">
                        {lang === 'en' ? 'Net sale price' : 'Endirimli satış'}
                      </p>
                      <p className="mt-1 text-lg font-bold text-white">
                        ${result.netSalePrice.toFixed(2)}
                      </p>
                      <p className="text-[11px] text-[#8eb2fb]">
                        -{result.seasonalDiscountPct}% {lang === 'en' ? 'seasonal' : 'mövsümi'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--color-text-inverse-muted)]">
                        {lang === 'en' ? 'Expected rating' : 'Gözlənilən rəy'}
                      </p>
                      <p className="mt-1 text-lg font-bold text-white">
                        {result.expectedPositivePct}%
                      </p>
                      <p className="text-[11px] text-[var(--color-text-inverse-muted)]">
                        median {formatCompactNum(result.medianPeerReviews)}{' '}
                        {lang === 'en' ? 'rev.' : 'rəy'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[var(--color-text-inverse-muted)]">
                        {lang === 'en' ? 'Competition' : 'Rəqabət sıxlığı'}
                      </p>
                      <p className="mt-1 text-lg font-bold text-white">
                        {result.saturationScore}/100
                      </p>
                      <p className="text-[11px] text-[#8eb2fb]">{result.saturationLabel}</p>
                    </div>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <section className="surface-card p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                      {lang === 'en' ? 'Catalog Tier Performance' : 'Kataloq Qiymət Performansı'}
                    </h3>
                    <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                      {lang === 'en' ? 'Commercial pool' : 'Kommersiya bazası'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                    {result.matchScopeLabel}
                  </p>

                  <div className="mt-4 space-y-3">
                    {paidTiers.map((tier) => {
                      const active = tier.tier === result.recommendedTier;
                      const widthPct = Math.max(4, (tier.score / maxTierScore) * 100);
                      return (
                        <div key={tier.tier} className="space-y-1 text-xs tabular-nums">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={
                                active
                                  ? 'font-bold text-[var(--color-text-primary)]'
                                  : 'font-medium text-[var(--color-text-secondary)]'
                              }
                            >
                              {tTierShort(tier.tier, lang)}
                            </span>
                            <span className="text-[11px] text-[var(--color-text-secondary)]">
                              <strong className="text-[var(--color-positive)]">
                                {tier.medianPositivePct}%
                              </strong>{' '}
                              · {formatCompactNum(tier.medianReviews)}{' '}
                              {lang === 'en' ? 'rev.' : 'rəy'} ({tier.count.toLocaleString()})
                            </span>
                          </div>
                          <svg
                            viewBox="0 0 100 6"
                            className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-surface-muted)]"
                            preserveAspectRatio="none"
                            aria-hidden="true"
                          >
                            <rect
                              x={0}
                              y={0}
                              width={widthPct}
                              height={6}
                              rx={3}
                              fill={active ? '#4c7bf4' : '#9aa2b3'}
                            />
                          </svg>
                        </div>
                      );
                    })}
                  </div>
                </section>

                <section className="surface-card flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                        {lang === 'en' ? 'Discount & Launch Timing' : 'Endirim və Buraxılış Ayı'}
                      </h3>
                      <span className="text-[11px] font-medium text-[var(--color-text-secondary)]">
                        {lang === 'en' ? '13,119 history rows' : '13,119 tarixçə'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      {result.historySourceLabel}
                    </p>

                    <div className="mt-3.5">
                      <svg
                        viewBox="0 0 264 62"
                        className="h-16 w-full"
                        role="img"
                        aria-label={
                          lang === 'en'
                            ? '12-month Steam sale density'
                            : '12 ay üzrə Steam endirim sıxlığı'
                        }
                      >
                        {result.calendarMonths.map((m, idx) => {
                          const selected = m.month === input.targetMonth;
                          const crowded = m.onSaleSharePct >= 88;
                          const barH = Math.max(8, Math.round((m.onSaleSharePct / 100) * 40));
                          const x = idx * 22 + 3;
                          const y = 44 - barH;
                          const fill = selected
                            ? crowded
                              ? '#d97706'
                              : '#4c7bf4'
                            : crowded
                              ? '#cbd5e1'
                              : '#8eb2fb';
                          return (
                            <g key={m.month}>
                              <rect x={x} y={y} width={16} height={barH} rx={3} fill={fill} />
                              <text
                                x={x + 8}
                                y={57}
                                textAnchor="middle"
                                fontSize="8"
                                fontWeight={selected ? '700' : '500'}
                                fill={selected ? '#111318' : '#636b7c'}
                              >
                                {m.displayShort}
                              </text>
                            </g>
                          );
                        })}
                      </svg>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 border-t border-[var(--color-border)] pt-3 text-[11px] leading-relaxed text-[var(--color-text-secondary)]">
                    <p className="font-semibold text-[var(--color-text-primary)]">
                      {lang === 'en'
                        ? `Debut discount: -${result.launchDiscountPct}% · Seasonal target: -${result.seasonalDiscountPct}%`
                        : `Debüt endirimi: -${result.launchDiscountPct}% · Mövsümi endirim: -${result.seasonalDiscountPct}%`}
                    </p>
                    <p>{result.timingRecommendation}</p>
                    <p className="text-[var(--color-text-primary)]">
                      <strong>{lang === 'en' ? 'Cleanest windows:' : 'Təmiz aylar:'}</strong>{' '}
                      {result.bestLaunchMonths}
                    </p>
                  </div>
                </section>
              </div>

              {result.benchmarks.length > 0 && (
                <section
                  aria-label={lang === 'en' ? 'Closest peer games' : 'Oxşar rəqib oyunlar'}
                  className="surface-card p-4"
                >
                  <div className="mb-2.5 flex items-center justify-between text-xs">
                    <h3 className="font-semibold text-[var(--color-text-primary)]">
                      {lang === 'en'
                        ? 'Closest 3 Benchmark Peers'
                        : 'Seçilmiş Profilə Ən Yaxın 3 Benchmark Oyun'}
                    </h3>
                    <span className="text-[11px] text-[var(--color-text-secondary)]">
                      {lang === 'en'
                        ? 'Click to inspect price history'
                        : 'Qiymət tarixçəsinə baxmaq üçün klikləyin'}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {result.benchmarks.map((g) => {
                      const msrp = g.initial_price > 0 ? g.initial_price : g.price;
                      return (
                        <button
                          key={g.app_id}
                          type="button"
                          onClick={() => onInspectGame(g)}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] px-3 py-2.5 text-left transition hover:border-[var(--color-border-strong)] hover:bg-white"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                              {g.name}
                            </p>
                            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
                              {g.positive_rate_pct}% · {formatCompactNum(g.total_reviews)}{' '}
                              {lang === 'en' ? 'rev.' : 'rəy'}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-[var(--color-text-primary)] tabular-nums">
                              ${msrp.toFixed(2)}
                            </span>
                            <Eye className="h-3.5 w-3.5 text-[var(--color-text-secondary)]" />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
