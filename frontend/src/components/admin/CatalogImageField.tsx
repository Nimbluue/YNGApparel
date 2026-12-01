import { CheckCircle2, ImagePlus, Loader2, Trash2, UploadCloud } from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import { uploadCatalogImage } from '../../services/adminMasterService';
import { extractApiError } from '../../utils/apiError';
import { IconTooltip } from '../ui/IconTooltip';
import { useToast } from '../ui/toastContext';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

interface CatalogImageFieldProps {
  id: string;
  label: string;
  folder: 'models' | 'model-variants' | 'fabrics' | 'qris' | 'size-charts';
  pathValue: string | null;
  existingUrl: string | null;
  onChange: (nextPath: string | null, nextPreviewUrl: string | null) => void;
  disabled?: boolean;
  helperText?: string;
}

interface LocalPreviewState {
  path: string;
  url: string;
}

function isSupportedImageFile(file: File): boolean {
  if (file.type && ALLOWED_MIME_TYPES.has(file.type.toLowerCase())) {
    return true;
  }
  if (!file.type && file.name && ALLOWED_EXTENSIONS.test(file.name)) {
    return true;
  }
  return false;
}

export default function CatalogImageField({
  id,
  label,
  folder,
  pathValue,
  existingUrl,
  onChange,
  disabled = false,
  helperText,
}: CatalogImageFieldProps) {
  const { toast } = useToast();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);

  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<LocalPreviewState | null>(null);

  useEffect(() => {
    return () => {
      if (localPreview?.url) {
        URL.revokeObjectURL(localPreview.url);
      }
    };
  }, [localPreview]);

  const effectivePreviewUrl =
    localPreview && pathValue && localPreview.path === pathValue ? localPreview.url : existingUrl;

  const isInteractiveDisabled = disabled || uploading;

  async function processFile(file: File | null | undefined) {
    if (!file || isInteractiveDisabled) {
      return;
    }

    setUploadError(null);

    if (!isSupportedImageFile(file)) {
      const msg = 'Format gambar harus JPG, PNG, atau WebP.';
      setUploadError(msg);
      toast(msg, 'warn');
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      const msg = 'Ukuran gambar maksimal 5 MB.';
      setUploadError(msg);
      toast(msg, 'warn');
      return;
    }

    setUploading(true);
    try {
      const uploaded = await uploadCatalogImage(file, folder);
      const previewUrl = URL.createObjectURL(file);
      setLocalPreview({ path: uploaded.path, url: previewUrl });
      onChange(uploaded.path, previewUrl);
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal mengunggah gambar.');
      setUploadError(parsed.message);
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setUploading(false);
    }
  }

  async function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    await processFile(file);
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (isInteractiveDisabled) return;
    dragDepthRef.current += 1;
    if (!isDragging) {
      setIsDragging(true);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (isInteractiveDisabled) return;
    event.dataTransfer.dropEffect = 'copy';
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setIsDragging(false);
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (isInteractiveDisabled) return;
    const file = event.dataTransfer.files?.[0];
    await processFile(file);
  }

  async function handlePaste(event: ClipboardEvent<HTMLDivElement>) {
    if (isInteractiveDisabled) return;
    const clipboardFiles = event.clipboardData?.files;
    if (clipboardFiles && clipboardFiles.length > 0) {
      event.preventDefault();
      await processFile(clipboardFiles[0]);
      return;
    }

    const items = event.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === 'file') {
        const file = item.getAsFile();
        if (file) {
          event.preventDefault();
          await processFile(file);
          break;
        }
      }
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (isInteractiveDisabled) return;
    if (event.key === 'Enter' || event.key === ' ') {
      if (event.target === event.currentTarget) {
        event.preventDefault();
        inputRef.current?.click();
      }
    }
  }

  function handleClear() {
    setUploadError(null);
    setLocalPreview(null);
    onChange(null, null);
  }

  const uploadTooltipLabel = uploading
    ? 'Mengunggah gambar...'
    : pathValue
      ? 'Ganti gambar'
      : 'Unggah gambar';

  return (
    <div className="space-y-2 rounded-sm border border-line bg-[#FAFAFA] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-ink">
          {label}
        </label>
        <span className="text-xs text-muted">JPG / PNG / WebP · Maks 5 MB</span>
      </div>

      {helperText ? <p className="text-xs text-neutral-600">{helperText}</p> : null}

      <div
        role="button"
        tabIndex={isInteractiveDisabled ? -1 : 0}
        aria-label={`${label}: Seret dan lepas gambar atau klik untuk memilih`}
        aria-disabled={isInteractiveDisabled || undefined}
        onClick={() => {
          if (!isInteractiveDisabled) {
            inputRef.current?.click();
          }
        }}
        onKeyDown={handleKeyDown}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={(event) => void handleDrop(event)}
        onPaste={(event) => void handlePaste(event)}
        className={`relative flex flex-col gap-3 rounded-sm border p-3 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ink sm:flex-row sm:items-center ${
          isInteractiveDisabled ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
        } ${
          isDragging
            ? 'border-dashed border-neutral-900 bg-neutral-100/80'
            : 'border-dashed border-line-strong bg-white hover:border-ink'
        }`}
      >
        <input
          ref={inputRef}
          id={id}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => void handleFileSelect(event)}
          className="sr-only"
          disabled={isInteractiveDisabled}
        />

        {isDragging ? (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-sm bg-neutral-100/90">
            <div className="flex items-center gap-2 rounded-sm border border-neutral-900 bg-white px-3.5 py-2 text-xs font-semibold text-neutral-900 shadow-sm">
              <UploadCloud size={16} strokeWidth={1.75} aria-hidden="true" />
              <span>Lepas gambar di sini</span>
            </div>
          </div>
        ) : null}

        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-line bg-[#FAFAFA]">
          {effectivePreviewUrl ? (
            <img src={effectivePreviewUrl} alt={label} className="h-full w-full object-contain" />
          ) : (
            <div className="flex flex-col items-center gap-1 px-2 text-center text-muted">
              <UploadCloud size={20} strokeWidth={1.5} aria-hidden="true" />
              <span className="text-[11px] leading-tight">Belum ada gambar</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div
            className="flex flex-wrap items-center gap-2"
            onClick={(event) => event.stopPropagation()}
          >
            <IconTooltip
              label={uploadTooltipLabel}
              disabled={isInteractiveDisabled}
              onClick={(event) => {
                event.stopPropagation();
                inputRef.current?.click();
              }}
              className="h-9 w-9 border border-neutral-300 bg-white hover:border-ink"
              compact
            >
              {uploading ? (
                <Loader2 size={16} strokeWidth={1.5} aria-hidden="true" className="animate-spin" />
              ) : (
                <ImagePlus size={16} strokeWidth={1.5} aria-hidden="true" />
              )}
            </IconTooltip>

            {pathValue ? (
              <IconTooltip
                label="Hapus gambar"
                disabled={isInteractiveDisabled}
                onClick={(event) => {
                  event.stopPropagation();
                  handleClear();
                }}
                className="h-9 w-9 border border-line bg-white text-muted hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                compact
              >
                <Trash2 size={16} strokeWidth={1.5} aria-hidden="true" />
              </IconTooltip>
            ) : null}
          </div>

          {pathValue ? (
            <div className="flex items-center gap-1.5 text-xs text-emerald-700">
              <CheckCircle2 size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>Gambar siap digunakan. Seret file baru atau klik untuk mengganti.</span>
            </div>
          ) : (
            <p className="text-xs leading-relaxed text-muted">
              Seret &amp; lepas gambar, klik area ini untuk memilih file, atau tempel (
              <kbd className="rounded-sm border border-line bg-[#FAFAFA] px-1 py-0.5 font-mono text-[10px] text-ink">
                Ctrl+V
              </kbd>
              ).
            </p>
          )}
        </div>
      </div>

      {uploadError ? (
        <p role="alert" className="text-xs font-medium text-red-600">
          {uploadError}
        </p>
      ) : null}
    </div>
  );
}
