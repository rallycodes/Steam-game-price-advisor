import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search } from 'lucide-react';
import type { Lang } from '../utils/steamLocale';

export interface SelectOption {
  value: string;
  label: string;
  hint?: string;
}

interface SelectMenuProps {
  id?: string;
  label?: string;
  ariaLabel?: string;
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  variant?: 'field' | 'pill';
  searchable?: boolean;
  searchPlaceholder?: string;
  align?: 'left' | 'right';
  isActive?: boolean;
  lang?: Lang;
}

export function SelectMenu({
  id,
  label,
  ariaLabel,
  value,
  options,
  onChange,
  variant = 'field',
  searchable = false,
  searchPlaceholder,
  align = 'left',
  isActive = false,
  lang = 'az',
}: SelectMenuProps) {
  const effectivePlaceholder =
    searchPlaceholder ?? (lang === 'en' ? 'Search list...' : 'Siyahıda axtar...');
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);
  const generatedId = useId();
  const buttonId = id ?? generatedId;
  const listboxId = `${buttonId}-listbox`;

  const selectedOption = options.find((opt) => opt.value === value) ?? options[0];

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((opt) => opt.label.toLowerCase().includes(q));
  }, [options, query]);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      triggerRef.current?.focus();
    }
  }, []);

  const updatePosition = useCallback(() => {
    const triggerEl = triggerRef.current;
    const menuEl = menuRef.current;
    if (!triggerEl || !menuEl) return;

    const rect = triggerEl.getBoundingClientRect();
    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      closeMenu(false);
      return;
    }

    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const spaceBelow = viewportH - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < 230 && spaceAbove > spaceBelow;
    const availH = Math.max(120, openUpward ? spaceAbove : spaceBelow);
    const chromeH = searchable ? 54 : 16;
    const listMaxH = Math.max(96, Math.min(256, availH - chromeH));

    const menuW = Math.min(280, Math.max(rect.width, 200));
    const rawLeft = align === 'right' ? rect.right - menuW : rect.left;
    const clampedLeft = Math.max(8, Math.min(rawLeft, viewportW - menuW - 8));

    menuEl.style.setProperty('--menu-w', `${menuW}px`);
    menuEl.style.setProperty('--menu-left', `${clampedLeft}px`);
    menuEl.style.setProperty('--menu-max-h', `${listMaxH}px`);

    const measuredH = menuEl.offsetHeight;
    const topPos = openUpward
      ? Math.max(8, rect.top - measuredH - 6)
      : Math.min(viewportH - measuredH - 8, rect.bottom + 6);

    menuEl.style.setProperty('--menu-top', `${Math.max(8, topPos)}px`);
  }, [align, closeMenu, searchable]);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
  }, [open, filteredOptions.length, updatePosition]);

  useEffect(() => {
    if (!open) return;

    let rafId = 0;
    const scheduleReposition = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(updatePosition);
    };

    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!menuRef.current || !menuRef.current.contains(target))
      ) {
        closeMenu(false);
      }
    };

    const handleCaptureKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        closeMenu(true);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleCaptureKeyDown, { capture: true });
    window.addEventListener('resize', scheduleReposition);
    window.addEventListener('scroll', scheduleReposition, { capture: true, passive: true });

    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleCaptureKeyDown, { capture: true });
      window.removeEventListener('resize', scheduleReposition);
      window.removeEventListener('scroll', scheduleReposition, { capture: true });
    };
  }, [open, closeMenu, updatePosition]);

  const openMenu = () => {
    const currentIdx = Math.max(
      0,
      options.findIndex((o) => o.value === value)
    );
    setQuery('');
    setHighlightedIdx(currentIdx);
    setOpen(true);
    if (searchable) {
      requestAnimationFrame(() => searchRef.current?.focus());
    }
  };

  const selectValue = (nextValue: string) => {
    onChange(nextValue);
    closeMenu(true);
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!open) {
        openMenu();
      } else if (filteredOptions[highlightedIdx]) {
        selectValue(filteredOptions[highlightedIdx].value);
      }
    }
  };

  const handleMenuKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (filteredOptions.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % filteredOptions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((prev) => (prev - 1 + filteredOptions.length) % filteredOptions.length);
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHighlightedIdx(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setHighlightedIdx(filteredOptions.length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const chosen = filteredOptions[highlightedIdx];
      if (chosen) selectValue(chosen.value);
    } else if (e.key === 'Tab') {
      closeMenu(false);
    }
  };

  const triggerClasses =
    variant === 'pill'
      ? `inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold transition ${
          open
            ? 'bg-[#eef3ff] text-[#274a9e]'
            : 'text-[var(--color-text-primary)] hover:bg-[var(--color-surface-muted)]'
        }`
      : `flex h-9 w-full items-center justify-between gap-2 rounded-xl border px-3 text-left text-xs transition ${
          open
            ? 'border-[var(--color-accent)] bg-white ring-2 ring-[#4c7bf4]/15'
            : isActive
              ? 'border-[#4c7bf4]/60 bg-[#eef3ff]/65 font-semibold text-[#274a9e]'
              : 'border-[var(--color-border)] bg-white text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)]'
        }`;

  return (
    <div ref={rootRef} className="relative min-w-0">
      {label && (
        <label
          htmlFor={buttonId}
          className="mb-1 block truncate text-[11px] font-medium text-[var(--color-text-secondary)]"
        >
          {label}
        </label>
      )}
      <button
        ref={triggerRef}
        id={buttonId}
        type="button"
        aria-label={ariaLabel ?? label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        onClick={() => (open ? closeMenu(false) : openMenu())}
        onKeyDown={handleTriggerKeyDown}
        className={triggerClasses}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {variant === 'field' && isActive && (
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--color-accent)]" />
          )}
          <span className="truncate">{selectedOption?.label ?? '—'}</span>
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-[var(--color-text-secondary)] transition-transform duration-150 ${
            open ? 'rotate-180 text-[var(--color-accent)]' : ''
          }`}
          strokeWidth={2}
        />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            onKeyDown={handleMenuKeyDown}
            className="select-portal-menu rounded-2xl border border-[var(--color-border)] bg-white p-1.5 shadow-[var(--shadow-tooltip)]"
          >
            {searchable && (
              <div className="relative mb-1.5 px-0.5 pt-0.5">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]"
                  strokeWidth={2}
                />
                <input
                  ref={searchRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIdx(0);
                  }}
                  placeholder={effectivePlaceholder}
                  aria-label={effectivePlaceholder}
                  className="h-8 w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] pr-2.5 pl-8 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-accent)] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <ul
              id={listboxId}
              role="listbox"
              aria-label={ariaLabel ?? label}
              className="select-portal-list py-0.5"
            >
              {filteredOptions.length === 0 ? (
                <li className="px-3 py-2.5 text-center text-xs text-[var(--color-text-secondary)]">
                  {lang === 'en' ? 'No matches found' : 'Uyğun seçim tapılmadı'}
                </li>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const selected = opt.value === value;
                  const highlighted = idx === highlightedIdx;
                  return (
                    <li
                      key={opt.value}
                      role="option"
                      aria-selected={selected}
                      onMouseEnter={() => setHighlightedIdx(idx)}
                      onClick={() => selectValue(opt.value)}
                      className={`flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-xs transition ${
                        selected
                          ? 'bg-[#eef3ff] font-semibold text-[#274a9e]'
                          : highlighted
                            ? 'bg-[var(--color-surface-muted)] text-[var(--color-text-primary)]'
                            : 'text-[var(--color-text-primary)] hover:bg-[var(--color-canvas-subtle)]'
                      }`}
                    >
                      <span className="truncate">{opt.label}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {opt.hint && (
                          <span className="text-[11px] font-normal text-[var(--color-text-secondary)] tabular-nums">
                            {opt.hint}
                          </span>
                        )}
                        {selected && (
                          <Check className="h-3.5 w-3.5 text-[var(--color-accent)]" strokeWidth={2.4} />
                        )}
                      </span>
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body
        )}
    </div>
  );
}
