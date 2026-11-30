import { MODEL_COLOR_MODE, type ModelColorMode, type ModelColorVariantDto } from '@yng/shared';
import {
  ArrowDown,
  ArrowUp,
  Image as ImageIcon,
  Pencil,
  Plus,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import {
  createModelColorVariant,
  deleteModelColorVariant,
  reorderModelColorVariants,
  updateModelColorVariant,
} from '../../services/adminMasterService';
import { extractApiError } from '../../utils/apiError';
import { Badge } from '../ui/Badge';
import { IconTooltip } from '../ui/IconTooltip';
import { useToast } from '../ui/toastContext';
import CatalogImageField from './CatalogImageField';

export interface DraftModelColorVariant {
  tempId: string;
  name: string;
  hexCode: string;
  imagePath: string | null;
  imageUrl: string | null;
  sortOrder: number;
  isActive: boolean;
}

interface ModelColorVariantsSectionProps {
  modelId: number | null;
  colorMode: ModelColorMode;
  defaultColorName: string;
  defaultColorHex: string;
  allowCustomColor: boolean;
  onChangeMode: (nextMode: ModelColorMode) => void;
  onChangeDefaultColorName: (next: string) => void;
  onChangeDefaultColorHex: (next: string) => void;
  onChangeAllowCustomColor: (next: boolean) => void;
  variants: ModelColorVariantDto[];
  draftVariants: DraftModelColorVariant[];
  onVariantsUpdated: (nextVariants: ModelColorVariantDto[]) => void;
  onDraftVariantsChange: (nextDrafts: DraftModelColorVariant[]) => void;
  disabled?: boolean;
}

interface VariantEditorState {
  mode: 'create' | 'edit';
  targetId: string | null;
  name: string;
  hexCode: string;
  imagePath: string | null;
  imageUrl: string | null;
}

const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;

const EMPTY_EDITOR: VariantEditorState = {
  mode: 'create',
  targetId: null,
  name: '',
  hexCode: '#111111',
  imagePath: null,
  imageUrl: null,
};

const MODE_OPTIONS: ReadonlyArray<{
  value: ModelColorMode;
  title: string;
  subtitle: string;
}> = [
  {
    value: MODEL_COLOR_MODE.FIXED,
    title: '1 Warna (Sesuai Foto)',
    subtitle: 'Artikel grafis atau rilisan dengan 1 warna bawaan.',
  },
  {
    value: MODEL_COLOR_MODE.VARIANTS,
    title: 'Multi-Varian Warna',
    subtitle: 'Daftar warna + foto produk berbeda per warna.',
  },
  {
    value: MODEL_COLOR_MODE.FABRIC_PRESET,
    title: 'Warna Master Bahan',
    subtitle: 'Mengikuti preset warna di tab Bahan & Warna.',
  },
];

export default function ModelColorVariantsSection({
  modelId,
  colorMode,
  defaultColorName,
  defaultColorHex,
  allowCustomColor,
  onChangeMode,
  onChangeDefaultColorName,
  onChangeDefaultColorHex,
  onChangeAllowCustomColor,
  variants,
  draftVariants,
  onVariantsUpdated,
  onDraftVariantsChange,
  disabled = false,
}: ModelColorVariantsSectionProps) {
  const { toast } = useToast();
  const [editor, setEditor] = useState<VariantEditorState | null>(null);
  const [savingVariant, setSavingVariant] = useState(false);
  const [busyVariantId, setBusyVariantId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const isCreateMode = modelId === null;
  const activeHexInput = HEX_COLOR_REGEX.test(defaultColorHex.trim())
    ? defaultColorHex.trim().toUpperCase()
    : '#111111';

  const displayedList: Array<{
    id: string;
    name: string;
    hexCode: string;
    imagePath: string | null;
    imageUrl: string | null;
    sortOrder: number;
    isActive: boolean;
  }> = isCreateMode
    ? draftVariants.map((item) => ({
        id: item.tempId,
        name: item.name,
        hexCode: item.hexCode,
        imagePath: item.imagePath,
        imageUrl: item.imageUrl,
        sortOrder: item.sortOrder,
        isActive: item.isActive,
      }))
    : variants;

  function openAddEditor() {
    setConfirmDeleteId(null);
    setEditor({ ...EMPTY_EDITOR });
  }

  function openEditEditor(item: (typeof displayedList)[number]) {
    setConfirmDeleteId(null);
    setEditor({
      mode: 'edit',
      targetId: item.id,
      name: item.name,
      hexCode: item.hexCode,
      imagePath: item.imagePath,
      imageUrl: item.imageUrl,
    });
  }

  async function handleSaveEditor() {
    if (!editor) return;
    const trimmedName = editor.name.trim();
    const normalizedHex = editor.hexCode.trim().toUpperCase();

    if (trimmedName.length < 1 || trimmedName.length > 50) {
      toast('Nama varian warna wajib diisi (1–50 karakter).', 'err');
      return;
    }
    if (!HEX_COLOR_REGEX.test(normalizedHex)) {
      toast('Kode warna hex varian harus berformat #RRGGBB.', 'err');
      return;
    }

    const hasDuplicate = displayedList.some(
      (item) =>
        item.id !== editor.targetId && item.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (hasDuplicate) {
      toast(`Nama varian warna "${trimmedName}" sudah ada pada model ini.`, 'err');
      return;
    }

    if (isCreateMode) {
      if (editor.mode === 'create') {
        const nextOrder =
          draftVariants.length > 0 ? Math.max(...draftVariants.map((v) => v.sortOrder)) + 1 : 0;
        onDraftVariantsChange([
          ...draftVariants,
          {
            tempId: crypto.randomUUID(),
            name: trimmedName,
            hexCode: normalizedHex,
            imagePath: editor.imagePath,
            imageUrl: editor.imageUrl,
            sortOrder: nextOrder,
            isActive: true,
          },
        ]);
      } else if (editor.targetId) {
        onDraftVariantsChange(
          draftVariants.map((item) =>
            item.tempId === editor.targetId
              ? {
                  ...item,
                  name: trimmedName,
                  hexCode: normalizedHex,
                  imagePath: editor.imagePath,
                  imageUrl: editor.imageUrl,
                }
              : item
          )
        );
      }
      setEditor(null);
      return;
    }

    setSavingVariant(true);
    try {
      if (editor.mode === 'create') {
        const nextOrder =
          variants.length > 0 ? Math.max(...variants.map((v) => v.sortOrder)) + 1 : 0;
        const created = await createModelColorVariant(modelId, {
          name: trimmedName,
          hexCode: normalizedHex,
          imagePath: editor.imagePath,
          sortOrder: nextOrder,
          isActive: true,
        });
        onVariantsUpdated([...variants, created]);
        toast(`Varian warna "${created.name}" ditambahkan.`, 'ok');
      } else if (editor.targetId) {
        const updated = await updateModelColorVariant(modelId, editor.targetId, {
          name: trimmedName,
          hexCode: normalizedHex,
          imagePath: editor.imagePath,
        });
        onVariantsUpdated(variants.map((item) => (item.id === updated.id ? updated : item)));
        toast(`Varian warna "${updated.name}" diperbarui.`, 'ok');
      }
      setEditor(null);
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan varian warna.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setSavingVariant(false);
    }
  }

  async function handleToggleActiveVariant(item: (typeof displayedList)[number]) {
    if (isCreateMode) {
      onDraftVariantsChange(
        draftVariants.map((draft) =>
          draft.tempId === item.id ? { ...draft, isActive: !draft.isActive } : draft
        )
      );
      return;
    }

    setBusyVariantId(item.id);
    try {
      const updated = await updateModelColorVariant(modelId, item.id, {
        isActive: !item.isActive,
      });
      onVariantsUpdated(variants.map((v) => (v.id === updated.id ? updated : v)));
      toast(
        updated.isActive
          ? `Varian "${updated.name}" diaktifkan.`
          : `Varian "${updated.name}" dinonaktifkan.`,
        'ok'
      );
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal mengubah status varian warna.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setBusyVariantId(null);
    }
  }

  async function handleDeleteVariant(variantId: string) {
    if (isCreateMode) {
      onDraftVariantsChange(draftVariants.filter((item) => item.tempId !== variantId));
      setConfirmDeleteId(null);
      if (editor?.targetId === variantId) setEditor(null);
      return;
    }

    setBusyVariantId(variantId);
    try {
      const deleted = await deleteModelColorVariant(modelId, variantId);
      onVariantsUpdated(variants.filter((v) => v.id !== variantId));
      setConfirmDeleteId(null);
      if (editor?.targetId === variantId) setEditor(null);
      toast(`Varian warna "${deleted.name}" dihapus.`, 'ok');
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menghapus varian warna.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setBusyVariantId(null);
    }
  }

  async function handleMoveVariant(index: number, delta: -1 | 1) {
    const targetIndex = index + delta;
    if (targetIndex < 0 || targetIndex >= displayedList.length) return;

    if (isCreateMode) {
      const next = [...draftVariants];
      const [moved] = next.splice(index, 1);
      if (!moved) return;
      next.splice(targetIndex, 0, moved);
      onDraftVariantsChange(next.map((item, idx) => ({ ...item, sortOrder: idx })));
      return;
    }

    const next = [...variants];
    const [moved] = next.splice(index, 1);
    if (!moved) return;
    next.splice(targetIndex, 0, moved);
    const normalized = next.map((item, idx) => ({ ...item, sortOrder: idx }));
    onVariantsUpdated(normalized);

    setBusyVariantId(moved.id);
    try {
      const synced = await reorderModelColorVariants(modelId, {
        items: normalized.map((item) => ({ id: item.id, sortOrder: item.sortOrder })),
      });
      onVariantsUpdated(synced);
    } catch (err: unknown) {
      onVariantsUpdated(variants);
      const parsed = extractApiError(err, 'Gagal mengubah urutan varian warna.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setBusyVariantId(null);
    }
  }

  return (
    <section
      aria-labelledby="model-color-mode-heading"
      className="space-y-4 rounded-sm border border-line bg-[#FAFAFA] p-4"
    >
      <div className="space-y-0.5">
        <h3 id="model-color-mode-heading" className="font-display text-sm font-semibold text-ink">
          Mode &amp; Varian Warna
        </h3>
        <p className="text-xs text-muted">
          Tentukan cara pelanggan memilih warna untuk model pakaian ini.
        </p>
      </div>

      {/* Pemilih 3 Mode */}
      <div className="grid gap-2">
        {MODE_OPTIONS.map((option) => {
          const isSelected = colorMode === option.value;
          return (
            <button
              key={option.value}
              type="button"
              disabled={disabled || savingVariant}
              onClick={() => onChangeMode(option.value)}
              aria-pressed={isSelected}
              className={`flex items-start justify-between gap-3 rounded-sm border px-3.5 py-2.5 text-left transition-colors ${
                isSelected
                  ? 'border-ink bg-white ring-1 ring-ink'
                  : 'border-line bg-white/70 hover:border-ink'
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">{option.title}</p>
                <p className="mt-0.5 text-[11px] text-muted">{option.subtitle}</p>
              </div>
              <span
                aria-hidden="true"
                className={`mt-1 h-3.5 w-3.5 shrink-0 rounded-full border ${
                  isSelected ? 'border-4 border-ink bg-white' : 'border-line-strong bg-white'
                }`}
              />
            </button>
          );
        })}
      </div>

      {/* Konfigurasi Mode 1 Warna (FIXED) */}
      {colorMode === MODEL_COLOR_MODE.FIXED ? (
        <div className="space-y-3 rounded-sm border border-line bg-white p-3.5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="model-default-color-name"
                className="block text-xs font-medium text-ink"
              >
                Nama Warna Bawaan (Opsional)
              </label>
              <input
                id="model-default-color-name"
                type="text"
                maxLength={50}
                value={defaultColorName}
                onChange={(event) => onChangeDefaultColorName(event.target.value)}
                placeholder="Contoh: Light Grey / Navy"
                className="input-sharp mt-1"
                disabled={disabled}
              />
            </div>

            <div>
              <label
                htmlFor="model-default-color-hex"
                className="block text-xs font-medium text-ink"
              >
                Kode Hex (Opsional)
              </label>
              <div className="mt-1 flex items-center gap-2">
                <input
                  type="color"
                  aria-label="Pilih warna hex bawaan"
                  value={activeHexInput}
                  onChange={(event) => onChangeDefaultColorHex(event.target.value.toUpperCase())}
                  className="h-10 w-10 shrink-0 cursor-pointer rounded-sm border border-line bg-white p-0.5"
                  disabled={disabled}
                />
                <input
                  id="model-default-color-hex"
                  type="text"
                  maxLength={7}
                  value={defaultColorHex}
                  onChange={(event) => onChangeDefaultColorHex(event.target.value.toUpperCase())}
                  placeholder="#D4D4D4"
                  className="input-sharp min-w-0 flex-1 font-mono uppercase"
                  disabled={disabled}
                />
                {defaultColorHex.trim() ? (
                  <IconTooltip
                    label="Kosongkan hex"
                    onClick={() => onChangeDefaultColorHex('')}
                    disabled={disabled}
                    className="h-10 w-10 min-h-[40px] shrink-0 border border-line bg-white text-muted hover:border-ink hover:text-ink"
                  >
                    <X size={14} strokeWidth={1.5} aria-hidden="true" />
                  </IconTooltip>
                ) : null}
              </div>
            </div>
          </div>

          <label className="flex min-h-touch cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={allowCustomColor}
              onChange={(event) => onChangeAllowCustomColor(event.target.checked)}
              className="h-4 w-4 accent-ink"
              disabled={disabled}
            />
            <span>Izinkan request warna custom via WhatsApp</span>
          </label>
        </div>
      ) : null}

      {/* Konfigurasi Mode Multi-Varian Warna (VARIANTS) */}
      {colorMode === MODEL_COLOR_MODE.VARIANTS ? (
        <div className="space-y-3 rounded-sm border border-line bg-white p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-ink">
                Daftar Varian Warna (<span className="tabular-price">{displayedList.length}</span>)
              </p>
              {isCreateMode ? (
                <p className="mt-0.5 text-[11px] text-muted">
                  Varian warna di bawah akan ikut tersimpan otomatis setelah model dibuat.
                </p>
              ) : null}
            </div>

            {!editor ? (
              <button
                type="button"
                onClick={openAddEditor}
                disabled={disabled || savingVariant}
                className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
              >
                <Plus size={14} strokeWidth={1.5} aria-hidden="true" />
                <span>Tambah Varian Warna</span>
              </button>
            ) : null}
          </div>

          {/* Form Tambah / Edit Varian Inline */}
          {editor ? (
            <div className="space-y-3 rounded-sm border border-ink bg-[#FAFAFA] p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-ink">
                  {editor.mode === 'create' ? 'Varian Warna Baru' : 'Edit Varian Warna'}
                </p>
                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  disabled={savingVariant}
                  aria-label="Tutup form varian warna"
                  className="inline-flex h-7 w-7 items-center justify-center rounded-sm text-muted hover:bg-white hover:text-ink"
                >
                  <X size={15} strokeWidth={1.5} aria-hidden="true" />
                </button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="variant-name" className="block text-xs font-medium text-ink">
                    Nama Warna *
                  </label>
                  <input
                    id="variant-name"
                    type="text"
                    maxLength={50}
                    value={editor.name}
                    onChange={(event) =>
                      setEditor((prev) => (prev ? { ...prev, name: event.target.value } : prev))
                    }
                    placeholder="Contoh: Jet Black"
                    className="input-sharp mt-1"
                    disabled={savingVariant}
                  />
                </div>

                <div>
                  <label htmlFor="variant-hex" className="block text-xs font-medium text-ink">
                    Kode Hex *
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      aria-label="Pemilih warna hex varian"
                      value={
                        HEX_COLOR_REGEX.test(editor.hexCode.trim())
                          ? editor.hexCode.trim().toUpperCase()
                          : '#111111'
                      }
                      onChange={(event) =>
                        setEditor((prev) =>
                          prev ? { ...prev, hexCode: event.target.value.toUpperCase() } : prev
                        )
                      }
                      className="h-10 w-10 shrink-0 cursor-pointer rounded-sm border border-line bg-white p-0.5"
                      disabled={savingVariant}
                    />
                    <input
                      id="variant-hex"
                      type="text"
                      maxLength={7}
                      value={editor.hexCode}
                      onChange={(event) =>
                        setEditor((prev) =>
                          prev ? { ...prev, hexCode: event.target.value.toUpperCase() } : prev
                        )
                      }
                      placeholder="#111111"
                      className="input-sharp min-w-0 flex-1 font-mono uppercase"
                      disabled={savingVariant}
                    />
                  </div>
                </div>
              </div>

              <CatalogImageField
                id="variant-image-upload"
                label="Foto Produk Khusus Warna Ini (Opsional)"
                folder="model-variants"
                pathValue={editor.imagePath}
                existingUrl={editor.imageUrl}
                onChange={(nextPath, nextUrl) =>
                  setEditor((prev) =>
                    prev ? { ...prev, imagePath: nextPath, imageUrl: nextUrl } : prev
                  )
                }
                disabled={savingVariant}
                helperText="Bila kosong, halaman Custom Lab akan menampilkan foto utama model."
              />

              <div className="flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditor(null)}
                  disabled={savingVariant}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveEditor()}
                  disabled={savingVariant}
                  className="btn-primary px-4 py-1.5 text-xs"
                >
                  {savingVariant
                    ? 'Menyimpan...'
                    : editor.mode === 'create'
                      ? 'Tambahkan Varian'
                      : 'Simpan Varian'}
                </button>
              </div>
            </div>
          ) : null}

          {/* Daftar Varian Warna */}
          {displayedList.length === 0 ? (
            <p className="rounded-sm border border-dashed border-line-strong bg-[#FAFAFA] px-3.5 py-4 text-center text-xs text-muted">
              Belum ada varian warna. Klik &ldquo;+ Tambah Varian Warna&rdquo; untuk menyusun
              pilihan warna &amp; foto produknya.
            </p>
          ) : (
            <ul className="divide-y divide-line rounded-sm border border-line">
              {displayedList.map((item, idx) => {
                const isBusy = busyVariantId === item.id;
                const confirmingDelete = confirmDeleteId === item.id;

                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2.5">
                      <div className="flex h-11 w-9 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-line bg-[#FAFAFA]">
                        {item.imageUrl && !item.imageUrl.startsWith('blob:') ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="h-full w-full object-cover"
                          />
                        ) : item.imagePath ? (
                          <span title="Foto siap disimpan" className="text-ink">
                            <ImageIcon
                              size={14}
                              strokeWidth={1.5}
                              aria-label="Foto siap disimpan"
                            />
                          </span>
                        ) : (
                          <span className="text-[10px] text-muted">—</span>
                        )}
                      </div>

                      <span
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 rounded-full border border-neutral-300"
                        style={{ backgroundColor: item.hexCode }}
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-xs font-semibold text-ink">
                            {item.name}
                          </span>
                          {!item.isActive ? <Badge variant="neutral">Nonaktif</Badge> : null}
                        </div>
                        <p className="font-mono text-[11px] text-muted">{item.hexCode}</p>
                      </div>
                    </div>

                    {confirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleDeleteVariant(item.id)}
                          disabled={isBusy}
                          className="rounded-sm border border-status-err bg-status-err px-2.5 py-1 text-[11px] font-semibold text-white"
                        >
                          {isBusy ? 'Hapus...' : 'Yakin Hapus'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          disabled={isBusy}
                          className="rounded-sm border border-line bg-white px-2.5 py-1 text-[11px] font-medium text-ink"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-1">
                        <IconTooltip
                          label="Geser naik"
                          disabled={idx === 0 || isBusy || disabled}
                          onClick={() => void handleMoveVariant(idx, -1)}
                          className="h-8 w-8 min-h-[32px] border border-line bg-white hover:border-ink"
                        >
                          <ArrowUp size={13} strokeWidth={1.5} aria-hidden="true" />
                        </IconTooltip>
                        <IconTooltip
                          label="Geser turun"
                          disabled={idx === displayedList.length - 1 || isBusy || disabled}
                          onClick={() => void handleMoveVariant(idx, 1)}
                          className="h-8 w-8 min-h-[32px] border border-line bg-white hover:border-ink"
                        >
                          <ArrowDown size={13} strokeWidth={1.5} aria-hidden="true" />
                        </IconTooltip>
                        <IconTooltip
                          label={`Edit ${item.name}`}
                          disabled={isBusy || disabled}
                          onClick={() => openEditEditor(item)}
                          className="h-8 w-8 min-h-[32px] border border-line bg-white hover:border-ink"
                        >
                          <Pencil size={13} strokeWidth={1.5} aria-hidden="true" />
                        </IconTooltip>
                        <IconTooltip
                          label={
                            item.isActive ? `Nonaktifkan ${item.name}` : `Aktifkan ${item.name}`
                          }
                          disabled={isBusy || disabled}
                          onClick={() => void handleToggleActiveVariant(item)}
                          className={`h-8 w-8 min-h-[32px] border bg-white ${
                            item.isActive
                              ? 'border-line text-muted hover:border-ink hover:text-ink'
                              : 'border-line text-status-ok hover:border-status-ok'
                          }`}
                        >
                          <Power size={13} strokeWidth={1.5} aria-hidden="true" />
                        </IconTooltip>
                        <IconTooltip
                          label={`Hapus ${item.name}`}
                          disabled={isBusy || disabled}
                          onClick={() => setConfirmDeleteId(item.id)}
                          className="h-8 w-8 min-h-[32px] border border-line bg-white text-muted hover:border-status-err hover:text-status-err"
                        >
                          <Trash2 size={13} strokeWidth={1.5} aria-hidden="true" />
                        </IconTooltip>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <label className="flex min-h-touch cursor-pointer items-center gap-2.5 border-t border-line pt-2.5 text-xs font-medium text-ink">
            <input
              type="checkbox"
              checked={allowCustomColor}
              onChange={(event) => onChangeAllowCustomColor(event.target.checked)}
              className="h-4 w-4 accent-ink"
              disabled={disabled}
            />
            <span>Izinkan request warna custom via WhatsApp</span>
          </label>
        </div>
      ) : null}

      {/* Info Mode Warna Master Bahan */}
      {colorMode === MODEL_COLOR_MODE.FABRIC_PRESET ? (
        <p className="rounded-sm border border-line bg-white px-3.5 py-2.5 text-xs leading-relaxed text-muted">
          Pelanggan akan memilih preset warna sesuai daftar warna pada bahan yang dikelola di tab{' '}
          <span className="font-semibold text-ink">Bahan &amp; Warna</span> (termasuk opsi request
          warna custom).
        </p>
      ) : null}
    </section>
  );
}
