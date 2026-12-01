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
      className="h-11 w-11 border border-line bg-white hover:border-ink"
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
