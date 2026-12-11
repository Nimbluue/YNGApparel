import { useQueryClient } from '@tanstack/react-query';
import {
  COLLECTION_STATUS,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type CollectionStatus,
} from '@yng/shared';
import { ArrowDown, ArrowUp, Wand2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ActiveStatusBadge } from '../../../components/admin/AdminFeedbackBanner';
import CatalogImageField from '../../../components/admin/CatalogImageField';
import { HardDeleteConfirmModal } from '../../../components/admin/HardDeleteConfirmModal';
import { MasterActionButton } from '../../../components/admin/MasterActionButton';
import { Badge } from '../../../components/ui/Badge';
import { IconTooltip } from '../../../components/ui/IconTooltip';
import { Modal } from '../../../components/ui/Modal';
import { useToast } from '../../../components/ui/toastContext';
import {
  createCategory,
  createCollection,
  deactivateCategory,
  deactivateCollection,
  hardDeleteCategory,
  hardDeleteCollection,
  listCategories,
  listCollections,
  reorderCategories,
  reorderCollections,
  replaceCategoryCollections,
  updateCategory,
  updateCollection,
} from '../../../services/adminMasterService';
import { catalogQueryKeys } from '../../../services/catalogService';
import { extractApiError } from '../../../utils/apiError';

interface CategoriesCollectionsTabProps {
  includeInactive: boolean;
}

interface CategoryFormState {
  name: string;
  slug: string;
  description: string;
  sizeChartImagePath: string | null;
  sizeChartImageUrl: string | null;
}

interface CollectionFormState {
  name: string;
  slug: string;
  status: CollectionStatus;
  description: string;
}

const INITIAL_CATEGORY_FORM: CategoryFormState = {
  name: '',
  slug: '',
  description: '',
  sizeChartImagePath: null,
  sizeChartImageUrl: null,
};

const INITIAL_COLLECTION_FORM: CollectionFormState = {
  name: '',
  slug: '',
  status: COLLECTION_STATUS.ACTIVE,
  description: '',
};

function slugify(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\s/_]+/g, '-')
    .replace(/[^a-z0-9-]/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function getCollectionStatusMeta(status: CollectionStatus): {
  label: string;
  variant: 'ok' | 'warn' | 'neutral';
} {
  if (status === COLLECTION_STATUS.SOLD_OUT) {
    return { label: 'Sold Out', variant: 'warn' };
  }
  if (status === COLLECTION_STATUS.ARCHIVED) {
    return { label: 'Arsip', variant: 'neutral' };
  }
  return { label: 'Aktif', variant: 'ok' };
}

function moveItem<T>(items: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= items.length ||
    toIndex >= items.length ||
    fromIndex === toIndex
  ) {
    return [...items];
  }
  const next = [...items];
  const [moved] = next.splice(fromIndex, 1);
  if (moved !== undefined) {
    next.splice(toIndex, 0, moved);
  }
  return next;
}

