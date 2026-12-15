import { useMemo } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { PriceTierKey, SteamFilterState } from '../types/steam';
import { tGenre, tTag, tTier, type Lang } from '../utils/steamLocale';
import { SelectMenu, type SelectOption } from './SelectMenu';

export interface SteamFilterOptions {
  years: number[];
  genres: string[];
  tags: string[];
  priceTiers: PriceTierKey[];
}

interface GlobalFilterBarProps {
  isOpen: boolean;
  filters: SteamFilterState;
  options: SteamFilterOptions;
  totalCount: number;
  filteredCount: number;
  activeFilterCount: number;
  lang: Lang;
  onChange: (next: SteamFilterState) => void;
  onReset: () => void;
  onClose: () => void;
}

export function GlobalFilterBar({
  isOpen,
  filters,
  options,
  totalCount,
  filteredCount,
  activeFilterCount,
  lang,
  onChange,
  onReset,
  onClose,
}: GlobalFilterBarProps) {
  const yearOptions: SelectOption[] = useMemo(
    () =>
      options.years.map((y) => ({
        value: String(y),
        label: String(y),
      })),
    [options.years]
  );

  const genreOptions: SelectOption[] = useMemo(() => {
    const sorted = [...options.genres].sort((a, b) =>
      tGenre(a, lang).localeCompare(tGenre(b, lang), lang)
    );
    return [
      {
        value: '__ALL__',
        label:
          lang === 'en'
            ? `All genres (${options.genres.length})`
            : `Bütün janrlar (${options.genres.length})`,
      },
      ...sorted.map((g) => ({ value: g, label: tGenre(g, lang) })),
    ];
  }, [options.genres, lang]);

  const tagOptions: SelectOption[] = useMemo(() => {
    const sorted = [...options.tags].sort((a, b) =>
      tTag(a, lang).localeCompare(tTag(b, lang), lang)
    );
    return [
      {
        value: '__ALL__',
        label:
          lang === 'en'
            ? `All tags (${options.tags.length})`
            : `Bütün teqlər (${options.tags.length})`,
      },
      ...sorted.map((t) => ({ value: t, label: tTag(t, lang) })),
    ];
  }, [options.tags, lang]);

  const tierOptions: SelectOption[] = useMemo(
    () => [
      {
        value: '__ALL__',
        label: lang === 'en' ? 'All price tiers' : 'Bütün qiymət qrupları',
      },
      ...options.priceTiers.map((tier) => ({ value: tier, label: tTier(tier, lang) })),
    ],
    [options.priceTiers, lang]
  );

  const platformOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: lang === 'en' ? 'All platforms' : 'Bütün platformalar' },
      { value: 'multi', label: lang === 'en' ? 'Multi-OS (2+ OS)' : 'Çoxplatformalı (2+ OS)' },
      { value: 'mac', label: lang === 'en' ? 'macOS support' : 'macOS dəstəyi' },
      { value: 'linux', label: 'Linux / Steam Deck' },
    ],
    [lang]
  );

  const aiOptions: SelectOption[] = useMemo(
    () => [
      { value: 'all', label: lang === 'en' ? 'AI Disclosure: All' : 'Sİ Bəyanı: Hamısı' },
      { value: 'ai', label: lang === 'en' ? 'AI-Disclosed Only' : 'Sİ İstifadəsi Bəyanlı' },
      { value: 'non-ai', label: lang === 'en' ? 'No AI Disclosure' : 'Sİ Bəyanı Olmayan' },
    ],
    [lang]
  );

  if (!isOpen) return null;

  return (
    <div
      className="border-b border-[var(--color-border)] bg-[var(--color-canvas-subtle)] px-5 py-4 sm:px-7"
      role="region"
      aria-label={lang === 'en' ? 'Data filters' : 'Məlumat filtrləri'}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-xs font-semibold text-[var(--color-text-primary)]">
            {lang === 'en' ? 'Active Slice:' : 'Aktiv Kəsim:'}{' '}
            <span className="text-[var(--color-accent)] tabular-nums">
              {filteredCount.toLocaleString()}
            </span>{' '}
            <span className="font-normal text-[var(--color-text-secondary)] tabular-nums">
              / {totalCount.toLocaleString()} {lang === 'en' ? 'games' : 'oyun'}
            </span>
          </span>

          <div className="flex items-center gap-1 rounded-full border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs">
            <span className="pl-1 text-[var(--color-text-secondary)]">
              {lang === 'en' ? 'Release year:' : 'Buraxılış ili:'}
            </span>
            <SelectMenu
              id="filter-year-from"
              ariaLabel={lang === 'en' ? 'Start year' : 'Başlanğıc ili'}
              variant="pill"
              value={String(filters.yearFrom)}
              options={yearOptions}
              lang={lang}
              onChange={(val) => {
                const nextFrom = Number(val);
                onChange({
                  ...filters,
                  yearFrom: nextFrom,
                  yearTo: nextFrom > filters.yearTo ? nextFrom : filters.yearTo,
                });
              }}
            />
            <span className="text-[var(--color-text-muted)]">–</span>
            <SelectMenu
              id="filter-year-to"
              ariaLabel={lang === 'en' ? 'End year' : 'Bitmə ili'}
              variant="pill"
              value={String(filters.yearTo)}
              options={yearOptions}
              lang={lang}
              onChange={(val) => {
                const nextTo = Number(val);
                onChange({
                  ...filters,
                  yearTo: nextTo,
                  yearFrom: nextTo < filters.yearFrom ? nextTo : filters.yearFrom,
                });
              }}
            />
          </div>

          <div
            className="inline-flex items-center rounded-full border border-[var(--color-border)] bg-white p-0.5 text-xs"
            role="group"
            aria-label={lang === 'en' ? 'Indie or studio filter' : 'Indie və ya Studio filtri'}
          >
            {(['all', 'indie', 'studio'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChange({ ...filters, indieFilter: mode })}
                className={`rounded-full px-3 py-1 font-medium transition ${
                  filters.indieFilter === mode
                    ? 'bg-[#13151a] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {mode === 'all'
                  ? lang === 'en'
                    ? 'All Games'
                    : 'Bütün Oyunlar'
                  : mode === 'indie'
                    ? lang === 'en'
                      ? 'Indie Only'
                      : 'Yalnız Indie'
                    : lang === 'en'
                      ? 'Studio / AA–AAA'
                      : 'Studio / AA–AAA'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={onReset}
              className="btn-light-pill inline-flex h-8 items-center gap-1.5 px-3 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {lang === 'en' ? `Reset (${activeFilterCount})` : `Sıfırla (${activeFilterCount})`}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--color-border)] bg-white text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
            aria-label={lang === 'en' ? 'Close filter drawer' : 'Filtr panelini bağla'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        <SelectMenu
          id="filter-genre"
          label={lang === 'en' ? 'Genre' : 'Janr'}
          value={filters.genres[0] ?? '__ALL__'}
          options={genreOptions}
          searchable
          searchPlaceholder={lang === 'en' ? 'Search genres...' : 'Janr axtar...'}
          isActive={filters.genres.length > 0}
          lang={lang}
          onChange={(val) =>
            onChange({ ...filters, genres: val === '__ALL__' ? [] : [val] })
          }
        />

        <SelectMenu
          id="filter-tag"
          label={lang === 'en' ? 'Mechanic / Tag' : 'Mexanika / Teq'}
          value={filters.tags[0] ?? '__ALL__'}
          options={tagOptions}
          searchable
          searchPlaceholder={lang === 'en' ? 'Search tags...' : 'Teq axtar...'}
          isActive={filters.tags.length > 0}
          lang={lang}
          onChange={(val) =>
            onChange({ ...filters, tags: val === '__ALL__' ? [] : [val] })
          }
        />

        <SelectMenu
          id="filter-tier"
          label={lang === 'en' ? 'Price Tier' : 'Qiymət Qrupu'}
          value={filters.priceTiers[0] ?? '__ALL__'}
          options={tierOptions}
          isActive={filters.priceTiers.length > 0}
          lang={lang}
          onChange={(val) =>
            onChange({
              ...filters,
              priceTiers: val === '__ALL__' ? [] : [val as PriceTierKey],
            })
          }
        />

        <SelectMenu
          id="filter-platform"
          label={lang === 'en' ? 'Platform Support' : 'Platforma Dəstəyi'}
          value={filters.platform}
          options={platformOptions}
          isActive={filters.platform !== 'all'}
          lang={lang}
          onChange={(val) =>
            onChange({ ...filters, platform: val as SteamFilterState['platform'] })
          }
        />

        <SelectMenu
          id="filter-ai"
          label={lang === 'en' ? 'AI Disclosure' : 'Sİ İstifadəsi (Uses AI)'}
          value={filters.aiFilter}
          options={aiOptions}
          align="right"
          isActive={filters.aiFilter !== 'all'}
          lang={lang}
          onChange={(val) =>
            onChange({ ...filters, aiFilter: val as SteamFilterState['aiFilter'] })
          }
        />
      </div>
    </div>
  );
}
