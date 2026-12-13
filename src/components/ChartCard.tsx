import type { ReactNode } from 'react';

interface ChartCardProps {
  title: string;
  subtitle?: string;
  rightSlot?: ReactNode;
  children: ReactNode;
  className?: string;
  variant?: 'light' | 'dark';
}

export function ChartCard({
  title,
  subtitle,
  rightSlot,
  children,
  className = '',
  variant = 'light',
}: ChartCardProps) {
  const isDark = variant === 'dark';

  return (
    <section
      className={`flex min-w-0 flex-col p-6 ${isDark ? 'obsidian-card' : 'surface-card'} ${className}`}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3
            className={`text-base font-semibold tracking-[-0.015em] ${
              isDark ? 'text-[var(--color-text-inverse)]' : 'text-[var(--color-text-primary)]'
            }`}
          >
            {title}
          </h3>
          {subtitle && (
            <p
              className={`mt-0.5 text-xs ${
                isDark
                  ? 'text-[var(--color-text-inverse-muted)]'
                  : 'text-[var(--color-text-secondary)]'
              }`}
            >
              {subtitle}
            </p>
          )}
        </div>
        {rightSlot && <div className="shrink-0">{rightSlot}</div>}
      </div>
      <div className="min-h-0 flex-1">{children}</div>
    </section>
  );
}
