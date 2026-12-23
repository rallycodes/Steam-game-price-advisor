import { useEffect, useRef } from 'react';
import { Calendar, Clock, Monitor, Sparkles, Tag, Users, X } from 'lucide-react';
import type { HistoryByAppMap, SteamGameRecord } from '../types/steam';
import {
  formatCompactNum,
  formatPlaytimeHours,
  formatPriceUsd,
  formatYearMonth,
  tGenre,
  tTag,
  tTier,
  type Lang,
} from '../utils/steamLocale';

interface GameDetailModalProps {
  game: SteamGameRecord | null;
  historyByApp: HistoryByAppMap;
  lang: Lang;
  onClose: () => void;
}

export function GameDetailModal({ game, historyByApp, lang, onClose }: GameDetailModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!game) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [game, onClose]);

  if (!game) return null;

  const gameHistory = [...(historyByApp[game.app_id] ?? [])].reverse().slice(0, 8);
  const platforms = [
    game.windows ? 'Windows' : null,
    game.mac ? 'macOS' : null,
    game.linux ? 'Linux' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="game-modal-title"
        className="surface-card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--color-border)] pb-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-[var(--color-surface-muted)] px-2.5 py-0.5 font-mono text-xs font-medium text-[var(--color-text-primary)]">
                AppID: {game.app_id}
              </span>
              <span className="rounded-full bg-[#eef3ff] px-2.5 py-0.5 text-xs font-semibold text-[#274a9e]">
                {tTier(game.price_tier, lang)}
              </span>
              {game.uses_ai && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#13151a] px-2.5 py-0.5 text-xs font-semibold text-white">
                  <Sparkles className="h-3 w-3 text-[#8eb2fb]" />{' '}
                  {lang === 'en' ? 'AI Disclosed' : 'Sİ Bəyanlı'}
                </span>
              )}
            </div>
            <h2
              id="game-modal-title"
              className="mt-2.5 text-xl font-bold tracking-tight text-[var(--color-text-primary)]"
            >
              {game.name}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-[var(--color-text-secondary)]">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5" />
                {game.release_date || game.release_year}
              </span>
              <span className="inline-flex items-center gap-1">
                <Monitor className="h-3.5 w-3.5" />
                {platforms || 'Windows'}
              </span>
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5" />
                {game.developers || game.publishers || (lang === 'en' ? 'Indie Studio' : 'Müstəqil Studiya')}
              </span>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={lang === 'en' ? 'Close game details' : 'Oyun məlumatlarını bağla'}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] text-[var(--color-text-secondary)] transition hover:text-[var(--color-text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              {game.discount_pct > 0 && game.initial_price > game.price
                ? lang === 'en'
                  ? 'Retail MSRP'
                  : 'Orijinal Qiymət'
                : lang === 'en'
                  ? 'Store Price'
                  : 'Baza Qiyməti'}
            </p>
            <p className="mt-1 text-lg font-bold text-[var(--color-text-primary)] tabular-nums">
              {formatPriceUsd(
                game.initial_price > 0 && game.initial_price >= game.price
                  ? game.initial_price
                  : game.price,
                lang
              )}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
              {game.discount_pct > 0 && game.initial_price > game.price
                ? `${lang === 'en' ? 'On sale:' : 'Cari endirim:'} $${game.price.toFixed(2)} (-${game.discount_pct}%)`
                : game.discount_pct > 0
                  ? `${lang === 'en' ? 'Current sale:' : 'Cari endirim:'} -${game.discount_pct}%`
                  : lang === 'en'
                    ? 'Standard price'
                    : 'Standart qiymət'}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              {lang === 'en' ? 'Positive Ratio' : 'Müsbət Rəy Faizi'}
            </p>
            <p className="mt-1 text-lg font-bold text-[var(--color-positive)] tabular-nums">
              {game.positive_rate_pct}%
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
              {game.total_reviews.toLocaleString()} {lang === 'en' ? 'total reviews' : 'ümumi rəy'}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              {lang === 'en' ? 'Estimated Owners' : 'Təxmini Sahiblər'}
            </p>
            <p className="mt-1 text-base font-bold text-[var(--color-accent)] tabular-nums">
              {game.estimated_owners_label || formatCompactNum(game.estimated_owners_mid)}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
              {lang === 'en' ? 'Peak CCU:' : 'Pik CCU:'} {game.peak_ccu.toLocaleString()}
            </p>
          </div>

          <div className="rounded-2xl border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--color-text-secondary)]">
              {lang === 'en' ? 'Avg. Playtime' : 'Orta Oyun Müddəti'}
            </p>
            <p className="mt-1 text-lg font-bold text-[var(--color-text-primary)] tabular-nums">
              {formatPlaytimeHours(game.avg_playtime_min, lang)}
            </p>
            <p className="mt-0.5 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
              Metacritic: {game.metacritic_score > 0 ? `${game.metacritic_score}/100` : '—'}
            </p>
          </div>
        </div>

        <div className="mt-5">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
            <Tag className="h-3.5 w-3.5 text-[var(--color-accent)]" />
            {lang === 'en' ? 'Genres & Core Tags' : 'Janrlar və Əsas Teqlər'}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {game.genres.map((g) => (
              <span
                key={g}
                className="rounded-full bg-[#13151a] px-3 py-1 text-xs font-semibold text-white"
              >
                {tGenre(g, lang)}
              </span>
            ))}
            {game.tags.map((t) => (
              <span
                key={t}
                className="rounded-full border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] px-3 py-1 text-xs font-medium text-[var(--color-text-primary)]"
              >
                {tTag(t, lang)}
              </span>
            ))}
          </div>
        </div>

        {gameHistory.length > 0 && (
          <div className="mt-5">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
              <Clock className="h-3.5 w-3.5 text-[var(--color-accent)]" />
              {lang === 'en'
                ? `Monthly Price & Discount History (Last ${gameHistory.length} months)`
                : `Aylıq Qiymət və Endirim Tarixçəsi (Son ${gameHistory.length} ay)`}
            </p>
            <div className="mt-2.5 overflow-x-auto rounded-2xl border border-[var(--color-border)]">
              <table className="w-full text-left text-xs">
                <thead className="bg-[var(--color-canvas-subtle)] text-[11px] font-semibold text-[var(--color-text-secondary)]">
                  <tr>
                    <th className="px-3 py-2">{lang === 'en' ? 'Month' : 'Ay'}</th>
                    <th className="px-3 py-2 text-right">{lang === 'en' ? 'Base Price' : 'Baza Qiymət'}</th>
                    <th className="px-3 py-2 text-right">{lang === 'en' ? 'Lowest Price' : 'Ən Aşağı'}</th>
                    <th className="px-3 py-2 text-right">{lang === 'en' ? 'Discount' : 'Endirim'}</th>
                    <th className="px-3 py-2 text-right">{lang === 'en' ? 'Sale Days' : 'Endirim Günü'}</th>
                    <th className="px-3 py-2 text-right">{lang === 'en' ? 'Review Growth' : 'Rəy Artımı'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border)]">
                  {gameHistory.map((h) => (
                    <tr key={h.ym}>
                      <td className="px-3 py-2 font-medium text-[var(--color-text-primary)]">
                        {formatYearMonth(h.ym, lang)}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">${h.b.toFixed(2)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-[var(--color-accent)] tabular-nums">
                        ${h.l.toFixed(2)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-[var(--color-positive)] tabular-nums">
                        {h.d > 0 ? `-${h.d.toFixed(0)}%` : '—'}
                      </td>
                      <td className="px-3 py-2 text-right text-[var(--color-text-secondary)] tabular-nums">
                        {h.ds} {lang === 'en' ? 'days' : 'gün'}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        {h.rc !== 0 ? `${h.rc > 0 ? '+' : ''}${h.rc.toFixed(2)}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
