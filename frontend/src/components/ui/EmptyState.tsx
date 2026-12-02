/**
 * EmptyState — tampilkan ketika data katalog atau daftar kosong.
 */
import type { ReactNode } from 'react';

interface EmptyStateProps {
  eyebrow?: string | null;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({
  eyebrow = 'Belum ada data',
  title,
  description,
  action,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-sm border border-dashed border-line-strong bg-parchment/70 px-6 py-12 text-center ${className}`}
    >
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <p className={`${eyebrow ? 'mt-2 ' : ''}font-display text-xl font-semibold text-ink`}>
        {title}
      </p>
      {description && (
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted">{description}</p>
      )}
      {action && <div className="mt-6 flex justify-center">{action}</div>}
    </div>
  );
}
