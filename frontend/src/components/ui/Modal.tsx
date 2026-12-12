/**
 * Modal / Drawer — dialog dengan overlay portal (`createPortal(..., document.body)`)
 * sehingga backdrop menutup 100% viewport tanpa terjebak stacking context parent.
 */
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { PANEL_TRANSITION, STUDIO_EASE } from '../../utils/motion';
import { Button } from './Button';
import { IconTooltip } from './IconTooltip';

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'max-w-sm',
  md: 'max-w-lg',
  lg: 'max-w-2xl',
};

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
}: ModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);

  useBodyScrollLock(open);

  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [open, onClose]);

  const modalContent = (
    <AnimatePresence>
      {open ? (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-[999] flex items-end justify-center sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby={title ? 'modal-title' : undefined}
          aria-describedby={description ? 'modal-desc' : undefined}
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PANEL_TRANSITION}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={dialogRef}
            data-lenis-prevent
            initial={{ opacity: 0, y: 10, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.99 }}
            transition={{ duration: 0.24, ease: STUDIO_EASE }}
            className={`relative z-10 w-full rounded-t-[2px] border border-line bg-surface shadow-[0_24px_64px_rgba(0,0,0,0.28)] sm:rounded-[2px] ${SIZE_CLASSES[size]} max-h-[88vh] overflow-y-auto`}
          >
            {(title || description) && (
              <div className="flex items-start justify-between border-b border-line p-5">
                <div>
                  {title && (
                    <h2 id="modal-title" className="font-display text-lg font-semibold text-ink">
                      {title}
                    </h2>
                  )}
                  {description && (
                    <p id="modal-desc" className="mt-1.5 text-sm text-muted">
                      {description}
                    </p>
                  )}
                </div>
                <div className="ml-4 shrink-0">
                  <IconTooltip
                    label="Tutup dialog"
                    compact
                    tooltipAlign="right"
                    onClick={onClose}
                    className="h-9 w-9 border border-line bg-white text-muted hover:border-ink hover:bg-parchment hover:text-ink"
                  >
                    <X size={16} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                </div>
              </div>
            )}

            <div className="p-5">{children}</div>

            {footer && <div className="border-t border-line bg-parchment p-5">{footer}</div>}
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') {
    return null;
  }

  return createPortal(modalContent, document.body);
}

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  loading?: boolean;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  variant = 'primary',
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <div className="flex justify-end gap-3">
          <Button variant="secondary" size="sm" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant={variant} size="sm" onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </div>
      }
    >
      <p className="text-sm leading-relaxed text-muted">{message}</p>
    </Modal>
  );
}
