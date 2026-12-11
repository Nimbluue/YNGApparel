import { useMutation } from '@tanstack/react-query';
import type { OrderDetailDto } from '@yng/shared';
import { AlertTriangle, CheckCircle2, FileUp, Upload } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { uploadDesignFile } from '../../services/cartService';
import { resubmitOrderItemDesign } from '../../services/orderService';
import { extractApiError } from '../../utils/apiError';
import { getLocalizedPrintPositionLabel } from '../../utils/localizedLabels';
import { useToast } from '../ui/toastContext';

interface OrderDesignRevisionSectionProps {
  order: OrderDetailDto;
  onOrderUpdated: () => Promise<void> | void;
}

interface PrintRevisionTarget {
  key: string;
  itemIndex: number;
  printIndex: number;
  modelName: string;
  colorName: string;
  printLabel: string;
  printSizeCode: string;
  currentFileName: string | null;
}

export function OrderDesignRevisionSection({
  order,
  onOrderUpdated,
}: OrderDesignRevisionSectionProps) {
  const { locale, pick } = useLanguage();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const printTargets = useMemo<PrintRevisionTarget[]>(() => {
    const targets: PrintRevisionTarget[] = [];
    order.items.forEach((item, itemIndex) => {
      item.prints.forEach((print, printIndex) => {
        targets.push({
          key: `${itemIndex}:${printIndex}`,
          itemIndex,
          printIndex,
          modelName: item.modelName,
          colorName: item.colorName,
          printLabel: getLocalizedPrintPositionLabel(print.printPosition, locale),
          printSizeCode: print.printSizeCode,
          currentFileName: print.designFileName,
        });
      });
    });
    return targets;
  }, [locale, order.items]);

  const [selectedTargetKey, setSelectedTargetKey] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customerNote, setCustomerNote] = useState('');
  const [justResubmitted, setJustResubmitted] = useState(false);

  useEffect(() => {
    if (printTargets.length === 0) {
      setSelectedTargetKey('');
      return;
    }
    if (!printTargets.some((target) => target.key === selectedTargetKey)) {
      setSelectedTargetKey(printTargets[0]!.key);
    }
  }, [printTargets, selectedTargetKey]);

  const activeTarget =
    printTargets.find((target) => target.key === selectedTargetKey) ?? printTargets[0] ?? null;

  const resubmitMutation = useMutation({
    mutationFn: async () => {
      if (!activeTarget) {
        throw new Error(
          pick('Tidak ada titik sablon pada pesanan ini.', 'No print spots found on this order.')
        );
      }
      if (!selectedFile) {
        throw new Error(
          pick('Pilih file desain revisi terlebih dahulu.', 'Please select a revised design file.')
        );
      }

      const uploaded = await uploadDesignFile(selectedFile);
      return resubmitOrderItemDesign(order.transactionUuid, {
        itemIndex: activeTarget.itemIndex,
        printIndex: activeTarget.printIndex,
        filePath: uploaded.fileRef,
        fileName: uploaded.fileName,
        customerNote: customerNote.trim() ? customerNote.trim() : null,
      });
    },
    onSuccess: async () => {
      setSelectedFile(null);
      setCustomerNote('');
      setJustResubmitted(true);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      toast(
        pick(
          'Desain Revisi Terkirim â€” Menunggu Review Ulang Admin.',
          'Revised design submitted â€” awaiting Admin re-review.'
        ),
        'ok'
      );
      await onOrderUpdated();
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        pick('Gagal mengirim file desain revisi.', 'Failed to submit revised design file.')
      );
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  if (justResubmitted && !order.canResubmitDesign) {
    return (
      <section
        role="status"
        className="flex items-start gap-3 rounded-sm border border-emerald-200 bg-emerald-50 p-5 text-xs text-status-ok sm:text-sm"
      >
        <CheckCircle2 size={18} strokeWidth={1.75} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div className="space-y-1">
          <p className="font-display text-sm font-semibold text-ink">
            {pick(
              'Desain Revisi Terkirim â€” Menunggu Review Ulang Admin',
              'Revised Design Submitted â€” Awaiting Admin Re-Review'
            )}
          </p>
          <p className="text-xs leading-relaxed text-ink-muted">
            {pick(
              'File desain baru Anda sudah diterima. Tim desain YNG Apparel akan meninjau kembali sebelum produksi dimulai.',
              'Your updated design file has been received. Our design team will review it again before production starts.'
            )}
          </p>
        </div>
      </section>
    );
  }

  if (!order.canResubmitDesign) {
    return null;
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    setSelectedFile(file);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resubmitMutation.mutate();
  }

  return (
    <section className="space-y-4 rounded-sm border border-crimson/40 bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
        <div>
          <p className="eyebrow text-crimson">{pick('Tindakan Diperlukan', 'Action Required')}</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-ink">
            {pick('Revisi Desain Diperlukan', 'Design Revision Requested')}
          </h2>
        </div>
        <AlertTriangle
          size={20}
          strokeWidth={1.75}
          className="shrink-0 text-crimson"
          aria-hidden="true"
        />
      </div>

      {/* Kotak Peringatan Catatan Admin */}
      <div
        role="alert"
        className="rounded-sm border border-amber-300/80 bg-amber-50 px-4 py-3 text-xs leading-relaxed"
      >
        <p className="font-semibold text-ink">
          {pick(
            'Catatan Revisi dari Tim Desain / Admin:',
            'Revision Note from Design Team / Admin:'
          )}
        </p>
        <p className="mt-1 text-ink-muted">
          {order.designReviewNotes?.trim() ||
            pick(
              'Mohon unggah ulang file desain dengan resolusi atau tata letak yang sesuai.',
              'Please re-upload a design file with proper resolution or layout.'
            )}
        </p>
      </div>

      {printTargets.length === 0 ? (
        <p className="rounded-sm border border-line bg-parchment p-3.5 text-xs text-ink-muted">
          {pick(
            'Pesanan ini tidak memiliki titik sablon terpasang. Hubungi admin bila memerlukan bantuan perubahan.',
            'This order has no print spots attached. Please contact admin for adjustment assistance.'
          )}
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink">
              {pick(
                'Pilih Item & Titik Sablon yang Direvisi',
                'Select Item & Print Spot to Revise'
              )}
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {printTargets.map((target) => {
                const active = activeTarget?.key === target.key;
                return (
                  <button
                    key={target.key}
                    type="button"
                    onClick={() => setSelectedTargetKey(target.key)}
                    aria-pressed={active}
                    className={`rounded-sm border p-3 text-left text-xs transition ${
                      active
                        ? 'border-ink bg-ink text-white'
                        : 'border-line bg-parchment text-ink hover:border-ink'
                    }`}
                  >
                    <p className="font-display font-semibold">
                      {target.modelName} Â· {target.colorName}
                    </p>
                    <p className={`mt-0.5 ${active ? 'text-neutral-300' : 'text-ink-muted'}`}>
                      {target.printLabel} ({target.printSizeCode})
                    </p>
                    {target.currentFileName ? (
                      <p
                        className={`mt-1 truncate font-sans text-[11px] ${
                          active ? 'text-neutral-400' : 'text-ink-muted'
                        }`}
                      >
                        {pick('File saat ini:', 'Current file:')} {target.currentFileName}
                      </p>
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label htmlFor="design-revision-file" className="block text-xs font-semibold text-ink">
              {pick(
                'Unggah File Desain Baru (PNG, JPG, WebP, SVG, atau PDF)',
                'Upload Updated Design File (PNG, JPG, WebP, SVG, or PDF)'
              )}
            </label>
            <input
              ref={fileInputRef}
              id="design-revision-file"
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.svg,.pdf,image/png,image/jpeg,image/webp,image/svg+xml,application/pdf"
              onChange={handleFileChange}
              disabled={resubmitMutation.isPending}
              className="sr-only"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={resubmitMutation.isPending}
              className="btn-secondary inline-flex w-full items-center justify-center gap-2 text-xs"
            >
              <FileUp size={15} strokeWidth={1.6} aria-hidden="true" />
              <span>
                {selectedFile
                  ? `${selectedFile.name} (${Math.max(1, Math.round(selectedFile.size / 1024))} KB)`
                  : pick('Pilih File Desain Revisi', 'Choose Revised Design File')}
              </span>
            </button>
          </div>

          <div>
            <label
              htmlFor="design-revision-note"
              className="mb-1.5 block text-xs font-semibold text-ink"
            >
              {pick(
                'Catatan Tambahan untuk Tim Desain (Opsional)',
                'Note for Design Team (Optional)'
              )}
            </label>
            <textarea
              id="design-revision-note"
              rows={2}
              maxLength={500}
              value={customerNote}
              onChange={(event) => setCustomerNote(event.target.value)}
              disabled={resubmitMutation.isPending}
              placeholder={pick(
                'Mis. Resolusi sudah ditingkatkan ke 300 DPI tanpa background.',
                'E.g., Increased resolution to 300 DPI with transparent background.'
              )}
              className="input-sharp min-h-[68px] resize-y py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            disabled={!selectedFile || !activeTarget || resubmitMutation.isPending}
            className="btn-crimson w-full gap-2 text-xs"
          >
            <Upload size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>
              {resubmitMutation.isPending
                ? pick('Mengirim Desain Revisi...', 'Submitting Revised Design...')
                : pick('Kirim Desain Revisi', 'Submit Revised Design')}
            </span>
          </button>
        </form>
      )}
    </section>
  );
}
