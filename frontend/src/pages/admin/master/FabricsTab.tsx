import type { FabricColorDto, FabricDto } from '@yng/shared';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ActiveStatusBadge } from '../../../components/admin/AdminFeedbackBanner';
import CatalogImageField from '../../../components/admin/CatalogImageField';
import { HardDeleteConfirmModal } from '../../../components/admin/HardDeleteConfirmModal';
import { MasterActionButton } from '../../../components/admin/MasterActionButton';
import { useToast } from '../../../components/ui/toastContext';
import {
  createFabric,
  createFabricColor,
  deactivateFabric,
  deactivateFabricColor,
  hardDeleteFabric,
  hardDeleteFabricColor,
  listFabricColors,
  listFabrics,
  updateFabric,
  updateFabricColor,
} from '../../../services/adminMasterService';
import { extractApiError } from '../../../utils/apiError';
import { formatRupiah } from '../../../utils/formatRupiah';

interface FabricsTabProps {
  includeInactive: boolean;
}

interface FabricFormState {
  code: string;
  name: string;
  additionalPrice: string;
  gsmWeight: string;
  thicknessLevel: string;
  comfortLevel: string;
  sortOrder: string;
  description: string;
  imagePath: string | null;
  imageUrl: string | null;
  macroImagePath: string | null;
  macroImageUrl: string | null;
}

interface ColorFormState {
  colorName: string;
  colorHex: string;
  sortOrder: string;
}

const INITIAL_FABRIC_FORM: FabricFormState = {
  code: '',
  name: '',
  additionalPrice: '0',
  gsmWeight: '',
  thicknessLevel: '3',
  comfortLevel: '',
  sortOrder: '0',
  description: '',
  imagePath: null,
  imageUrl: null,
  macroImagePath: null,
  macroImageUrl: null,
};

const INITIAL_COLOR_FORM: ColorFormState = {
  colorName: '',
  colorHex: '#09090B',
  sortOrder: '0',
};

function parseNonNegativeInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(num) ? num : null;
}

