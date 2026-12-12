import {
  COLLECTION_STATUS,
  MODEL_COLOR_MODE,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type FabricDto,
  type ModelColorMode,
} from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CheckCircle2,
  Images,
  Layers,
  Loader2,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import { createPortal } from 'react-dom';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  createModel,
  listModels,
  replaceModelFabrics,
  uploadCatalogImage,
} from '../../services/adminMasterService';
import { extractApiError } from '../../utils/apiError';
import {
  HEX_COLOR_REGEX,
  MAX_BATCH_FILES,
  MODEL_SLUG_REGEX,
  formatBatchValidationWarning,
  parseFilenameToModelDraft,
  runWithConcurrency,
  validateImageFilesBatch,
} from '../../utils/batchUploadHelpers';
import { Badge } from '../ui/Badge';
import { IconTooltip } from '../ui/IconTooltip';
import { useToast } from '../ui/toastContext';
import { PANEL_TRANSITION } from '../../utils/motion';

type RowStatus = 'ready' | 'uploading' | 'saved' | 'error';

interface StagingModelRow {
  rowId: string;
  file: File;
  previewUrl: string;
  uploadedImagePath: string | null;
  name: string;
  slug: string;
  basePrice: string;
  priceFromFilename: boolean;
  categoryId: string;
  collectionId: string;
  colorMode: Extract<ModelColorMode, 'FIXED' | 'FABRIC_PRESET'>;
  defaultColorName: string;
  defaultColorHex: string;
  fabricIds: number[];
  status: RowStatus;
  errorMessage: string | null;
}

interface BatchDefaultsState {
  categoryId: string;
  collectionId: string;
  basePrice: string;
  colorMode: Extract<ModelColorMode, 'FIXED' | 'FABRIC_PRESET'>;
  fabricIds: number[];
}

export interface BulkCreateModelsModalProps {
  open: boolean;
  onClose: () => void;
  categories: readonly CatalogCategoryDto[];
  collections: readonly CatalogCollectionDto[];
  fabrics: readonly FabricDto[];
  existingSlugs: readonly string[];
  defaultCategoryId?: string;
  defaultCollectionId?: string;
  nextSortOrderStart: number;
  onModelsCreated: () => Promise<void>;
}

function parseNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const num = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(num) ? num : null;
}

