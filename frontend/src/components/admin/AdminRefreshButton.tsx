import { RefreshCw } from 'lucide-react';
import { IconTooltip } from '../ui/IconTooltip';

export interface AdminRefreshButtonProps {
  label: string;
  isFetching?: boolean;
  onClick: () => void;
}

/**
 * Tombol ikon muat ulang seragam untuk header halaman admin.
 */
export function AdminRefreshButton({
  label,
  isFetching = false,
  onClick,
}: AdminRefreshButtonProps) {
  return (
    <IconTooltip
      label={label}
      onClick={onClick}
      tooltipAlign="right"
      className="h-11 w-11 rounded-[2px] border border-line bg-surface transition-all duration-[180ms] hover:border-ink hover:bg-parchment active:scale-[0.97]"
    >
      <RefreshCw
        size={17}
        strokeWidth={1.5}
        aria-hidden="true"
        className={isFetching ? 'animate-spin' : ''}
      />
    </IconTooltip>
  );
}