export default function FabricsTab({ includeInactive }: FabricsTabProps) {
  const { toast } = useToast();
  const [fabrics, setFabrics] = useState<FabricDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyFabricId, setBusyFabricId] = useState<number | null>(null);

  const [editingFabricId, setEditingFabricId] = useState<number | null>(null);
  const [form, setForm] = useState<FabricFormState>(INITIAL_FABRIC_FORM);

  // Panel Preset Warna per Bahan
  const [activeColorFabric, setActiveColorFabric] = useState<FabricDto | null>(null);
  const [colors, setColors] = useState<FabricColorDto[]>([]);
  const [loadingColors, setLoadingColors] = useState(false);
  const [editingColorId, setEditingColorId] = useState<number | null>(null);
  const [colorForm, setColorForm] = useState<ColorFormState>(INITIAL_COLOR_FORM);
  const [submittingColor, setSubmittingColor] = useState(false);
  const [busyColorId, setBusyColorId] = useState<number | null>(null);

  const [confirmDeleteFabric, setConfirmDeleteFabric] = useState<FabricDto | null>(null);
  const [confirmDeleteColor, setConfirmDeleteColor] = useState<FabricColorDto | null>(null);
  const [hardDeleting, setHardDeleting] = useState(false);

  const loadFabrics = useCallback(async () => {
    setLoading(true);
    try {
      const data = await listFabrics(includeInactive);
      setFabrics(data);
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal memuat daftar bahan pakaian.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setLoading(false);
    }
  }, [includeInactive, toast]);

  const loadColorsForFabric = useCallback(
    async (fabricId: number) => {
      setLoadingColors(true);
      try {
        const list = await listFabricColors(fabricId, includeInactive);
        setColors(list);
      } catch (err: unknown) {
        const parsed = extractApiError(err, 'Gagal memuat preset warna bahan.');
        toast(parsed.message, 'err', { details: parsed.details });
      } finally {
        setLoadingColors(false);
      }
    },
    [includeInactive, toast]
  );

  useEffect(() => {
    void loadFabrics();
  }, [loadFabrics]);

  useEffect(() => {
    if (activeColorFabric) {
      void loadColorsForFabric(activeColorFabric.id);
    }
  }, [activeColorFabric, loadColorsForFabric]);

  function resetFabricForm() {
    setEditingFabricId(null);
    setForm(INITIAL_FABRIC_FORM);
  }

  function startEditFabric(fabric: FabricDto) {
    setEditingFabricId(fabric.id);
    setForm({
      code: fabric.code,
      name: fabric.name,
      additionalPrice: String(fabric.additionalPrice),
      gsmWeight: fabric.gsmWeight !== null ? String(fabric.gsmWeight) : '',
      thicknessLevel: String(fabric.thicknessLevel),
      comfortLevel: fabric.comfortLevel !== null ? String(fabric.comfortLevel) : '',
      sortOrder: String(fabric.sortOrder),
      description: fabric.description ?? '',
      imagePath: fabric.imagePath,
      imageUrl: fabric.imageUrl,
      macroImagePath: fabric.macroImagePath,
      macroImageUrl: fabric.macroImageUrl,
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openColorPanel(fabric: FabricDto) {
    setActiveColorFabric(fabric);
    setEditingColorId(null);
    setColorForm(INITIAL_COLOR_FORM);
  }

  async function handleFabricSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const code = form.code.trim().toUpperCase();
    const name = form.name.trim();
    const additionalPrice = parseNonNegativeInt(form.additionalPrice);
    const sortOrder = parseNonNegativeInt(form.sortOrder);
    const thicknessLevel = parseNonNegativeInt(form.thicknessLevel);

    if (!/^[A-Za-z0-9_-]{2,50}$/.test(code)) {
      toast('Kode bahan harus 2â€“50 karakter (huruf, angka, _ atau -).', 'err');
      return;
    }

    if (name.length < 2) {
      toast('Nama bahan minimal 2 karakter.', 'err');
      return;
    }

    if (additionalPrice === null) {
      toast('Tambahan harga harus bilangan bulat rupiah (>= 0).', 'err');
      return;
    }

    if (sortOrder === null) {
      toast('Urutan harus bilangan bulat (>= 0).', 'err');
      return;
    }

    if (thicknessLevel === null || thicknessLevel < 1 || thicknessLevel > 5) {
      toast('Tingkat ketebalan harus di antara 1 sampai 5.', 'err');
      return;
    }

    let gsmWeight: number | null = null;
    if (form.gsmWeight.trim() !== '') {
      const parsedGsm = parseNonNegativeInt(form.gsmWeight);
      if (parsedGsm === null || parsedGsm < 50 || parsedGsm > 1000) {
        toast('Berat GSM harus di antara 50 sampai 1000.', 'err');
        return;
      }
      gsmWeight = parsedGsm;
    }

    let comfortLevel: number | null = null;
    if (form.comfortLevel.trim() !== '') {
      const parsedComfort = parseNonNegativeInt(form.comfortLevel);
      if (parsedComfort === null || parsedComfort < 1 || parsedComfort > 5) {
        toast('Tingkat kenyamanan harus di antara 1 sampai 5.', 'err');
        return;
      }
      comfortLevel = parsedComfort;
    }

    setSubmitting(true);
    try {
      const payload = {
        code,
        name,
        additionalPrice,
        gsmWeight,
        thicknessLevel,
        comfortLevel,
        sortOrder,
        description: form.description.trim() || null,
        imagePath: form.imagePath,
        macroImagePath: form.macroImagePath,
      };

      if (editingFabricId !== null) {
        const updated = await updateFabric(editingFabricId, payload);
        toast(`Bahan "${updated.name}" berhasil diperbarui.`, 'ok');
      } else {
        const created = await createFabric(payload);
        toast(`Bahan "${created.name}" berhasil dibuat.`, 'ok');
      }

      resetFabricForm();
      await loadFabrics();
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan data bahan.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleFabricActive(fabric: FabricDto) {
    setBusyFabricId(fabric.id);
    try {
      if (fabric.isActive) {
        await deactivateFabric(fabric.id);
        toast(`Bahan "${fabric.name}" dinonaktifkan.`, 'ok');
      } else {
        await updateFabric(fabric.id, { isActive: true });
        toast(`Bahan "${fabric.name}" diaktifkan kembali.`, 'ok');
      }
      await loadFabrics();
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal mengubah status bahan.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setBusyFabricId(null);
    }
  }

  async function handleColorSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!activeColorFabric) return;

    const colorName = colorForm.colorName.trim();
    const colorHex = colorForm.colorHex.trim().toUpperCase();
    const sortOrder = parseNonNegativeInt(colorForm.sortOrder);

    if (!colorName) {
      toast('Nama warna wajib diisi.', 'err');
      return;
    }

    if (!/^#[0-9A-F]{6}$/.test(colorHex)) {
      toast('Kode hex warna harus berformat #RRGGBB.', 'err');
      return;
    }

    if (sortOrder === null) {
      toast('Urutan warna harus bilangan bulat (>= 0).', 'err');
      return;
    }

    setSubmittingColor(true);
    try {
      if (editingColorId !== null) {
        await updateFabricColor(activeColorFabric.id, editingColorId, {
          colorName,
          colorHex,
          sortOrder,
        });
        toast(`Warna "${colorName}" diperbarui.`, 'ok');
      } else {
        await createFabricColor(activeColorFabric.id, { colorName, colorHex, sortOrder });
        toast(`Warna "${colorName}" ditambahkan.`, 'ok');
      }
      setEditingColorId(null);
      setColorForm(INITIAL_COLOR_FORM);
      await Promise.all([loadColorsForFabric(activeColorFabric.id), loadFabrics()]);
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan preset warna.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setSubmittingColor(false);
    }
  }

  async function handleToggleColorActive(color: FabricColorDto) {
    if (!activeColorFabric) return;
    setBusyColorId(color.id);
    try {
      if (color.isActive) {
        await deactivateFabricColor(activeColorFabric.id, color.id);
        toast(`Warna "${color.colorName}" dinonaktifkan.`, 'ok');
      } else {
        await updateFabricColor(activeColorFabric.id, color.id, { isActive: true });
        toast(`Warna "${color.colorName}" diaktifkan kembali.`, 'ok');
      }
      await Promise.all([loadColorsForFabric(activeColorFabric.id), loadFabrics()]);
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal mengubah status warna.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setBusyColorId(null);
    }
  }

  async function handleConfirmHardDeleteFabric() {
    if (!confirmDeleteFabric) return;
    const target = confirmDeleteFabric;
    setHardDeleting(true);
    try {
      await hardDeleteFabric(target.id);
      setConfirmDeleteFabric(null);
      if (editingFabricId === target.id) {
        resetFabricForm();
      }
      if (activeColorFabric?.id === target.id) {
        setActiveColorFabric(null);
      }
      await loadFabrics();
      toast(`Bahan "${target.name}" dihapus permanen.`, 'ok');
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menghapus bahan secara permanen.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setHardDeleting(false);
    }
  }

  async function handleConfirmHardDeleteColor() {
    if (!confirmDeleteColor || !activeColorFabric) return;
    const target = confirmDeleteColor;
    setHardDeleting(true);
    try {
      await hardDeleteFabricColor(activeColorFabric.id, target.id);
      setConfirmDeleteColor(null);
      if (editingColorId === target.id) {
        setEditingColorId(null);
        setColorForm(INITIAL_COLOR_FORM);
      }
      await Promise.all([loadColorsForFabric(activeColorFabric.id), loadFabrics()]);
      toast(`Warna "${target.colorName}" dihapus permanen.`, 'ok');
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menghapus warna bahan secara permanen.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setHardDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="card-sharp p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            {editingFabricId !== null ? 'Edit Bahan Pakaian' : 'Tambah Bahan Pakaian'}
          </h2>
          {editingFabricId !== null ? (
            <button type="button" onClick={resetFabricForm} className="btn-secondary px-4 py-2">
              Batal Edit
            </button>
          ) : null}
        </div>

        <form
          onSubmit={(event) => void handleFabricSubmit(event)}
          className="mt-4 space-y-4"
          noValidate
        >
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="fabric-code" className="block text-sm font-medium text-ink">
                Kode Bahan
              </label>
              <input
                id="fabric-code"
                type="text"
                value={form.code}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, code: event.target.value.toUpperCase() }))
                }
                placeholder="CC30S"
                className="input-sharp mt-1.5 font-sans uppercase"
                disabled={submitting}
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="fabric-name" className="block text-sm font-medium text-ink">
                Nama Bahan
              </label>
              <input
                id="fabric-name"
                type="text"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="Cotton Combed 30s"
                className="input-sharp mt-1.5"
                disabled={submitting}
              />
            </div>

            <div>
              <label htmlFor="fabric-price" className="block text-sm font-medium text-ink">
                Tambahan Harga (Rp)
              </label>
              <input
                id="fabric-price"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={form.additionalPrice}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, additionalPrice: event.target.value }))
                }
                className="input-sharp tabular-price mt-1.5"
                disabled={submitting}
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="fabric-gsm" className="block text-sm font-medium text-ink">
                Berat GSM (Opsional)
              </label>
              <input
                id="fabric-gsm"
                type="number"
                inputMode="numeric"
                min={50}
                max={1000}
                step={1}
                value={form.gsmWeight}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, gsmWeight: event.target.value }))
                }
                placeholder="150"
                className="input-sharp tabular-price mt-1.5"
                disabled={submitting}
              />
            </div>

            <div>
              <label htmlFor="fabric-thickness" className="block text-sm font-medium text-ink">
                Ketebalan (1â€“5)
              </label>
              <select
                id="fabric-thickness"
                value={form.thicknessLevel}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, thicknessLevel: event.target.value }))
                }
                className="input-sharp mt-1.5"
                disabled={submitting}
              >
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <option key={lvl} value={String(lvl)}>
                    {lvl} / 5
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fabric-comfort" className="block text-sm font-medium text-ink">
                Kenyamanan (1â€“5)
              </label>
              <select
                id="fabric-comfort"
                value={form.comfortLevel}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, comfortLevel: event.target.value }))
                }
                className="input-sharp mt-1.5"
                disabled={submitting}
              >
                <option value="">Kosongkan</option>
                {[1, 2, 3, 4, 5].map((lvl) => (
                  <option key={lvl} value={String(lvl)}>
                    {lvl} / 5
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="fabric-sort" className="block text-sm font-medium text-ink">
                Urutan Tampil
              </label>
              <input
                id="fabric-sort"
                type="number"
                inputMode="numeric"
                min={0}
                step={1}
                value={form.sortOrder}
                onChange={(event) =>
                  setForm((prev) => ({ ...prev, sortOrder: event.target.value }))
                }
                className="input-sharp tabular-price mt-1.5"
                disabled={submitting}
              />
            </div>
          </div>

          <div>
            <label htmlFor="fabric-description" className="block text-sm font-medium text-ink">
              Deskripsi Bahan (Opsional)
            </label>
            <input
              id="fabric-description"
              type="text"
              value={form.description}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, description: event.target.value }))
              }
              placeholder="Karakteristik serat, adem, cocok untuk sablon DTF/plastisol"
              className="input-sharp mt-1.5"
              disabled={submitting}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <CatalogImageField
              id="fabric-image-upload"
              label="Foto Bahan"
              folder="fabrics"
              pathValue={form.imagePath}
              existingUrl={form.imageUrl}
              onChange={(nextPath, nextUrl) =>
                setForm((prev) => ({ ...prev, imagePath: nextPath, imageUrl: nextUrl }))
              }
              disabled={submitting}
            />

            <CatalogImageField
              id="fabric-macro-upload"
              label="Foto Detail Serat"
              folder="fabrics"
              pathValue={form.macroImagePath}
              existingUrl={form.macroImageUrl}
              onChange={(nextPath, nextUrl) =>
                setForm((prev) => ({ ...prev, macroImagePath: nextPath, macroImageUrl: nextUrl }))
              }
              disabled={submitting}
            />
          </div>

          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={submitting}>
            {submitting
              ? 'Menyimpan...'
              : editingFabricId !== null
                ? 'Simpan Perubahan Bahan'
                : 'Tambah Bahan'}
          </button>
        </form>
      </section>

      {activeColorFabric ? (
        <section className="card-sharp border-ink p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div>
              <p className="eyebrow">
                Preset Warna Stok Â· <span className="font-sans">{activeColorFabric.code}</span>
              </p>
              <h3 className="font-display text-base font-semibold text-ink">
                Kelola Warna: {activeColorFabric.name}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setActiveColorFabric(null)}
              className="btn-secondary px-4 py-2"
            >
              Tutup Panel Warna
            </button>
          </div>

          <form
            onSubmit={(event) => void handleColorSubmit(event)}
            className="mt-4 grid gap-3 border-b border-line pb-4 sm:grid-cols-12 sm:items-end"
            noValidate
          >
            <div className="sm:col-span-4">
              <label htmlFor="color-name" className="block text-sm font-medium text-ink">
                Nama Warna
              </label>
              <input
                id="color-name"
                type="text"
                value={colorForm.colorName}
                onChange={(event) =>
                  setColorForm((prev) => ({ ...prev, colorName: event.target.value }))
                }
                placeholder="Hitam Jet"
                className="input-sharp mt-1.5"
                disabled={submittingColor}
              />
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="color-hex" className="block text-sm font-medium text-ink">
                Kode Hex (<span className="font-sans">#RRGGBB</span>)
              </label>
              <div className="mt-1.5 flex gap-2">
                <input
                  type="color"
                  aria-label="Pemilih warna visual"
                  value={
                    /^#[0-9A-Fa-f]{6}$/.test(colorForm.colorHex) ? colorForm.colorHex : '#09090B'
                  }
                  onChange={(event) =>
                    setColorForm((prev) => ({
                      ...prev,
                      colorHex: event.target.value.toUpperCase(),
                    }))
                  }
                  className="h-[44px] w-12 shrink-0 cursor-pointer border border-line-strong bg-parchment p-1"
                  disabled={submittingColor}
                />
                <input
                  id="color-hex"
                  type="text"
                  value={colorForm.colorHex}
                  onChange={(event) =>
                    setColorForm((prev) => ({
                      ...prev,
                      colorHex: event.target.value.toUpperCase(),
                    }))
                  }
                  placeholder="#09090B"
                  className="input-sharp font-sans uppercase"
                  disabled={submittingColor}
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="color-sort" className="block text-sm font-medium text-ink">
                Urutan
              </label>
              <input
                id="color-sort"
                type="number"
                inputMode="numeric"
                min={0}
                value={colorForm.sortOrder}
                onChange={(event) =>
                  setColorForm((prev) => ({ ...prev, sortOrder: event.target.value }))
                }
                className="input-sharp tabular-price mt-1.5"
                disabled={submittingColor}
              />
            </div>

            <div className="flex gap-2 sm:col-span-2">
              <button type="submit" className="btn-primary w-full" disabled={submittingColor}>
                {submittingColor ? '...' : editingColorId !== null ? 'Simpan' : 'Tambah'}
              </button>
              {editingColorId !== null ? (
                <button
                  type="button"
                  onClick={() => {
                    setEditingColorId(null);
                    setColorForm(INITIAL_COLOR_FORM);
                  }}
                  className="btn-secondary px-3"
                >
                  Batal
                </button>
              ) : null}
            </div>
          </form>

          {loadingColors ? (
            <p className="mt-4 text-sm text-muted">Memuat preset warna...</p>
          ) : colors.length === 0 ? (
            <p className="mt-4 text-sm text-muted">
              Belum ada preset warna untuk bahan ini. Tambahkan warna pertama di atas.
            </p>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {colors.map((color) => (
                <div
                  key={color.id}
                  className="flex flex-col justify-between gap-2 rounded-sm border border-line bg-parchment/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="h-7 w-7 shrink-0 rounded-full border border-line-strong"
                        style={{ backgroundColor: color.colorHex }}
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-sm font-semibold">{color.colorName}</p>
                        <p className="font-sans text-xs text-muted">{color.colorHex}</p>
                      </div>
                    </div>
                    <ActiveStatusBadge isActive={color.isActive} />
                  </div>

                  <div className="flex items-center justify-end gap-1.5 border-t border-line pt-2.5">
                    <MasterActionButton
                      variant="edit"
                      onClick={() => {
                        setEditingColorId(color.id);
                        setColorForm({
                          colorName: color.colorName,
                          colorHex: color.colorHex,
                          sortOrder: String(color.sortOrder),
                        });
                      }}
                    />
                    <MasterActionButton
                      variant={color.isActive ? 'deactivate' : 'activate'}
                      loading={busyColorId === color.id}
                      onClick={() => void handleToggleColorActive(color)}
                    />
                    {!color.isActive ? (
                      <MasterActionButton
                        variant="hardDelete"
                        blockedReason={
                          color.canHardDelete === false
                            ? (color.hardDeleteBlockedReason ??
                              'Warna bahan tidak dapat dihapus permanen')
                            : null
                        }
                        onClick={() => setConfirmDeleteColor(color)}
                      />
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}

      <section className="space-y-3">
        <h2 className="font-display text-base font-semibold text-ink">
          Daftar Bahan (<span className="tabular-price">{fabrics.length}</span>)
        </h2>

        {loading ? (
          <div className="card-sharp p-6 text-center text-sm text-muted">
            Memuat daftar bahan pakaian...
          </div>
        ) : fabrics.length === 0 ? (
          <div className="card-sharp p-6 text-center text-sm text-muted">
            Belum ada bahan pakaian untuk ditampilkan.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {fabrics.map((fabric) => (
              <article key={fabric.id} className="card-sharp flex flex-col justify-between p-4">
                <div className="flex gap-4">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-sm border border-line bg-stone">
                    {fabric.imageUrl ? (
                      <img
                        src={fabric.imageUrl}
                        alt={fabric.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="px-1 text-center text-xs text-muted">Tanpa foto</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-ink">
                        {fabric.name}
                      </h3>
                      <ActiveStatusBadge isActive={fabric.isActive} />
                    </div>
                    <p className="text-xs text-muted">
                      <span className="font-sans text-ink">{fabric.code}</span>
                      {fabric.gsmWeight ? (
                        <>
                          {' '}
                          Â· <span className="tabular-price">{fabric.gsmWeight} GSM</span>
                        </>
                      ) : null}
                      {' Â· '}Tebal <span className="tabular-price">{fabric.thicknessLevel}/5</span>
                    </p>
                    <p className="tabular-price text-sm font-semibold">
                      +{formatRupiah(fabric.additionalPrice)}
                    </p>
                  </div>
                </div>

                <div className="mt-3 border-t border-line pt-3">
                  <p className="text-xs font-medium text-muted">
                    Preset warna (<span className="tabular-price">{fabric.colors.length}</span>)
                  </p>
                  {fabric.colors.length > 0 ? (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {fabric.colors.map((color) => (
                        <span
                          key={color.id}
                          title={`${color.colorName} (${color.colorHex})`}
                          className="inline-flex items-center gap-1.5 rounded-sm border border-line-strong bg-parchment px-2 py-0.5 text-xs"
                        >
                          <span
                            className="inline-block h-3 w-3 border border-line-strong"
                            style={{ backgroundColor: color.colorHex }}
                          />
                          <span>{color.colorName}</span>
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="mt-1 text-xs text-status-warn">Belum ada preset warna.</p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-end gap-1.5 border-t border-line pt-3">
                  <MasterActionButton variant="edit" onClick={() => startEditFabric(fabric)} />
                  <MasterActionButton
                    variant="colors"
                    label={`Kelola preset warna (${fabric.colors.length})`}
                    onClick={() => openColorPanel(fabric)}
                  />
                  <MasterActionButton
                    variant={fabric.isActive ? 'deactivate' : 'activate'}
                    loading={busyFabricId === fabric.id}
                    onClick={() => void handleToggleFabricActive(fabric)}
                  />
                  {!fabric.isActive ? (
                    <MasterActionButton
                      variant="hardDelete"
                      blockedReason={
                        fabric.canHardDelete === false
                          ? (fabric.hardDeleteBlockedReason ?? 'Bahan tidak dapat dihapus permanen')
                          : null
                      }
                      onClick={() => setConfirmDeleteFabric(fabric)}
                    />
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <HardDeleteConfirmModal
        open={Boolean(confirmDeleteFabric)}
        entityLabel="Bahan"
        itemName={confirmDeleteFabric?.name ?? ''}
        hasStorageAssets={Boolean(
          confirmDeleteFabric?.imagePath || confirmDeleteFabric?.macroImagePath
        )}
        loading={hardDeleting}
        onClose={() => setConfirmDeleteFabric(null)}
        onConfirm={() => void handleConfirmHardDeleteFabric()}
      />

      <HardDeleteConfirmModal
        open={Boolean(confirmDeleteColor)}
        entityLabel="Warna Bahan"
        itemName={confirmDeleteColor?.colorName ?? ''}
        loading={hardDeleting}
        onClose={() => setConfirmDeleteColor(null)}
        onConfirm={() => void handleConfirmHardDeleteColor()}
      />
    </div>
  );
}