export default function BulkCreateModelsModal({
  open,
  onClose,
  categories,
  collections,
  fabrics,
  existingSlugs,
  defaultCategoryId = '',
  defaultCollectionId = '',
  nextSortOrderStart,
  onModelsCreated,
}: BulkCreateModelsModalProps) {
  const { toast } = useToast();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const objectUrlsRef = useRef<Set<string>>(new Set());

  const [defaults, setDefaults] = useState<BatchDefaultsState>({
    categoryId: defaultCategoryId,
    collectionId: defaultCollectionId,
    basePrice: '0',
    colorMode: MODEL_COLOR_MODE.FIXED,
    fabricIds: [],
  });
  const [rows, setRows] = useState<StagingModelRow[]>([]);
  const [expandedFabricsRowId, setExpandedFabricsRowId] = useState<string | null>(null);
  const [allKnownSlugs, setAllKnownSlugs] = useState<string[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);

  const activeFabrics = useMemo(() => fabrics.filter((f) => f.isActive), [fabrics]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, CatalogCategoryDto>();
    for (const cat of categories) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categories]);

  const getFilteredCollections = useCallback(
    (categoryId: string): readonly CatalogCollectionDto[] => {
      if (!categoryId) return collections;
      const cat = categoryMap.get(categoryId);
      if (!cat || cat.collectionIds.length === 0) {
        return collections;
      }
      const allowedSet = new Set(cat.collectionIds);
      return collections.filter((col) => allowedSet.has(col.id));
    },
    [categoryMap, collections]
  );

  const defaultCollectionOptions = useMemo(
    () => getFilteredCollections(defaults.categoryId),
    [defaults.categoryId, getFilteredCollections]
  );

  const revokeAllObjectUrls = useCallback(() => {
    const urls = objectUrlsRef.current;
    for (const url of urls) {
      URL.revokeObjectURL(url);
    }
    urls.clear();
  }, []);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      for (const url of urls) {
        URL.revokeObjectURL(url);
      }
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    setDefaults({
      categoryId: defaultCategoryId,
      collectionId: defaultCollectionId,
      basePrice: '0',
      colorMode: MODEL_COLOR_MODE.FIXED,
      fabricIds: [],
    });
    setExpandedFabricsRowId(null);

    let cancelled = false;
    void listModels(true)
      .then((allModels) => {
        if (!cancelled) {
          setAllKnownSlugs(allModels.map((m) => m.slug.toLowerCase()));
        }
      })
      .catch(() => {
        // Fallback ke existingSlugs dari parent bila gagal memuat daftar lengkap.
      });

    return () => {
      cancelled = true;
    };
  }, [open, defaultCategoryId, defaultCollectionId]);

  const handleRequestClose = useCallback(() => {
    if (saving) return;
    revokeAllObjectUrls();
    setRows([]);
    setExpandedFabricsRowId(null);
    setSaveProgress(null);
    onClose();
  }, [saving, revokeAllObjectUrls, onClose]);

  useBodyScrollLock(open);
  useEscapeKey(open, handleRequestClose);

  const existingSlugSet = useMemo(() => {
    const set = new Set<string>();
    for (const slug of existingSlugs) {
      set.add(slug.trim().toLowerCase());
    }
    for (const slug of allKnownSlugs) {
      set.add(slug.trim().toLowerCase());
    }
    return set;
  }, [existingSlugs, allKnownSlugs]);

  const batchSlugCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const s = row.slug.trim().toLowerCase();
      if (s) {
        counts.set(s, (counts.get(s) ?? 0) + 1);
      }
    }
    return counts;
  }, [rows]);

  function getRowValidationIssues(row: StagingModelRow): {
    nameError: string | null;
    slugError: string | null;
    priceError: string | null;
    hexError: string | null;
  } {
    const trimmedName = row.name.trim();
    const trimmedSlug = row.slug.trim().toLowerCase();

    const nameError = trimmedName.length < 2 ? 'Nama minimal 2 karakter.' : null;

    let slugError: string | null = null;
    if (trimmedSlug.length < 2 || trimmedSlug.length > 120 || !MODEL_SLUG_REGEX.test(trimmedSlug)) {
      slugError = 'Slug hanya boleh huruf kecil, angka, dan tanda hubung (-).';
    } else if (existingSlugSet.has(trimmedSlug)) {
      slugError = 'Slug sudah terdaftar di Bank Model.';
    } else if ((batchSlugCounts.get(trimmedSlug) ?? 0) > 1) {
      slugError = 'Slug duplikat pada batch ini.';
    }

    const parsedPrice = parseNonNegativeInt(row.basePrice);
    const priceError = parsedPrice === null ? 'Harga harus bilangan bulat >= 0.' : null;

    const trimmedHex = row.defaultColorHex.trim();
    const hexError =
      row.colorMode === MODEL_COLOR_MODE.FIXED &&
      trimmedHex.length > 0 &&
      !HEX_COLOR_REGEX.test(trimmedHex)
        ? 'Format hex harus #RRGGBB.'
        : null;

    return { nameError, slugError, priceError, hexError };
  }

  function addFilesToStaging(rawFiles: FileList | readonly File[] | null) {
    if (saving || !rawFiles || rawFiles.length === 0) return;

    const remainingSlots = MAX_BATCH_FILES - rows.length;
    if (remainingSlots <= 0) {
      toast(`Maksimal ${MAX_BATCH_FILES} model per batch staging.`, 'warn');
      return;
    }

    const validation = validateImageFilesBatch(Array.from(rawFiles), remainingSlots);
    const warningMsg = formatBatchValidationWarning(validation);
    if (warningMsg) {
      toast(warningMsg, 'warn');
    }

    if (validation.validFiles.length === 0) {
      return;
    }

    const usedSlugs = new Set<string>(existingSlugSet);
    for (const existingRow of rows) {
      if (existingRow.slug.trim()) {
        usedSlugs.add(existingRow.slug.trim().toLowerCase());
      }
    }

    const fallbackPrice = parseNonNegativeInt(defaults.basePrice) ?? 0;

    const newRows: StagingModelRow[] = validation.validFiles.map((file) => {
      const parsed = parseFilenameToModelDraft(file.name, usedSlugs);
      const previewUrl = URL.createObjectURL(file);
      objectUrlsRef.current.add(previewUrl);

      const hasExtractedPrice = parsed.extractedPrice !== null;

      return {
        rowId: crypto.randomUUID(),
        file,
        previewUrl,
        uploadedImagePath: null,
        name: parsed.name,
        slug: parsed.slug,
        basePrice: String(hasExtractedPrice ? parsed.extractedPrice : fallbackPrice),
        priceFromFilename: hasExtractedPrice,
        categoryId: defaults.categoryId,
        collectionId: defaults.collectionId,
        colorMode: defaults.colorMode,
        defaultColorName: parsed.detectedColor?.colorName ?? '',
        defaultColorHex: parsed.detectedColor?.colorHex ?? '',
        fabricIds: [...defaults.fabricIds],
        status: 'ready',
        errorMessage: null,
      };
    });

    setRows((prev) => [...prev, ...newRows]);
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : [];
    event.target.value = '';
    addFilesToStaging(files);
  }

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving || rows.length >= MAX_BATCH_FILES) return;
    dragDepthRef.current += 1;
    if (!isDragging) {
      setIsDragging(true);
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    if (saving || rows.length >= MAX_BATCH_FILES) return;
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

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    dragDepthRef.current = 0;
    setIsDragging(false);
    if (saving) return;
    addFilesToStaging(event.dataTransfer.files);
  }

  function handleDropzoneKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (saving || rows.length >= MAX_BATCH_FILES) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInputRef.current?.click();
    }
  }

  function toggleDefaultFabric(fabricId: number) {
    setDefaults((prev) => ({
      ...prev,
      fabricIds: prev.fabricIds.includes(fabricId)
        ? prev.fabricIds.filter((id) => id !== fabricId)
        : [...prev.fabricIds, fabricId],
    }));
  }

  function handleApplyDefaultsToAllRows() {
    if (saving || rows.length === 0) return;

    const defaultPrice = defaults.basePrice.trim() === '' ? '0' : defaults.basePrice.trim();
    setRows((prev) =>
      prev.map((row) => {
        if (row.status === 'saved') return row;
        const shouldReplacePrice =
          !row.priceFromFilename || row.basePrice.trim() === '' || row.basePrice.trim() === '0';
        return {
          ...row,
          categoryId: defaults.categoryId,
          collectionId: defaults.collectionId,
          colorMode: defaults.colorMode,
          fabricIds: [...defaults.fabricIds],
          basePrice: shouldReplacePrice ? defaultPrice : row.basePrice,
          status: row.status === 'error' ? 'ready' : row.status,
          errorMessage: null,
        };
      })
    );
    toast('Pengaturan default diterapkan ke semua baris.', 'info');
  }

  function updateRow(rowId: string, patch: Partial<StagingModelRow>) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const nextStatus: RowStatus = row.status === 'error' ? 'ready' : row.status;
        return {
          ...row,
          ...patch,
          status: patch.status ?? nextStatus,
          errorMessage: patch.errorMessage !== undefined ? patch.errorMessage : null,
        };
      })
    );
  }

  function toggleRowFabric(rowId: string, fabricId: number) {
    setRows((prev) =>
      prev.map((row) => {
        if (row.rowId !== rowId) return row;
        const exists = row.fabricIds.includes(fabricId);
        return {
          ...row,
          fabricIds: exists
            ? row.fabricIds.filter((id) => id !== fabricId)
            : [...row.fabricIds, fabricId],
        };
      })
    );
  }

  function handleRemoveRow(rowId: string) {
    if (saving) return;
    setRows((prev) => {
      const target = prev.find((r) => r.rowId === rowId);
      if (target && objectUrlsRef.current.has(target.previewUrl)) {
        URL.revokeObjectURL(target.previewUrl);
        objectUrlsRef.current.delete(target.previewUrl);
      }
      return prev.filter((r) => r.rowId !== rowId);
    });
    if (expandedFabricsRowId === rowId) {
      setExpandedFabricsRowId(null);
    }
  }

  function handleClearAll() {
    if (saving) return;
    revokeAllObjectUrls();
    setRows([]);
    setExpandedFabricsRowId(null);
  }

  const pendingRows = useMemo(() => rows.filter((row) => row.status !== 'saved'), [rows]);
  const failedCount = useMemo(() => rows.filter((row) => row.status === 'error').length, [rows]);

  async function handleSaveBatch() {
    if (saving || pendingRows.length === 0) return;

    let firstInvalidRowName: string | null = null;
    for (const row of pendingRows) {
      const issues = getRowValidationIssues(row);
      const firstErr = issues.nameError ?? issues.slugError ?? issues.priceError ?? issues.hexError;
      if (firstErr) {
        if (!firstInvalidRowName) {
          firstInvalidRowName = row.name.trim() || row.file.name;
        }
        updateRow(row.rowId, { status: 'error', errorMessage: firstErr });
      }
    }

    if (firstInvalidRowName) {
      toast(`Periksa kembali data pada baris "${firstInvalidRowName}" sebelum menyimpan.`, 'warn');
      return;
    }

    const targets = pendingRows.map((row, idx) => ({
      row,
      sortOrder: nextSortOrderStart + idx,
    }));

    setSaving(true);
    setSaveProgress({ done: 0, total: targets.length });

    const succeededIds = new Set<string>();
    const failedResults: Array<{ rowId: string; name: string; errorMessage: string }> = [];

    try {
      await runWithConcurrency(targets, 3, async ({ row, sortOrder }) => {
        setRows((prev) =>
          prev.map((item) =>
            item.rowId === row.rowId ? { ...item, status: 'uploading', errorMessage: null } : item
          )
        );

        try {
          let imagePath = row.uploadedImagePath;
          if (!imagePath) {
            const uploaded = await uploadCatalogImage(row.file, 'models');
            imagePath = uploaded.path;
            setRows((prev) =>
              prev.map((item) =>
                item.rowId === row.rowId ? { ...item, uploadedImagePath: imagePath } : item
              )
            );
          }

          const basePrice = parseNonNegativeInt(row.basePrice) ?? 0;
          const trimmedHex = row.defaultColorHex.trim().toUpperCase();

          const created = await createModel({
            name: row.name.trim(),
            slug: row.slug.trim().toLowerCase(),
            basePrice,
            categoryId: row.categoryId || null,
            collectionId: row.collectionId || null,
            imagePath,
            colorMode: row.colorMode,
            defaultColorName:
              row.colorMode === MODEL_COLOR_MODE.FIXED ? row.defaultColorName.trim() || null : null,
            defaultColorHex:
              row.colorMode === MODEL_COLOR_MODE.FIXED && HEX_COLOR_REGEX.test(trimmedHex)
                ? trimmedHex
                : null,
            allowCustomColor: false,
            sortOrder,
          });

          if (row.fabricIds.length > 0) {
            await replaceModelFabrics(created.id, { fabricIds: row.fabricIds });
          }

          succeededIds.add(row.rowId);
          setRows((prev) =>
            prev.map((item) =>
              item.rowId === row.rowId ? { ...item, status: 'saved', errorMessage: null } : item
            )
          );
        } catch (err: unknown) {
          const parsed = extractApiError(err, 'Gagal menyimpan model.');
          failedResults.push({
            rowId: row.rowId,
            name: row.name.trim() || row.file.name,
            errorMessage: parsed.message,
          });
          setRows((prev) =>
            prev.map((item) =>
              item.rowId === row.rowId
                ? { ...item, status: 'error', errorMessage: parsed.message }
                : item
            )
          );
        } finally {
          setSaveProgress((prev) =>
            prev ? { ...prev, done: Math.min(prev.total, prev.done + 1) } : prev
          );
        }
      });

      if (succeededIds.size > 0) {
        await onModelsCreated();
      }

      if (failedResults.length === 0) {
        revokeAllObjectUrls();
        setRows([]);
        setExpandedFabricsRowId(null);
        onClose();
        toast(`${succeededIds.size} model berhasil ditambahkan.`, 'ok');
      } else {
        // Sisakan hanya baris gagal agar admin bisa langsung perbaiki dan coba ulang.
        setRows((prev) => {
          const remaining: StagingModelRow[] = [];
          for (const item of prev) {
            if (succeededIds.has(item.rowId)) {
              if (objectUrlsRef.current.has(item.previewUrl)) {
                URL.revokeObjectURL(item.previewUrl);
                objectUrlsRef.current.delete(item.previewUrl);
              }
            } else {
              remaining.push(item);
            }
          }
          return remaining;
        });

        toast(
          succeededIds.size > 0
            ? `${succeededIds.size} model ditambahkan, ${failedResults.length} gagal disimpan.`
            : `${failedResults.length} model gagal disimpan.`,
          succeededIds.size > 0 ? 'warn' : 'err',
          {
            details: failedResults.slice(0, 5).map((f) => `${f.name}: ${f.errorMessage}`),
          }
        );
      }
    } finally {
      setSaving(false);
      setSaveProgress(null);
    }
  }

  const modalContent = (
    <AnimatePresence>
      {open ? (
        <div
          data-lenis-prevent
          className="fixed inset-0 z-[999] flex items-center justify-center p-2 sm:p-5"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-models-modal-title"
        >
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PANEL_TRANSITION}
            onClick={handleRequestClose}
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
          />

          <motion.div
            data-lenis-prevent
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={PANEL_TRANSITION}
            className="relative z-10 flex max-h-[88vh] w-[96vw] max-w-6xl flex-col overflow-hidden rounded-sm border border-line bg-surface shadow-xl"
          >
            {/* Header Modal */}
            <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-sm border border-line bg-parchment text-ink">
                  <Images size={18} strokeWidth={1.5} aria-hidden="true" />
                </div>
                <div>
                  <h2
                    id="bulk-models-modal-title"
                    className="font-display text-base font-semibold text-ink sm:text-lg"
                  >
                    Tambah Model Massal
                  </h2>
                  <p className="text-xs text-muted">
                    Unggah hingga {MAX_BATCH_FILES} foto sekaligus — 1 foto membentuk 1 baris model
                    baru.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleRequestClose}
                disabled={saving}
                aria-label="Tutup modal tambah model massal"
                className="inline-flex h-10 w-10 min-h-[40px] items-center justify-center rounded-sm border border-line text-muted transition-colors hover:border-ink hover:bg-parchment hover:text-ink disabled:opacity-40"
              >
                <X size={18} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </header>

            {/* Konten Scrollable: 3 Bagian Terstruktur */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
              {/* Bagian 1: Default Bersama (Pengaturan Batch) */}
              <section className="space-y-3 rounded-sm border border-line bg-parchment/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2.5">
                  <div>
                    <h3 className="font-display text-xs font-semibold uppercase tracking-[0.1em] text-ink">
                      1. Default Bersama (Pengaturan Batch)
                    </h3>
                    <p className="mt-0.5 text-xs text-muted">
                      Dipakai otomatis untuk foto baru yang ditambahkan atau diterapkan ke tabel.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={handleApplyDefaultsToAllRows}
                    disabled={saving || rows.length === 0}
                    className="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40"
                  >
                    Terapkan Default ke Semua Baris
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label htmlFor="bulk-def-cat" className="block text-xs font-medium text-ink">
                      Kategori Default
                    </label>
                    <select
                      id="bulk-def-cat"
                      value={defaults.categoryId}
                      onChange={(event) => {
                        const nextCategoryId = event.target.value;
                        const nextAllowed = getFilteredCollections(nextCategoryId);
                        setDefaults((prev) => ({
                          ...prev,
                          categoryId: nextCategoryId,
                          collectionId:
                            prev.collectionId &&
                            nextAllowed.some((col) => col.id === prev.collectionId)
                              ? prev.collectionId
                              : '',
                        }));
                      }}
                      disabled={saving}
                      className="input-sharp mt-1"
                    >
                      <option value="">Tanpa Kategori</option>
                      {categories.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                          {!cat.isActive ? ' (Nonaktif)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="bulk-def-col" className="block text-xs font-medium text-ink">
                      Koleksi / Series Default
                    </label>
                    <select
                      id="bulk-def-col"
                      value={defaults.collectionId}
                      onChange={(event) =>
                        setDefaults((prev) => ({ ...prev, collectionId: event.target.value }))
                      }
                      disabled={saving}
                      className="input-sharp mt-1"
                    >
                      <option value="">Tanpa Koleksi</option>
                      {defaultCollectionOptions.map((col) => (
                        <option key={col.id} value={col.id}>
                          {col.name}
                          {col.status === COLLECTION_STATUS.SOLD_OUT ? ' (Sold Out)' : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="bulk-def-price" className="block text-xs font-medium text-ink">
                      Harga Dasar Default (Rp)
                    </label>
                    <input
                      id="bulk-def-price"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={defaults.basePrice}
                      onChange={(event) =>
                        setDefaults((prev) => ({ ...prev, basePrice: event.target.value }))
                      }
                      disabled={saving}
                      className="input-sharp no-spinner tabular-price mt-1"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="bulk-def-color-mode"
                      className="block text-xs font-medium text-ink"
                    >
                      Mode Warna Default
                    </label>
                    <select
                      id="bulk-def-color-mode"
                      value={defaults.colorMode}
                      onChange={(event) =>
                        setDefaults((prev) => ({
                          ...prev,
                          colorMode: event.target.value as Extract<
                            ModelColorMode,
                            'FIXED' | 'FABRIC_PRESET'
                          >,
                        }))
                      }
                      disabled={saving}
                      className="input-sharp mt-1"
                    >
                      <option value={MODEL_COLOR_MODE.FIXED}>1 Warna (Sesuai Foto)</option>
                      <option value={MODEL_COLOR_MODE.FABRIC_PRESET}>Warna Master Bahan</option>
                    </select>
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-medium text-ink">
                    Bahan Kompatibel Default ({defaults.fabricIds.length} dipilih)
                  </p>
                  {activeFabrics.length === 0 ? (
                    <p className="text-xs text-muted">Belum ada bahan aktif tersedia.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {activeFabrics.map((fabric) => {
                        const selected = defaults.fabricIds.includes(fabric.id);
                        return (
                          <button
                            key={fabric.id}
                            type="button"
                            disabled={saving}
                            aria-pressed={selected}
                            onClick={() => toggleDefaultFabric(fabric.id)}
                            className={`inline-flex items-center gap-1.5 rounded-sm border px-2.5 py-1 text-xs font-medium transition-colors ${
                              selected
                                ? 'border-ink bg-ink text-white'
                                : 'border-line bg-white text-ink hover:border-ink'
                            }`}
                          >
                            <span className="font-sans text-[11px]">{fabric.code}</span>
                            <span>{fabric.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </section>

              {/* Bagian 2: Dropzone Multi-Gambar */}
              <section className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-xs font-semibold uppercase tracking-[0.1em] text-ink">
                    2. Unggah Foto Produk
                  </h3>
                  <span className="font-sans text-xs text-muted tabular-nums">
                    {rows.length} / {MAX_BATCH_FILES} foto
                  </span>
                </div>

                <div
                  role="button"
                  tabIndex={saving || rows.length >= MAX_BATCH_FILES ? -1 : 0}
                  aria-label="Seret dan lepas banyak gambar model atau klik untuk memilih"
                  aria-disabled={saving || rows.length >= MAX_BATCH_FILES || undefined}
                  onClick={() => {
                    if (!saving && rows.length < MAX_BATCH_FILES) {
                      fileInputRef.current?.click();
                    }
                  }}
                  onKeyDown={handleDropzoneKeyDown}
                  onDragEnter={handleDragEnter}
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`relative flex flex-col items-center justify-center rounded-sm border px-4 py-6 text-center transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-ink ${
                    saving || rows.length >= MAX_BATCH_FILES
                      ? 'cursor-not-allowed opacity-60'
                      : 'cursor-pointer'
                  } ${
                    isDragging
                      ? 'border-dashed border-ink bg-stone/70'
                      : 'border-dashed border-line-strong bg-parchment/70 hover:border-ink'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileInputChange}
                    className="sr-only"
                    disabled={saving || rows.length >= MAX_BATCH_FILES}
                  />

                  <UploadCloud
                    size={24}
                    strokeWidth={1.5}
                    className="mb-2 text-ink"
                    aria-hidden="true"
                  />
                  {isDragging ? (
                    <p className="text-sm font-semibold text-neutral-900">Lepas gambar di sini</p>
                  ) : rows.length >= MAX_BATCH_FILES ? (
                    <p className="text-xs font-medium text-muted">
                      Kapasitas batch penuh ({MAX_BATCH_FILES} foto). Hapus baris bila ingin
                      menambah foto lain.
                    </p>
                  ) : (
                    <>
                      <p className="text-sm font-medium text-ink">
                        Seret &amp; lepas banyak foto sekaligus, atau klik untuk memilih file
                      </p>
                      <p className="mt-1 text-xs text-muted">
                        JPG / PNG / WebP · Maks 5 MB per file · Nama model, harga (mis. Rp 149.000),
                        slug, &amp; warna otomatis dikenali dari nama file
                      </p>
                    </>
                  )}
                </div>
              </section>

              {/* Bagian 3: Tabel Staging Interaktif */}
              <section className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-xs font-semibold uppercase tracking-[0.1em] text-ink">
                    3. Daftar Staging Model ({rows.length})
                  </h3>

                  {rows.length > 0 ? (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-3 py-1 text-xs font-medium text-[#DC2626] transition-colors hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#B91C1C] disabled:opacity-40"
                    >
                      <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                      <span>Kosongkan Semua</span>
                    </button>
                  ) : null}
                </div>

                {rows.length === 0 ? (
                  <div className="rounded-sm border border-line bg-parchment/70 px-4 py-8 text-center text-xs text-muted">
                    Belum ada foto di tabel staging. Seret foto dari komputer Anda ke area di atas.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-sm border border-line">
                    <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-line bg-parchment/80 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
                          <th className="w-20 px-3 py-2.5">Foto</th>
                          <th className="min-w-[210px] px-3 py-2.5">Nama &amp; Slug</th>
                          <th className="w-36 px-3 py-2.5">Harga (Rp)</th>
                          <th className="min-w-[170px] px-3 py-2.5">Kategori &amp; Koleksi</th>
                          <th className="min-w-[190px] px-3 py-2.5">Warna &amp; Bahan</th>
                          <th className="w-36 px-3 py-2.5">Status</th>
                          <th className="w-14 px-3 py-2.5 text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line bg-surface">
                        {rows.map((row) => {
                          const issues = getRowValidationIssues(row);
                          const isRowLocked = saving || row.status === 'saved';
                          const isExpanded = expandedFabricsRowId === row.rowId;

                          return (
                            <tr
                              key={row.rowId}
                              className="align-top transition-colors hover:bg-[#F8F6F1]"
                            >
                              <td className="px-3 py-3">
                                <div
                                  title={row.file.name}
                                  className="flex h-14 w-12 items-center justify-center overflow-hidden rounded-sm border border-line bg-stone"
                                >
                                  <img
                                    src={row.previewUrl}
                                    alt={row.name}
                                    className="h-full w-full object-cover"
                                  />
                                </div>
                              </td>

                              <td className="space-y-1.5 px-3 py-3">
                                <div>
                                  <input
                                    type="text"
                                    value={row.name}
                                    maxLength={150}
                                    disabled={isRowLocked}
                                    aria-label={`Nama model ${row.file.name}`}
                                    onChange={(event) =>
                                      updateRow(row.rowId, { name: event.target.value })
                                    }
                                    placeholder="Nama model"
                                    className={`w-full rounded-sm border px-2.5 py-1.5 text-xs font-medium text-ink focus:outline-none ${
                                      issues.nameError
                                        ? 'border-red-500 bg-red-50/40 focus:border-red-600'
                                        : 'border-line bg-white focus:border-ink'
                                    }`}
                                  />
                                  {issues.nameError ? (
                                    <p className="mt-0.5 text-[11px] text-red-600">
                                      {issues.nameError}
                                    </p>
                                  ) : null}
                                </div>

                                <div>
                                  <input
                                    type="text"
                                    value={row.slug}
                                    maxLength={120}
                                    disabled={isRowLocked}
                                    aria-label={`Slug model ${row.name}`}
                                    onChange={(event) =>
                                      updateRow(row.rowId, {
                                        slug: event.target.value.toLowerCase().replace(/\s+/g, '-'),
                                      })
                                    }
                                    placeholder="slug-model"
                                    className={`w-full rounded-sm border px-2.5 py-1 font-sans text-[11px] text-ink focus:outline-none ${
                                      issues.slugError
                                        ? 'border-[#DC2626] bg-[#FEE2E2]/40 focus:border-[#DC2626]'
                                        : 'border-line bg-parchment/70 focus:border-ink'
                                    }`}
                                  />
                                  {issues.slugError ? (
                                    <p className="mt-0.5 text-[11px] text-red-600">
                                      {issues.slugError}
                                    </p>
                                  ) : null}
                                </div>
                              </td>

                              <td className="px-3 py-3">
                                <input
                                  type="number"
                                  inputMode="numeric"
                                  min={0}
                                  step={1}
                                  disabled={isRowLocked}
                                  aria-label={`Harga dasar ${row.name}`}
                                  value={row.basePrice}
                                  onChange={(event) =>
                                    updateRow(row.rowId, {
                                      basePrice: event.target.value,
                                      priceFromFilename: false,
                                    })
                                  }
                                  className={`no-spinner tabular-price w-full rounded-sm border px-2.5 py-1.5 text-xs font-semibold text-ink focus:outline-none ${
                                    issues.priceError
                                      ? 'border-[#DC2626] bg-[#FEE2E2]/40 focus:border-[#DC2626]'
                                      : 'border-line bg-surface focus:border-ink'
                                  }`}
                                />
                                {issues.priceError ? (
                                  <p className="mt-0.5 text-[11px] text-[#B91C1C]">
                                    {issues.priceError}
                                  </p>
                                ) : row.priceFromFilename ? (
                                  <p className="mt-1 text-[10px] font-medium text-[#047857]">
                                    Terdeteksi dari file
                                  </p>
                                ) : null}
                              </td>

                              <td className="space-y-1.5 px-3 py-3">
                                <select
                                  value={row.categoryId}
                                  disabled={isRowLocked}
                                  aria-label={`Kategori ${row.name}`}
                                  onChange={(event) => {
                                    const nextCatId = event.target.value;
                                    const allowedCols = getFilteredCollections(nextCatId);
                                    const keepCol =
                                      row.collectionId &&
                                      allowedCols.some((c) => c.id === row.collectionId);
                                    updateRow(row.rowId, {
                                      categoryId: nextCatId,
                                      collectionId: keepCol ? row.collectionId : '',
                                    });
                                  }}
                                  className="w-full rounded-sm border border-line bg-white px-2 py-1.5 text-xs text-ink focus:border-ink focus:outline-none"
                                >
                                  <option value="">Tanpa Kategori</option>
                                  {categories.map((cat) => (
                                    <option key={cat.id} value={cat.id}>
                                      {cat.name}
                                    </option>
                                  ))}
                                </select>

                                <select
                                  value={row.collectionId}
                                  disabled={isRowLocked}
                                  aria-label={`Koleksi ${row.name}`}
                                  onChange={(event) =>
                                    updateRow(row.rowId, { collectionId: event.target.value })
                                  }
                                  className="w-full rounded-sm border border-line bg-white px-2 py-1.5 text-xs text-ink focus:border-ink focus:outline-none"
                                >
                                  <option value="">Tanpa Koleksi</option>
                                  {getFilteredCollections(row.categoryId).map((col) => (
                                    <option key={col.id} value={col.id}>
                                      {col.name}
                                    </option>
                                  ))}
                                </select>
                              </td>

                              <td className="space-y-1.5 px-3 py-3">
                                {row.colorMode === MODEL_COLOR_MODE.FIXED ? (
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-1.5">
                                      <input
                                        type="color"
                                        aria-label={`Pemilih hex warna ${row.name}`}
                                        disabled={isRowLocked}
                                        value={
                                          HEX_COLOR_REGEX.test(row.defaultColorHex.trim())
                                            ? row.defaultColorHex.trim().toUpperCase()
                                            : '#111111'
                                        }
                                        onChange={(event) =>
                                          updateRow(row.rowId, {
                                            defaultColorHex: event.target.value.toUpperCase(),
                                          })
                                        }
                                        className="h-7 w-7 shrink-0 cursor-pointer rounded-sm border border-line bg-white p-0.5"
                                      />
                                      <input
                                        type="text"
                                        maxLength={50}
                                        disabled={isRowLocked}
                                        value={row.defaultColorName}
                                        aria-label={`Nama warna bawaan ${row.name}`}
                                        onChange={(event) =>
                                          updateRow(row.rowId, {
                                            defaultColorName: event.target.value,
                                          })
                                        }
                                        placeholder="Nama warna"
                                        className="min-w-0 flex-1 rounded-sm border border-line bg-white px-2 py-1 text-xs text-ink focus:border-ink focus:outline-none"
                                      />
                                    </div>
                                    <input
                                      type="text"
                                      maxLength={7}
                                      disabled={isRowLocked}
                                      value={row.defaultColorHex}
                                      aria-label={`Hex warna bawaan ${row.name}`}
                                      onChange={(event) =>
                                        updateRow(row.rowId, {
                                          defaultColorHex: event.target.value.toUpperCase(),
                                        })
                                      }
                                      placeholder="#RRGGBB"
                                      className={`w-full rounded-sm border px-2 py-0.5 font-sans text-[10px] uppercase text-ink focus:outline-none ${
                                        issues.hexError
                                          ? 'border-[#DC2626] bg-[#FEE2E2]/40'
                                          : 'border-line bg-parchment/70 focus:border-ink'
                                      }`}
                                    />
                                    {issues.hexError ? (
                                      <p className="text-[10px] text-[#B91C1C]">
                                        {issues.hexError}
                                      </p>
                                    ) : null}
                                  </div>
                                ) : (
                                  <span className="inline-flex rounded-sm border border-line bg-parchment/70 px-2 py-1 text-[11px] text-muted">
                                    Warna Master Bahan
                                  </span>
                                )}

                                <div>
                                  <button
                                    type="button"
                                    disabled={isRowLocked}
                                    onClick={() =>
                                      setExpandedFabricsRowId((prev) =>
                                        prev === row.rowId ? null : row.rowId
                                      )
                                    }
                                    className="inline-flex items-center gap-1 rounded-sm border border-line bg-surface px-2 py-1 text-[11px] font-medium text-ink transition-colors hover:border-ink disabled:opacity-50"
                                  >
                                    <Layers size={12} strokeWidth={1.5} aria-hidden="true" />
                                    <span className="tabular-price">
                                      {row.fabricIds.length} bahan
                                    </span>
                                  </button>

                                  {isExpanded ? (
                                    <div className="mt-1.5 flex flex-wrap gap-1 rounded-sm border border-line bg-parchment/70 p-1.5">
                                      {activeFabrics.length === 0 ? (
                                        <span className="text-[10px] text-muted">
                                          Tidak ada bahan aktif
                                        </span>
                                      ) : (
                                        activeFabrics.map((fabric) => {
                                          const checked = row.fabricIds.includes(fabric.id);
                                          return (
                                            <button
                                              key={fabric.id}
                                              type="button"
                                              disabled={isRowLocked}
                                              onClick={() => toggleRowFabric(row.rowId, fabric.id)}
                                              className={`rounded-sm border px-1.5 py-0.5 font-sans text-[10px] transition-colors ${
                                                checked
                                                  ? 'border-ink bg-ink text-white'
                                                  : 'border-line bg-white text-ink hover:border-ink'
                                              }`}
                                            >
                                              {fabric.code}
                                            </button>
                                          );
                                        })
                                      )}
                                    </div>
                                  ) : null}
                                </div>
                              </td>

                              <td className="px-3 py-3">
                                {row.status === 'ready' ? (
                                  <Badge variant="neutral">Siap</Badge>
                                ) : row.status === 'uploading' ? (
                                  <span className="inline-flex items-center gap-1 rounded-sm border border-line bg-parchment px-2 py-0.5 text-[11px] font-medium text-ink">
                                    <Loader2
                                      size={12}
                                      strokeWidth={1.75}
                                      className="animate-spin"
                                      aria-hidden="true"
                                    />
                                    <span>Mengunggah</span>
                                  </span>
                                ) : row.status === 'saved' ? (
                                  <span className="inline-flex items-center gap-1 rounded-sm border border-[#059669]/25 bg-[#D1FAE5] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                                    <CheckCircle2 size={12} strokeWidth={1.75} aria-hidden="true" />
                                    <span>Tersimpan</span>
                                  </span>
                                ) : (
                                  <div className="space-y-1">
                                    <span className="inline-flex items-center gap-1 rounded-sm border border-[#DC2626]/25 bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#B91C1C]">
                                      <AlertCircle
                                        size={12}
                                        strokeWidth={1.75}
                                        aria-hidden="true"
                                      />
                                      <span>Gagal</span>
                                    </span>
                                    {row.errorMessage ? (
                                      <p className="text-[11px] leading-snug text-[#B91C1C]">
                                        {row.errorMessage}
                                      </p>
                                    ) : null}
                                  </div>
                                )}
                              </td>

                              <td className="px-3 py-3 text-right">
                                <IconTooltip
                                  label="Hapus baris"
                                  onClick={() => handleRemoveRow(row.rowId)}
                                  disabled={saving}
                                  compact
                                  tooltipPosition="top"
                                  tooltipAlign="right"
                                  className="h-8 w-8 border border-line bg-surface text-muted hover:border-[#DC2626]/40 hover:bg-[#FEE2E2] hover:text-[#B91C1C]"
                                >
                                  <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
                                </IconTooltip>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>

            {/* Footer Sticky */}
            <footer className="flex shrink-0 flex-col gap-3 border-t border-line bg-parchment px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <div className="min-w-0 flex-1">
                {saving && saveProgress ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-ink">
                      <span>
                        Menyimpan {saveProgress.done}/{saveProgress.total} model...
                      </span>
                      <span className="font-sans tabular-nums">
                        {Math.round((saveProgress.done / saveProgress.total) * 100)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-sm bg-neutral-200">
                      <div
                        className="h-full bg-ink transition-all duration-200"
                        style={{
                          width: `${Math.round((saveProgress.done / saveProgress.total) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    {pendingRows.length > 0
                      ? `${pendingRows.length} baris model siap diproses (maks. 3 upload bersamaan).`
                      : 'Tambahkan foto terlebih dahulu untuk memulai batch.'}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleRequestClose}
                  disabled={saving}
                  className="btn-secondary px-4 py-2 text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveBatch()}
                  disabled={saving || pendingRows.length === 0}
                  className="btn-primary inline-flex items-center gap-2 px-5 py-2 text-xs disabled:opacity-40"
                >
                  {saving ? (
                    <>
                      <Loader2
                        size={14}
                        strokeWidth={1.75}
                        className="animate-spin"
                        aria-hidden="true"
                      />
                      <span>Menyimpan...</span>
                    </>
                  ) : failedCount > 0 ? (
                    <span>Coba Simpan Ulang ({failedCount})</span>
                  ) : (
                    <span>Simpan Semua ({pendingRows.length} Model)</span>
                  )}
                </button>
              </div>
            </footer>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );

  if (typeof document === 'undefined') return null;
  return createPortal(modalContent, document.body);
}
