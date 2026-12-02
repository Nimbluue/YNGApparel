import { AlertTriangle } from 'lucide-react';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

export interface HardDeleteConfirmModalProps {
  open: boolean;
  entityLabel: string;
  itemName: string;
  hasStorageAssets?: boolean;
  loading?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

/**
 * Modal konfirmasi eksplisit untuk penghapusan permanen item Master Data yang sudah nonaktif.
 */
export function HardDeleteConfirmModal({
  open,
  entityLabel,
  itemName,
  hasStorageAssets = false,
  loading = false,
  onClose,
  onConfirm,
}: HardDeleteConfirmModalProps) {
  return (
    <Modal
      open={open}
      onClose={() => {
        if (!loading) onClose();
      }}
      title={`Hapus Permanen ${entityLabel}`}
      size="sm"
      footer={
        <div className="flex justify-end gap-2.5">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            Batal
          </Button>
          <Button variant="danger" size="sm" onClick={onConfirm} loading={loading}>
            Hapus Permanen
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm leading-relaxed text-ink">
          Anda yakin ingin menghapus permanen {entityLabel.toLowerCase()}{' '}
          <span className="font-semibold">&ldquo;{itemName}&rdquo;</span>?
        </p>

        <div className="flex items-start gap-2.5 rounded-sm border border-[#DC2626]/25 bg-[#FEE2E2]/70 p-3 text-xs leading-relaxed text-[#991B1B]">
          <AlertTriangle
            size={16}
            strokeWidth={1.75}
            className="mt-0.5 shrink-0 text-[#DC2626]"
            aria-hidden="true"
          />
          <p>
            Tindakan ini tidak dapat dibatalkan. Data{' '}
            {hasStorageAssets ? 'beserta seluruh file gambar terkait di storage ' : ''}
            akan dihapus permanen dari sistem.
          </p>
        </div>
      </div>
    </Modal>
  );
}