export default function CategoriesCollectionsTab({
  includeInactive,
}: CategoriesCollectionsTabProps) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [categories, setCategories] = useState<CatalogCategoryDto[]>([]);
  const [collections, setCollections] = useState<CatalogCollectionDto[]>([]);
  const [allCollections, setAllCollections] = useState<CatalogCollectionDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [catSlugTouched, setCatSlugTouched] = useState(false);
  const [catForm, setCatForm] = useState<CategoryFormState>(INITIAL_CATEGORY_FORM);
  const [submittingCat, setSubmittingCat] = useState(false);
  const [busyCatId, setBusyCatId] = useState<string | null>(null);
  const [reorderingCats, setReorderingCats] = useState(false);

  const [editingColId, setEditingColId] = useState<string | null>(null);
  const [colSlugTouched, setColSlugTouched] = useState(false);
  const [colForm, setColForm] = useState<CollectionFormState>(INITIAL_COLLECTION_FORM);
  const [submittingCol, setSubmittingCol] = useState(false);
  const [busyColId, setBusyColId] = useState<string | null>(null);
  const [reorderingCols, setReorderingCols] = useState(false);

  const [confirmDeleteCategory, setConfirmDeleteCategory] = useState<CatalogCategoryDto | null>(
    null
  );
  const [confirmDeleteCollection, setConfirmDeleteCollection] =
    useState<CatalogCollectionDto | null>(null);
  const [hardDeleting, setHardDeleting] = useState(false);

  // Modal Atur Koleksi Kategori
  const [mappingCategory, setMappingCategory] = useState<CatalogCategoryDto | null>(null);
  const [selectedCollectionIds, setSelectedCollectionIds] = useState<string[]>([]);
  const [collectionSearch, setCollectionSearch] = useState('');
  const [savingMapping, setSavingMapping] = useState(false);

  const collectionMap = useMemo(() => {
    const map = new Map<string, CatalogCollectionDto>();
    for (const col of allCollections) {
      map.set(col.id, col);
    }
    return map;
  }, [allCollections]);

  const filteredModalCollections = useMemo(() => {
    const q = collectionSearch.trim().toLowerCase();
    if (!q) return allCollections;
    return allCollections.filter(
      (col) => col.name.toLowerCase().includes(q) || col.slug.toLowerCase().includes(q)
    );
  }, [allCollections, collectionSearch]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, cols, allCols] = await Promise.all([
        listCategories(includeInactive),
        listCollections(includeInactive),
        includeInactive
          ? Promise.resolve<CatalogCollectionDto[] | null>(null)
          : listCollections(true),
      ]);
      setCategories(cats);
      setCollections(cols);
      setAllCollections(allCols ?? cols);
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal memuat daftar kategori dan koleksi.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setLoading(false);
    }
  }, [includeInactive, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const invalidatePublicCatalog = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: catalogQueryKeys.categories }),
      queryClient.invalidateQueries({ queryKey: catalogQueryKeys.collections }),
      queryClient.invalidateQueries({ queryKey: catalogQueryKeys.models }),
    ]);
  }, [queryClient]);

  function resetCategoryForm() {
    setEditingCatId(null);
    setCatSlugTouched(false);
    setCatForm(INITIAL_CATEGORY_FORM);
  }

  function resetCollectionForm() {
    setEditingColId(null);
    setColSlugTouched(false);
    setColForm(INITIAL_COLLECTION_FORM);
  }

  function startEditCategory(cat: CatalogCategoryDto) {
    setEditingCatId(cat.id);
    setCatSlugTouched(true);
    setCatForm({
      name: cat.name,
      slug: cat.slug,
      description: cat.description ?? '',
      sizeChartImagePath: cat.sizeChartImagePath,
      sizeChartImageUrl: cat.sizeChartImageUrl,
    });
  }

  function startEditCollection(col: CatalogCollectionDto) {
    setEditingColId(col.id);
    setColSlugTouched(true);
    setColForm({
      name: col.name,
      slug: col.slug,
      status: col.status,
      description: col.description ?? '',
    });
  }

  async function handleSubmitCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = catForm.name.trim();
    const slug = catForm.slug.trim();

    if (name.length < 2) {
      toast('Nama kategori minimal 2 karakter.', 'err');
      return;
    }
    if (slug.length < 2 || slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      toast('Slug kategori hanya boleh huruf kecil, angka, dan tanda hubung (-).', 'err');
      return;
    }

    setSubmittingCat(true);
    try {
      const basePayload = {
        name,
        slug,
        description: catForm.description.trim() || null,
        sizeChartImagePath: catForm.sizeChartImagePath,
      };

      if (editingCatId !== null) {
        const updated = await updateCategory(editingCatId, basePayload);
        toast(`Kategori "${updated.name}" berhasil diperbarui.`, 'ok');
      } else {
        const nextSortOrder =
          categories.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
        const created = await createCategory({ ...basePayload, sortOrder: nextSortOrder });
        toast(`Kategori "${created.name}" berhasil ditambahkan.`, 'ok');
      }

      resetCategoryForm();
      await loadAll();
      await invalidatePublicCatalog();
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan data kategori.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setSubmittingCat(false);
    }
  }

  async function handleToggleCategoryActive(cat: CatalogCategoryDto) {
    setBusyCatId(cat.id);
    try {
      if (cat.isActive) {
        await deactivateCategory(cat.id);
        await loadAll();
        await invalidatePublicCatalog();
        toast(`Kategori "${cat.name}" dinonaktifkan.`, 'ok', {
          duration: 6000,
          action: {
            label: 'Urungkan',
            onClick: async () => {
              try {
                await updateCategory(cat.id, { isActive: true });
                await loadAll();
                await invalidatePublicCatalog();
                toast(`Kategori "${cat.name}" diaktifkan kembali.`, 'ok');
              } catch (undoErr: unknown) {
                const parsedUndo = extractApiError(undoErr, 'Gagal mengaktifkan kembali kategori.');
                toast(parsedUndo.message, 'err', { details: parsedUndo.details });
              }
            },
          },
        });
      } else {
        await updateCategory(cat.id, { isActive: true });
        await loadAll();
        await invalidatePublicCatalog();
        toast(`Kategori "${cat.name}" diaktifkan kembali.`, 'ok');
      }
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal mengubah status kategori.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setBusyCatId(null);
    }
  }

  async function handleMoveCategory(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (reorderingCats || targetIndex < 0 || targetIndex >= categories.length) return;

    const reordered = moveItem(categories, index, targetIndex).map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    }));
    setCategories(reordered);
    setReorderingCats(true);
    try {
      await reorderCategories({
        items: reordered.map((item) => ({ id: item.id, sortOrder: item.sortOrder })),
      });
      await loadAll();
      await invalidatePublicCatalog();
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan urutan kategori.');
      toast(parsed.message, 'err', { details: parsed.details });
      await loadAll();
    } finally {
      setReorderingCats(false);
    }
  }

  async function handleSubmitCollection(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = colForm.name.trim();
    const slug = colForm.slug.trim();

    if (name.length < 2) {
      toast('Nama koleksi minimal 2 karakter.', 'err');
      return;
    }
    if (slug.length < 2 || slug.length > 120 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      toast('Slug koleksi hanya boleh huruf kecil, angka, dan tanda hubung (-).', 'err');
      return;
    }

    setSubmittingCol(true);
    try {
      const basePayload = {
        name,
        slug,
        status: colForm.status,
        description: colForm.description.trim() || null,
      };

      if (editingColId !== null) {
        const updated = await updateCollection(editingColId, basePayload);
        toast(`Koleksi "${updated.name}" berhasil diperbarui.`, 'ok');
      } else {
        const nextSortOrder =
          collections.reduce((max, item) => Math.max(max, item.sortOrder), 0) + 1;
        const created = await createCollection({ ...basePayload, sortOrder: nextSortOrder });
        toast(`Koleksi "${created.name}" berhasil ditambahkan.`, 'ok');
      }

      resetCollectionForm();
      await loadAll();
      await invalidatePublicCatalog();
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan data koleksi.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setSubmittingCol(false);
    }
  }

  async function handleToggleCollectionActive(col: CatalogCollectionDto) {
    setBusyColId(col.id);
    try {
      if (col.isActive) {
        await deactivateCollection(col.id);
        await loadAll();
        await invalidatePublicCatalog();
        toast(`Koleksi "${col.name}" dinonaktifkan.`, 'ok', {
          duration: 6000,
          action: {
            label: 'Urungkan',
            onClick: async () => {
              try {
                await updateCollection(col.id, { isActive: true });
                await loadAll();
                await invalidatePublicCatalog();
                toast(`Koleksi "${col.name}" diaktifkan kembali.`, 'ok');
              } catch (undoErr: unknown) {
                const parsedUndo = extractApiError(undoErr, 'Gagal mengaktifkan kembali koleksi.');
                toast(parsedUndo.message, 'err', { details: parsedUndo.details });
              }
            },
          },
        });
      } else {
        await updateCollection(col.id, { isActive: true });
        await loadAll();
        await invalidatePublicCatalog();
        toast(`Koleksi "${col.name}" diaktifkan kembali.`, 'ok');
      }
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal mengubah status koleksi.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setBusyColId(null);
    }
  }

  async function handleMoveCollection(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (reorderingCols || targetIndex < 0 || targetIndex >= collections.length) return;

    const reordered = moveItem(collections, index, targetIndex).map((item, idx) => ({
      ...item,
      sortOrder: idx + 1,
    }));
    setCollections(reordered);
    setReorderingCols(true);
    try {
      await reorderCollections({
        items: reordered.map((item) => ({ id: item.id, sortOrder: item.sortOrder })),
      });
      await loadAll();
      await invalidatePublicCatalog();
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan urutan koleksi.');
      toast(parsed.message, 'err', { details: parsed.details });
      await loadAll();
    } finally {
      setReorderingCols(false);
    }
  }

  async function handleConfirmHardDeleteCategory() {
    if (!confirmDeleteCategory) return;
    const target = confirmDeleteCategory;
    setHardDeleting(true);
    try {
      await hardDeleteCategory(target.id);
      setConfirmDeleteCategory(null);
      if (editingCatId === target.id) {
        resetCategoryForm();
      }
      await loadAll();
      await invalidatePublicCatalog();
      toast(`Kategori "${target.name}" dihapus permanen.`, 'ok');
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menghapus kategori secara permanen.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setHardDeleting(false);
    }
  }

  async function handleConfirmHardDeleteCollection() {
    if (!confirmDeleteCollection) return;
    const target = confirmDeleteCollection;
    setHardDeleting(true);
    try {
      await hardDeleteCollection(target.id);
      setConfirmDeleteCollection(null);
      if (editingColId === target.id) {
        resetCollectionForm();
      }
      await loadAll();
      await invalidatePublicCatalog();
      toast(`Koleksi "${target.name}" dihapus permanen.`, 'ok');
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menghapus koleksi secara permanen.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setHardDeleting(false);
    }
  }

  function openMapCollections(cat: CatalogCategoryDto) {
    setMappingCategory(cat);
    setSelectedCollectionIds(cat.collectionIds ?? []);
    setCollectionSearch('');
  }

  function toggleCollectionSelection(collectionId: string) {
    setSelectedCollectionIds((prev) =>
      prev.includes(collectionId)
        ? prev.filter((id) => id !== collectionId)
        : [...prev, collectionId]
    );
  }

  async function handleSaveCategoryCollections() {
    if (!mappingCategory) return;
    setSavingMapping(true);
    try {
      const updated = await replaceCategoryCollections(mappingCategory.id, {
        collectionIds: selectedCollectionIds,
      });
      setMappingCategory(null);
      await loadAll();
      await invalidatePublicCatalog();
      toast(
        `Pemetaan koleksi untuk kategori "${updated.name}" disimpan (${updated.collectionIds.length} koleksi).`,
        'ok'
      );
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan pemetaan koleksi kategori.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setSavingMapping(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Seksi Kategori Pakaian */}
      <section className="space-y-4">
        <div className="card-sharp p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Kategori Pakaian</h2>
              <p className="text-xs text-muted">
                Kelola jenis pakaian dan foto panduan ukuran untuk Custom Lab.
              </p>
            </div>
            {editingCatId !== null ? (
              <button
                type="button"
                onClick={resetCategoryForm}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Batal Edit
              </button>
            ) : null}
          </div>

          <form
            onSubmit={(event) => void handleSubmitCategory(event)}
            className="mt-4 space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="cat-name" className="block text-sm font-medium text-ink">
                  Nama Kategori
                </label>
                <input
                  id="cat-name"
                  type="text"
                  value={catForm.name}
                  onChange={(event) => {
                    const nextName = event.target.value;
                    setCatForm((prev) => ({
                      ...prev,
                      name: nextName,
                      slug:
                        !catSlugTouched && editingCatId === null ? slugify(nextName) : prev.slug,
                    }));
                  }}
                  placeholder="T-Shirt"
                  className="input-sharp mt-1.5"
                  disabled={submittingCat}
                />
              </div>

              <div>
                <label htmlFor="cat-slug" className="block text-sm font-medium text-ink">
                  Slug Unik
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="cat-slug"
                    type="text"
                    value={catForm.slug}
                    onChange={(event) => {
                      setCatSlugTouched(true);
                      setCatForm((prev) => ({
                        ...prev,
                        slug: event.target.value.toLowerCase().replace(/\s+/g, '-'),
                      }));
                    }}
                    placeholder="t-shirt"
                    className="input-sharp min-w-0 flex-1 font-sans"
                    disabled={submittingCat}
                  />
                  <IconTooltip
                    label="Samakan slug dengan nama"
                    disabled={submittingCat || !catForm.name.trim()}
                    onClick={() => {
                      setCatForm((prev) => ({ ...prev, slug: slugify(prev.name) }));
                      if (editingCatId === null) {
                        setCatSlugTouched(false);
                      }
                    }}
                    className="h-11 w-11 shrink-0 border border-neutral-300 bg-white hover:border-ink"
                  >
                    <Wand2 size={17} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                </div>
              </div>
            </div>

            <div>
              <label htmlFor="cat-desc" className="block text-sm font-medium text-ink">
                Deskripsi (Opsional)
              </label>
              <input
                id="cat-desc"
                type="text"
                value={catForm.description}
                onChange={(event) =>
                  setCatForm((prev) => ({ ...prev, description: event.target.value }))
                }
                placeholder="Keterangan singkat kategori"
                className="input-sharp mt-1.5"
                disabled={submittingCat}
              />
            </div>

            <CatalogImageField
              id="cat-size-chart-upload"
              label="Foto Size Chart"
              folder="size-charts"
              pathValue={catForm.sizeChartImagePath}
              existingUrl={catForm.sizeChartImageUrl}
              helperText="Ditampilkan pada tombol Panduan Ukuran di Custom Lab untuk seluruh model pada kategori ini."
              onChange={(nextPath, nextUrl) =>
                setCatForm((prev) => ({
                  ...prev,
                  sizeChartImagePath: nextPath,
                  sizeChartImageUrl: nextUrl,
                }))
              }
              disabled={submittingCat}
            />

            <button type="submit" className="btn-primary w-full sm:w-auto" disabled={submittingCat}>
              {submittingCat
                ? 'Menyimpan...'
                : editingCatId !== null
                  ? 'Simpan Perubahan Kategori'
                  : '+ Tambah Kategori'}
            </button>
          </form>
        </div>

        {loading ? (
          <div className="card-sharp p-6 text-center text-sm text-muted">Memuat kategori...</div>
        ) : categories.length === 0 ? (
          <div className="card-sharp p-6 text-center text-sm text-muted">
            Belum ada kategori pakaian.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {categories.map((cat, idx) => (
              <article key={cat.id} className="card-sharp flex flex-col justify-between p-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-line pb-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display text-base font-semibold text-ink">
                          {cat.name}
                        </h3>
                        <ActiveStatusBadge isActive={cat.isActive} />
                      </div>
                      <p className="mt-0.5 truncate font-sans text-xs text-muted">{cat.slug}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <IconTooltip
                        label="Geser naik"
                        disabled={reorderingCats || idx === 0}
                        onClick={() => void handleMoveCategory(idx, -1)}
                        className="h-9 w-9 min-h-[36px] border border-line bg-white hover:border-ink"
                      >
                        <ArrowUp size={15} strokeWidth={1.5} aria-hidden="true" />
                      </IconTooltip>
                      <IconTooltip
                        label="Geser turun"
                        disabled={reorderingCats || idx === categories.length - 1}
                        onClick={() => void handleMoveCategory(idx, 1)}
                        className="h-9 w-9 min-h-[36px] border border-line bg-white hover:border-ink"
                      >
                        <ArrowDown size={15} strokeWidth={1.5} aria-hidden="true" />
                      </IconTooltip>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-line bg-stone">
                      {cat.sizeChartImageUrl ? (
                        <img
                          src={cat.sizeChartImageUrl}
                          alt={`Size chart ${cat.name}`}
                          className="h-full w-full object-contain"
                        />
                      ) : (
                        <span className="px-1 text-center text-[10px] text-muted">Tanpa chart</span>
                      )}
                    </div>
                    <div className="min-w-0 text-xs text-muted">
                      <p className="tabular-price font-medium text-ink">
                        {cat.activeModelCount ?? 0} model aktif
                      </p>
                      {cat.description ? (
                        <p className="mt-1 line-clamp-2">{cat.description}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="border-t border-line pt-2.5">
                    <p className="text-[11px] font-medium text-muted">
                      Koleksi terhubung (
                      <span className="tabular-price">{cat.collectionIds.length}</span>)
                    </p>
                    {cat.collectionIds.length > 0 ? (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {cat.collectionIds.slice(0, 3).map((cid) => {
                          const col = collectionMap.get(cid);
                          return (
                            <span
                              key={cid}
                              className="rounded-sm border border-line bg-parchment px-2 py-0.5 text-[11px] text-ink"
                            >
                              {col ? col.name : 'Koleksi'}
                            </span>
                          );
                        })}
                        {cat.collectionIds.length > 3 ? (
                          <span className="rounded-sm border border-line bg-surface px-2 py-0.5 font-sans text-[10px] text-muted tabular-nums">
                            +{cat.collectionIds.length - 3}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <p className="mt-1 text-[11px] text-muted">
                        Belum dipetakan (tampilkan semua koleksi)
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-line pt-3">
                  <MasterActionButton variant="edit" onClick={() => startEditCategory(cat)} />
                  <MasterActionButton
                    variant="collections"
                    label={`Atur koleksi kategori (${cat.collectionIds.length})`}
                    onClick={() => openMapCollections(cat)}
                  />
                  <MasterActionButton
                    variant={cat.isActive ? 'deactivate' : 'activate'}
                    loading={busyCatId === cat.id}
                    onClick={() => void handleToggleCategoryActive(cat)}
                  />
                  {!cat.isActive ? (
                    <MasterActionButton
                      variant="hardDelete"
                      blockedReason={
                        cat.canHardDelete === false
                          ? (cat.hardDeleteBlockedReason ?? 'Kategori tidak dapat dihapus permanen')
                          : null
                      }
                      onClick={() => setConfirmDeleteCategory(cat)}
                    />
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Seksi Koleksi / Series */}
      <section className="space-y-4 border-t border-line pt-6">
        <div className="card-sharp p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <h2 className="font-display text-base font-semibold text-ink">Koleksi / Series</h2>
              <p className="text-xs text-muted">
                Kelompokkan rilis produk dan atur status Aktif, Sold Out, atau Arsip.
              </p>
            </div>
            {editingColId !== null ? (
              <button
                type="button"
                onClick={resetCollectionForm}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Batal Edit
              </button>
            ) : null}
          </div>

          <form
            onSubmit={(event) => void handleSubmitCollection(event)}
            className="mt-4 space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="col-name" className="block text-sm font-medium text-ink">
                  Nama Koleksi
                </label>
                <input
                  id="col-name"
                  type="text"
                  value={colForm.name}
                  onChange={(event) => {
                    const nextName = event.target.value;
                    setColForm((prev) => ({
                      ...prev,
                      name: nextName,
                      slug:
                        !colSlugTouched && editingColId === null ? slugify(nextName) : prev.slug,
                    }));
                  }}
                  placeholder="Urban Collection"
                  className="input-sharp mt-1.5"
                  disabled={submittingCol}
                />
              </div>

              <div>
                <label htmlFor="col-slug" className="block text-sm font-medium text-ink">
                  Slug Unik
                </label>
                <div className="mt-1.5 flex items-center gap-2">
                  <input
                    id="col-slug"
                    type="text"
                    value={colForm.slug}
                    onChange={(event) => {
                      setColSlugTouched(true);
                      setColForm((prev) => ({
                        ...prev,
                        slug: event.target.value.toLowerCase().replace(/\s+/g, '-'),
                      }));
                    }}
                    placeholder="urban-collection"
                    className="input-sharp min-w-0 flex-1 font-sans"
                    disabled={submittingCol}
                  />
                  <IconTooltip
                    label="Samakan slug dengan nama"
                    disabled={submittingCol || !colForm.name.trim()}
                    onClick={() => {
                      setColForm((prev) => ({ ...prev, slug: slugify(prev.name) }));
                      if (editingColId === null) {
                        setColSlugTouched(false);
                      }
                    }}
                    className="h-11 w-11 shrink-0 border border-neutral-300 bg-white hover:border-ink"
                  >
                    <Wand2 size={17} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                </div>
              </div>

              <div>
                <label htmlFor="col-status" className="block text-sm font-medium text-ink">
                  Status Rilis
                </label>
                <select
                  id="col-status"
                  value={colForm.status}
                  onChange={(event) =>
                    setColForm((prev) => ({
                      ...prev,
                      status: event.target.value as CollectionStatus,
                    }))
                  }
                  className="input-sharp mt-1.5"
                  disabled={submittingCol}
                >
                  <option value={COLLECTION_STATUS.ACTIVE}>Aktif</option>
                  <option value={COLLECTION_STATUS.SOLD_OUT}>Sold Out</option>
                  <option value={COLLECTION_STATUS.ARCHIVED}>Arsip</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="col-desc" className="block text-sm font-medium text-ink">
                Deskripsi (Opsional)
              </label>
              <input
                id="col-desc"
                type="text"
                value={colForm.description}
                onChange={(event) =>
                  setColForm((prev) => ({ ...prev, description: event.target.value }))
                }
                placeholder="Keterangan singkat koleksi"
                className="input-sharp mt-1.5"
                disabled={submittingCol}
              />
            </div>

            <button type="submit" className="btn-primary w-full sm:w-auto" disabled={submittingCol}>
              {submittingCol
                ? 'Menyimpan...'
                : editingColId !== null
                  ? 'Simpan Perubahan Koleksi'
                  : '+ Tambah Koleksi'}
            </button>
          </form>
        </div>

        {loading ? (
          <div className="card-sharp p-6 text-center text-sm text-muted">Memuat koleksi...</div>
        ) : collections.length === 0 ? (
          <div className="card-sharp p-6 text-center text-sm text-muted">
            Belum ada koleksi atau series.
          </div>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {collections.map((col, idx) => {
              const statusMeta = getCollectionStatusMeta(col.status);
              return (
                <article key={col.id} className="card-sharp flex flex-col justify-between p-4">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2 border-b border-line pb-2.5">
                      <div className="min-w-0">
                        <h3 className="truncate font-display text-base font-semibold text-ink">
                          {col.name}
                        </h3>
                        <p className="mt-0.5 truncate font-sans text-xs text-muted">{col.slug}</p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <IconTooltip
                          label="Geser naik"
                          disabled={reorderingCols || idx === 0}
                          onClick={() => void handleMoveCollection(idx, -1)}
                          className="h-9 w-9 min-h-[36px] border border-line bg-white hover:border-ink"
                        >
                          <ArrowUp size={15} strokeWidth={1.5} aria-hidden="true" />
                        </IconTooltip>
                        <IconTooltip
                          label="Geser turun"
                          disabled={reorderingCols || idx === collections.length - 1}
                          onClick={() => void handleMoveCollection(idx, 1)}
                          className="h-9 w-9 min-h-[36px] border border-line bg-white hover:border-ink"
                        >
                          <ArrowDown size={15} strokeWidth={1.5} aria-hidden="true" />
                        </IconTooltip>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                      {!col.isActive ? <ActiveStatusBadge isActive={false} /> : null}
                      <span className="tabular-price text-xs text-muted">
                        {col.activeModelCount ?? 0} model aktif
                      </span>
                    </div>

                    {col.description ? (
                      <p className="line-clamp-2 text-xs text-muted">{col.description}</p>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-line pt-3">
                    <MasterActionButton variant="edit" onClick={() => startEditCollection(col)} />
                    <MasterActionButton
                      variant={col.isActive ? 'deactivate' : 'activate'}
                      loading={busyColId === col.id}
                      onClick={() => void handleToggleCollectionActive(col)}
                    />
                    {!col.isActive ? (
                      <MasterActionButton
                        variant="hardDelete"
                        blockedReason={
                          col.canHardDelete === false
                            ? (col.hardDeleteBlockedReason ??
                              'Koleksi tidak dapat dihapus permanen')
                            : null
                        }
                        onClick={() => setConfirmDeleteCollection(col)}
                      />
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <HardDeleteConfirmModal
        open={Boolean(confirmDeleteCategory)}
        entityLabel="Kategori"
        itemName={confirmDeleteCategory?.name ?? ''}
        hasStorageAssets={Boolean(confirmDeleteCategory?.sizeChartImagePath)}
        loading={hardDeleting}
        onClose={() => setConfirmDeleteCategory(null)}
        onConfirm={() => void handleConfirmHardDeleteCategory()}
      />

      <HardDeleteConfirmModal
        open={Boolean(confirmDeleteCollection)}
        entityLabel="Koleksi"
        itemName={confirmDeleteCollection?.name ?? ''}
        loading={hardDeleting}
        onClose={() => setConfirmDeleteCollection(null)}
        onConfirm={() => void handleConfirmHardDeleteCollection()}
      />

      {/* Modal Atur Koleksi Kategori */}
      <Modal
        open={Boolean(mappingCategory)}
        onClose={() => {
          if (!savingMapping) setMappingCategory(null);
        }}
        title={
          mappingCategory ? `Atur Koleksi Â· ${mappingCategory.name}` : 'Atur Koleksi Kategori'
        }
        description="Pilih koleksi / series yang tersedia untuk kategori ini di form Model dan filter Katalog."
        size="md"
      >
        {allCollections.length === 0 ? (
          <p className="text-sm text-muted">
            Belum ada koleksi. Tambahkan koleksi terlebih dahulu di bawah.
          </p>
        ) : (
          <div className="space-y-3.5">
            {allCollections.length > 5 ? (
              <input
                type="search"
                value={collectionSearch}
                onChange={(event) => setCollectionSearch(event.target.value)}
                placeholder="Cari nama atau slug koleksi..."
                aria-label="Cari koleksi untuk dipetakan"
                className="input-sharp text-xs"
                disabled={savingMapping}
              />
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span className="tabular-price font-medium text-ink">
                {selectedCollectionIds.length} koleksi dipilih
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={savingMapping}
                  onClick={() =>
                    setSelectedCollectionIds(
                      allCollections.filter((c) => c.isActive).map((c) => c.id)
                    )
                  }
                  className="rounded-sm border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-ink transition-colors hover:border-ink disabled:opacity-40"
                >
                  Pilih Semua Aktif
                </button>
                <button
                  type="button"
                  disabled={savingMapping || selectedCollectionIds.length === 0}
                  onClick={() => setSelectedCollectionIds([])}
                  className="rounded-sm border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-muted transition-colors hover:border-ink hover:text-ink disabled:opacity-40"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            {filteredModalCollections.length === 0 ? (
              <p className="rounded-sm border border-line bg-parchment/70 py-6 text-center text-xs text-muted">
                Tidak ada koleksi yang cocok dengan pencarian.
              </p>
            ) : (
              <div className="grid max-h-[50vh] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {filteredModalCollections.map((col) => {
                  const checked = selectedCollectionIds.includes(col.id);
                  const statusMeta = getCollectionStatusMeta(col.status);
                  return (
                    <label
                      key={col.id}
                      className={`flex min-h-touch cursor-pointer items-center justify-between gap-2.5 rounded-sm border px-3 py-2 transition-colors ${
                        checked
                          ? 'border-ink bg-surface'
                          : 'border-line bg-parchment/70 hover:border-ink'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCollectionSelection(col.id)}
                          disabled={savingMapping}
                          className="h-4 w-4 shrink-0 accent-crimson"
                        />
                        <span className="min-w-0">
                          <span className="block truncate text-xs font-semibold text-ink">
                            {col.name}
                            {!col.isActive ? (
                              <span className="ml-1 font-normal text-muted">(Nonaktif)</span>
                            ) : null}
                          </span>
                          <span className="block truncate font-sans text-[10px] text-muted">
                            {col.slug}
                          </span>
                        </span>
                      </span>
                      <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => setMappingCategory(null)}
                disabled={savingMapping}
                className="btn-secondary px-4 py-2 text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleSaveCategoryCollections()}
                disabled={savingMapping}
                className="btn-primary px-5 py-2 text-xs"
              >
                {savingMapping ? 'Menyimpan...' : 'Simpan Pemetaan'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
