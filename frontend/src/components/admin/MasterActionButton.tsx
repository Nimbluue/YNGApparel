import { Layers, Loader2, Palette, Pencil, Power, Tags, Trash2 } from 'lucide-react';
import { IconTooltip } from '../ui/IconTooltip';

export type MasterActionVariant =
  'edit' | 'fabrics' | 'collections' | 'colors' | 'deactivate' | 'activate' | 'hardDelete';

export interface MasterActionButtonProps {
  variant: MasterActionVariant;
  onClick: () => void;
  label?: string;
  disabled?: boolean;
  loading?: boolean;
  blockedReason?: string | null;
  badge?: number;
}

const DEFAULT_LABELS: Readonly<Record<MasterActionVariant, string>> = {
  edit: 'Edit',
  fabrics: 'Atur bahan kompatibel',
  collections: 'Atur koleksi kategori',
  colors: 'Kelola preset warna',
  deactivate: 'Nonaktifkan',
  activate: 'Aktifkan kembali',
  hardDelete: 'Hapus permanen',
};

/**
 * Tombol aksi ikon seragam (`h-8 w-8`) untuk seluruh tab Master Data admin.
 */
export function MasterActionButton({
  variant,
  onClick,
  label,
  disabled = false,
  loading = false,
  blockedReason,
  badge,
}: MasterActionButtonProps) {
  const isBlocked = variant === 'hardDelete' && Boolean(blockedReason);
  const isDisabled = disabled || loading || isBlocked;
  const resolvedLabel = isBlocked
    ? (blockedReason ?? 'Tidak dapat dihapus permanen')
    : (label ?? DEFAULT_LABELS[variant]);

  let styleClass =
    'h-8 w-8 rounded-sm border border-line bg-surface text-ink transition-all duration-[180ms] hover:border-ink hover:bg-parchment active:scale-[0.95]';
  if (variant === 'deactivate') {
    styleClass =
      'h-8 w-8 rounded-sm border border-line bg-surface text-[#DC2626]/85 transition-all duration-[180ms] hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#B91C1C] active:scale-[0.95]';
  } else if (variant === 'activate') {
    styleClass =
      'h-8 w-8 rounded-sm border border-line bg-surface text-[#059669] transition-all duration-[180ms] hover:border-[#059669]/40 hover:bg-[#D1FAE5] hover:text-[#047857] active:scale-[0.95]';
  } else if (variant === 'hardDelete') {
    styleClass = isBlocked
      ? 'h-8 w-8 rounded-sm border border-line bg-surface text-neutral-400 hover:bg-surface'
      : 'h-8 w-8 rounded-sm border border-line bg-surface text-[#DC2626] transition-all duration-[180ms] hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#B91C1C] active:scale-[0.95]';
  }

  function renderIcon() {
    if (loading) {
      return <Loader2 size={14} strokeWidth={1.75} className="animate-spin" aria-hidden="true" />;
    }
    switch (variant) {
      case 'edit':
        return <Pencil size={15} strokeWidth={1.5} aria-hidden="true" />;
      case 'fabrics':
        return <Layers size={15} strokeWidth={1.5} aria-hidden="true" />;
      case 'collections':
        return <Tags size={15} strokeWidth={1.5} aria-hidden="true" />;
      case 'colors':
        return <Palette size={15} strokeWidth={1.5} aria-hidden="true" />;
      case 'deactivate':
      case 'activate':
        return <Power size={15} strokeWidth={1.5} aria-hidden="true" />;
      case 'hardDelete':
        return <Trash2 size={15} strokeWidth={1.5} aria-hidden="true" />;
    }
  }

  return (
    <IconTooltip
      label={resolvedLabel}
      onClick={onClick}
      disabled={isDisabled}
      showTooltipWhenDisabled={isBlocked}
      compact
      tooltipPosition="top"
      tooltipAlign="right"
      badge={badge}
      className={styleClass}
    >
      {renderIcon()}
    </IconTooltip>
  );
}
