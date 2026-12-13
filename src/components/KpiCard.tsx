import type { LucideIcon } from 'lucide-react';

interface KpiCardProps {
  title: string;
  value: string;
  unit?: string;
  pillBadge?: string;
  pillTone?: 'dark' | 'blue' | 'positive';
  subtitle?: string;
  icon: LucideIcon;
}

const PILL_STYLES: Record<NonNullable<KpiCardProps['pillTone']>, string> = {
  dark: 'bg-[#13151a] text-white',
  blue: 'bg-[#eef3ff] text-[#274a9e]',
  positive: 'bg-[#eefaf3] text-[#15803d]',
};

export function KpiCard({
  title,
  value,
  unit,
  pillBadge,
  pillTone = 'dark',
  subtitle,
  icon: Icon,
}: KpiCardProps) {
  return (
    <article className="surface-card surface-card--interactive flex flex-col justify-between p-5">
      <div className="flex items-center gap-2.5">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border)] bg-[var(--color-canvas-subtle)] text-[var(--color-text-primary)]">
          <Icon className="h-4 w-4" strokeWidth={1.9} />
        </span>
        <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">{title}</h2>
      </div>

      <div className="mt-4 flex flex-wrap items-baseline gap-2">
        <span className="text-[28px] leading-none font-bold tracking-[-0.03em] text-[var(--color-text-primary)] tabular-nums">
          {value}
        </span>

        {unit && (
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">{unit}</span>
        )}

        {pillBadge && (
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-tight tabular-nums ${PILL_STYLES[pillTone]}`}
          >
            {pillBadge}
          </span>
        )}
      </div>

      {subtitle && (
        <p className="mt-2.5 text-xs leading-snug text-[var(--color-text-secondary)]">{subtitle}</p>
      )}
    </article>
  );
}
