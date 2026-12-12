import {
  MASTER_EXTRA_GROUP,
  pricelistCellKey,
  type MasterExtraDto,
  type MasterExtraGroup,
  type PricelistMatrixCellDto,
} from '@yng/shared';
import { Grid3X3, PackagePlus, Pencil, Plus } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ActiveStatusBadge,
  AdminFeedbackBanner,
} from '../../../components/admin/AdminFeedbackBanner';
import { Modal } from '../../../components/ui/Modal';
import { Spinner } from '../../../components/ui/Spinner';
import { useToast } from '../../../components/ui/toastContext';
import {
  createAdminMasterExtra,
  listAdminMasterExtras,
  listAdminPricelistFabrics,
  listAdminPricelistMatrix,
  updateAdminMasterExtra,
  updateAdminPricelistCell,
  type AdminPricelistFabricSummary,
} from '../../../services/adminMasterService';
import { extractApiError } from '../../../utils/apiError';
import { formatRupiah } from '../../../utils/formatRupiah';

interface PricelistMatrixTabProps {
  includeInactive: boolean;
}

const PRINT_COLUMNS = ['Polos', 'Logo', 'A7', 'A6', 'A5', 'A4', 'A3', 'A3+', 'A2'] as const;

type SubSection = 'matrix' | 'extras';

function parseOptionalInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (trimmed === '') return null;
  if (!/^\d+$/.test(trimmed)) return NaN;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(parsed) ? parsed : NaN;
}

export default function PricelistMatrixTab({ includeInactive }: PricelistMatrixTabProps) {
  const { toast } = useToast();
  const [section, setSection] = useState<SubSection>('matrix');

  // State Matriks
  const [fabrics, setFabrics] = useState<AdminPricelistFabricSummary[]>([]);
  const [selectedFabricId, setSelectedFabricId] = useState<number | null>(null);
  const [cells, setCells] = useState<PricelistMatrixCellDto[]>([]);
  const [matrixLoading, setMatrixLoading] = useState(true);
  const [matrixError, setMatrixError] = useState<string | null>(null);
  const [editingCell, setEditingCell] = useState<PricelistMatrixCellDto | null>(null);
  const [cellRetailInput, setCellRetailInput] = useState('');
  const [cellWholesaleInput, setCellWholesaleInput] = useState('');
  const [cellAvailable, setCellAvailable] = useState(true);
  const [savingCell, setSavingCell] = useState(false);

  // State Extra
  const [extras, setExtras] = useState<MasterExtraDto[]>([]);
  const [extrasLoading, setExtrasLoading] = useState(false);
  const [extrasError, setExtrasError] = useState<string | null>(null);
  const [extraModalOpen, setExtraModalOpen] = useState(false);
  const [editingExtra, setEditingExtra] = useState<MasterExtraDto | null>(null);
  const [extraSlug, setExtraSlug] = useState('');
  const [extraName, setExtraName] = useState('');
  const [extraGroup, setExtraGroup] = useState<MasterExtraGroup>(MASTER_EXTRA_GROUP.PACKAGING);
  const [extraPrice, setExtraPrice] = useState('');
  const [extraMinQty, setExtraMinQty] = useState('1');
  const [extraUnitLabel, setExtraUnitLabel] = useState('pcs');
  const [extraDieCut, setExtraDieCut] = useState('');
  const [extraNotes, setExtraNotes] = useState('');
  const [extraSortOrder, setExtraSortOrder] = useState('0');
  const [extraActive, setExtraActive] = useState(true);
  const [savingExtra, setSavingExtra] = useState(false);

  const loadFabrics = useCallback(async () => {
    setMatrixLoading(true);
    setMatrixError(null);
    try {
      const list = await listAdminPricelistFabrics();
      setFabrics(list);
      setSelectedFabricId((prev) =>
        prev && list.some((f) => f.id === prev) ? prev : (list[0]?.id ?? null)
      );
      if (list.length === 0) {
        setCells([]);
      }
    } catch (err) {
      setMatrixError(extractApiError(err, 'Gagal memuat daftar bahan matriks harga.').message);
    } finally {
      setMatrixLoading(false);
    }
  }, []);

  const loadMatrix = useCallback(async (fabricId: number) => {
    setMatrixLoading(true);
    setMatrixError(null);
    try {
      const data = await listAdminPricelistMatrix(fabricId);
      setCells(data);
    } catch (err) {
      setMatrixError(extractApiError(err, 'Gagal memuat matriks harga bahan.').message);
    } finally {
      setMatrixLoading(false);
    }
  }, []);

  const loadExtras = useCallback(async () => {
    setExtrasLoading(true);
    setExtrasError(null);
    try {
      const list = await listAdminMasterExtras(includeInactive);
      setExtras(list);
    } catch (err) {
      setExtrasError(extractApiError(err, 'Gagal memuat daftar Extra.').message);
    } finally {
      setExtrasLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    void loadFabrics();
  }, [loadFabrics]);

  useEffect(() => {
    if (selectedFabricId !== null) {
      void loadMatrix(selectedFabricId);
    }
  }, [selectedFabricId, loadMatrix]);

  useEffect(() => {
    if (section === 'extras') {
      void loadExtras();
    }
  }, [section, loadExtras]);

  const orderedSizes = useMemo(() => {
    const seen = new Set<string>();
    const list: { sizeCode: string; dimensionsCm: string | null }[] = [];
    for (const c of cells) {
      if (!seen.has(c.sizeCode)) {
        seen.add(c.sizeCode);
        list.push({ sizeCode: c.sizeCode, dimensionsCm: c.dimensionsCm });
      }
    }
    return list;
  }, [cells]);

  const cellMap = useMemo(() => {
    const map = new Map<string, PricelistMatrixCellDto>();
    for (const c of cells) {
      map.set(pricelistCellKey(c.sizeCode, c.printCode), c);
    }
    return map;
  }, [cells]);

  function openCellEditor(cell: PricelistMatrixCellDto): void {
    setEditingCell(cell);
    setCellRetailInput(cell.retailPrice !== null ? String(cell.retailPrice) : '');
    setCellWholesaleInput(cell.wholesale12Price !== null ? String(cell.wholesale12Price) : '');
    setCellAvailable(cell.isAvailable);
  }

  async function handleSaveCell(event: FormEvent): Promise<void> {
    event.preventDefault();
    if (!editingCell || selectedFabricId === null) return;

    const retail = parseOptionalInt(cellRetailInput);
    const wholesale = parseOptionalInt(cellWholesaleInput);
    if (Number.isNaN(retail) || Number.isNaN(wholesale)) {
      toast('Nominal harga harus berupa angka bulat rupiah.', 'err');
      return;
    }

    setSavingCell(true);
    try {
      const updated = await updateAdminPricelistCell({
        fabricId: selectedFabricId,
        sizeCode: editingCell.sizeCode,
        printCode: editingCell.printCode,
        retailPrice: retail,
        wholesale12Price: wholesale,
        isAvailable: cellAvailable,
      });
      setCells((prev) =>
        prev.map((c) =>
          c.sizeCode === updated.sizeCode && c.printCode === updated.printCode ? updated : c
        )
      );
      toast(`Harga ${updated.sizeCode} · ${updated.printCode} berhasil disimpan.`, 'ok');
      setEditingCell(null);
    } catch (err) {
      toast(extractApiError(err, 'Gagal menyimpan harga sel matriks.').message, 'err');
    } finally {
      setSavingCell(false);
    }
  }

  function openCreateExtraModal(): void {
    setEditingExtra(null);
    setExtraSlug('');
    setExtraName('');
    setExtraGroup(MASTER_EXTRA_GROUP.PACKAGING);
    setExtraPrice('');
    setExtraMinQty('1');
    setExtraUnitLabel('pcs');
    setExtraDieCut('');
    setExtraNotes('');
    setExtraSortOrder(String(extras.length + 1));
    setExtraActive(true);
    setExtraModalOpen(true);
  }

  function openEditExtraModal(item: MasterExtraDto): void {
    setEditingExtra(item);
    setExtraSlug(item.slug);
    setExtraName(item.name);
    setExtraGroup(item.groupType);
    setExtraPrice(String(item.unitPrice));
    setExtraMinQty(String(item.minQty));
    setExtraUnitLabel(item.unitLabel);
    setExtraDieCut(item.dieCutSurchargePer100 !== null ? String(item.dieCutSurchargePer100) : '');
    setExtraNotes(item.notes ?? '');
    setExtraSortOrder(String(item.sortOrder));
    setExtraActive(item.isActive);
    setExtraModalOpen(true);
  }

  async function handleSaveExtra(event: FormEvent): Promise<void> {
    event.preventDefault();
    const unitPrice = parseOptionalInt(extraPrice);
    const minQty = parseOptionalInt(extraMinQty);
    const dieCut = parseOptionalInt(extraDieCut);
    const sortOrder = parseOptionalInt(extraSortOrder);

    if (unitPrice === null || Number.isNaN(unitPrice)) {
      toast('Harga satuan Extra wajib berupa angka bulat rupiah.', 'err');
      return;
    }
    if (minQty === null || Number.isNaN(minQty) || minQty < 1) {
      toast('Minimal order Extra harus angka >= 1.', 'err');
      return;
    }
    if (Number.isNaN(dieCut) || Number.isNaN(sortOrder)) {
      toast('Nilai tambahan die cut dan urutan harus angka bulat.', 'err');
      return;
    }

    setSavingExtra(true);
    try {
      const payload = {
        name: extraName.trim(),
        groupType: extraGroup,
        unitPrice,
        minQty,
        unitLabel: extraUnitLabel.trim(),
        dieCutSurchargePer100: dieCut,
        notes: extraNotes.trim() || null,
        isActive: extraActive,
        sortOrder: sortOrder ?? 0,
      };
      if (editingExtra) {
        await updateAdminMasterExtra(editingExtra.id, payload);
        toast(`Item Extra "${payload.name}" diperbarui.`, 'ok');
      } else {
        await createAdminMasterExtra({
          slug: extraSlug.trim().toLowerCase(),
          ...payload,
        });
        toast(`Item Extra "${payload.name}" ditambahkan.`, 'ok');
      }
      setExtraModalOpen(false);
      await loadExtras();
    } catch (err) {
      toast(extractApiError(err, 'Gagal menyimpan item Extra.').message, 'err');
    } finally {
      setSavingExtra(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Sub-Tab Selector */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-sm border border-line bg-parchment/70 p-1">
          <button
            type="button"
            onClick={() => setSection('matrix')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-sm px-4 text-xs font-semibold transition-colors ${
              section === 'matrix' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Grid3X3 size={14} aria-hidden="true" />
            <span>Matriks Harga (Bahan × Ukuran)</span>
          </button>
          <button
            type="button"
            onClick={() => setSection('extras')}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-sm px-4 text-xs font-semibold transition-colors ${
              section === 'extras' ? 'bg-ink text-white' : 'text-ink-muted hover:text-ink'
            }`}
          >
            <PackagePlus size={14} aria-hidden="true" />
            <span>Extra (Kemasan &amp; Merch)</span>
          </button>
        </div>

        {section === 'extras' ? (
          <button
            type="button"
            onClick={openCreateExtraModal}
            className="btn-primary min-h-[44px] gap-1.5 text-xs"
          >
            <Plus size={14} aria-hidden="true" />
            <span>Tambah Extra</span>
          </button>
        ) : null}
      </div>

      {/* SECTION 1: MATRIKS HARGA */}
      {section === 'matrix' ? (
        <div className="space-y-4">
          <div className="rounded-sm border border-line bg-parchment/80 px-4 py-3 text-xs leading-relaxed text-ink">
            <strong className="font-semibold">Panduan Singkat:</strong> Harga di setiap sel sudah
            mencakup pakaian + sablon titik pertama sesuai pricelist resmi YNG. Pesanan minimal 12
            pcs per bahan otomatis memakai harga grosir (subteks hijau <code>12+: Rp ...</code>),
            sedangkan sel bertanda <code>—</code> tidak tersedia untuk dipesan.
          </div>

          <div className="flex flex-col gap-3 rounded-sm border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1 space-y-1">
              <label
                htmlFor="matrix-fabric-select"
                className="block text-xs font-semibold text-ink"
              >
                Pilih Bahan Kanonik
              </label>
              <select
                id="matrix-fabric-select"
                value={selectedFabricId ?? ''}
                onChange={(e) => setSelectedFabricId(Number(e.target.value) || null)}
                className="input-sharp max-w-md"
              >
                {fabrics.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.cellCount} sel)
                  </option>
                ))}
              </select>
            </div>
            <p className="text-xs text-muted">
              Ketuk sel untuk menyunting harga eceran, grosir 12+ pcs, maupun ketersediaan.
            </p>
          </div>

          {matrixError ? <AdminFeedbackBanner variant="error" message={matrixError} /> : null}

          {matrixLoading ? (
            <Spinner label="Memuat matriks harga..." />
          ) : orderedSizes.length === 0 ? (
            <div className="rounded-sm border border-dashed border-line-strong bg-parchment/50 p-6 text-center text-sm text-muted">
              Belum ada data matriks harga tersinkron. Jalankan <code>npm run sync:pricelist</code>{' '}
              untuk mengisi dari data kanonik.
            </div>
          ) : (
            <>
              {/* Desktop Matrix Table */}
              <div className="hidden overflow-x-auto rounded-sm border border-line bg-surface lg:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-parchment/80 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      <th className="sticky left-0 z-10 border-r border-line bg-parchment px-3 py-2.5">
                        Ukuran
                      </th>
                      {PRINT_COLUMNS.map((printCode) => (
                        <th key={printCode} className="px-2.5 py-2.5 text-center">
                          {printCode}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {orderedSizes.map((row) => (
                      <tr key={row.sizeCode} className="hover:bg-parchment/30">
                        <td className="sticky left-0 z-10 border-r border-line bg-surface px-3 py-2 font-display font-semibold text-ink">
                          <div>{row.sizeCode}</div>
                          {row.dimensionsCm ? (
                            <div className="font-sans text-[10px] font-normal text-muted">
                              {row.dimensionsCm} cm
                            </div>
                          ) : null}
                        </td>
                        {PRINT_COLUMNS.map((printCode) => {
                          const cell = cellMap.get(pricelistCellKey(row.sizeCode, printCode));
                          if (!cell) {
                            return (
                              <td
                                key={printCode}
                                className="px-2.5 py-2 text-center text-ink-muted/40"
                              >
                                —
                              </td>
                            );
                          }
                          return (
                            <td key={printCode} className="p-1 text-center">
                              <button
                                type="button"
                                onClick={() => openCellEditor(cell)}
                                className={`w-full rounded-[2px] border px-2 py-1.5 text-center transition-colors hover:border-ink ${
                                  cell.isAvailable && cell.retailPrice !== null
                                    ? 'border-transparent hover:bg-parchment'
                                    : 'border-dashed border-line bg-parchment/60 text-muted'
                                }`}
                              >
                                {cell.isAvailable && cell.retailPrice !== null ? (
                                  <>
                                    <div className="font-sans font-semibold text-ink tabular-nums">
                                      {formatRupiah(cell.retailPrice)}
                                    </div>
                                    {cell.wholesale12Price !== null ? (
                                      <div className="font-sans text-[10px] font-medium text-emerald-700 tabular-nums">
                                        12+: {formatRupiah(cell.wholesale12Price)}
                                      </div>
                                    ) : null}
                                  </>
                                ) : (
                                  <span className="text-[11px] text-ink-muted">—</span>
                                )}
                              </button>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List (< lg) */}
              <div className="space-y-3 lg:hidden">
                {orderedSizes.map((row) => (
                  <div
                    key={row.sizeCode}
                    className="rounded-sm border border-line bg-surface p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between border-b border-line pb-2">
                      <span className="font-display text-sm font-bold text-ink">
                        Ukuran {row.sizeCode}
                      </span>
                      {row.dimensionsCm ? (
                        <span className="text-xs text-muted tabular-nums">
                          {row.dimensionsCm} cm
                        </span>
                      ) : null}
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {PRINT_COLUMNS.map((printCode) => {
                        const cell = cellMap.get(pricelistCellKey(row.sizeCode, printCode));
                        if (!cell) return null;
                        const active = cell.isAvailable && cell.retailPrice !== null;
                        return (
                          <button
                            key={printCode}
                            type="button"
                            onClick={() => openCellEditor(cell)}
                            className={`flex min-h-[48px] flex-col justify-center rounded-sm border px-2.5 py-2 text-left transition-colors ${
                              active
                                ? 'border-line bg-parchment/40 active:border-ink'
                                : 'border-dashed border-line bg-parchment/80 opacity-65'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold text-ink-muted">
                              <span>{printCode}</span>
                              <Pencil size={11} aria-hidden="true" />
                            </div>
                            <p className="font-sans text-xs font-bold text-ink tabular-nums">
                              {active && cell.retailPrice !== null
                                ? formatRupiah(cell.retailPrice)
                                : 'Tidak tersedia'}
                            </p>
                            {active && cell.wholesale12Price !== null ? (
                              <p className="font-sans text-[10px] font-medium text-emerald-700 tabular-nums">
                                12+: {formatRupiah(cell.wholesale12Price)}
                              </p>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        /* SECTION 2: EXTRA ADD-ONS */
        <div className="space-y-4">
          {extrasError ? <AdminFeedbackBanner variant="error" message={extrasError} /> : null}

          {extrasLoading ? (
            <Spinner label="Memuat daftar item Extra..." />
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden overflow-x-auto rounded-sm border border-line bg-surface lg:block">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-line bg-parchment/80 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-muted">
                      <th className="px-4 py-3">Item Extra</th>
                      <th className="px-4 py-3">Grup</th>
                      <th className="px-4 py-3 text-right">Harga Satuan</th>
                      <th className="px-4 py-3 text-center">Min. Qty</th>
                      <th className="px-4 py-3 text-right">Die Cut / 100 Mata</th>
                      <th className="px-4 py-3 text-center">Status</th>
                      <th className="px-4 py-3 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {extras.map((item) => (
                      <tr key={item.id} className="hover:bg-parchment/40">
                        <td className="px-4 py-3">
                          <p className="font-display text-sm font-semibold text-ink">{item.name}</p>
                          <p className="text-[11px] text-muted">{item.slug}</p>
                          {item.notes ? (
                            <p className="mt-0.5 text-[11px] text-ink-muted">{item.notes}</p>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 uppercase text-ink-muted">{item.groupType}</td>
                        <td className="px-4 py-3 text-right font-semibold text-ink tabular-nums">
                          {formatRupiah(item.unitPrice)} / {item.unitLabel}
                        </td>
                        <td className="px-4 py-3 text-center tabular-nums">
                          {item.minQty} {item.unitLabel}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {item.dieCutSurchargePer100 !== null
                            ? formatRupiah(item.dieCutSurchargePer100)
                            : '—'}
                        </td>
                        <td className="px-4 py-3 text-center">
                          <ActiveStatusBadge isActive={item.isActive} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => openEditExtraModal(item)}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-sm border border-line bg-surface px-3 text-xs font-semibold text-ink hover:border-ink"
                          >
                            <Pencil size={12} aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards (< lg) */}
              <div className="space-y-3 lg:hidden">
                {extras.map((item) => (
                  <div
                    key={item.id}
                    className="space-y-2.5 rounded-sm border border-line bg-surface p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display text-sm font-bold text-ink">{item.name}</p>
                        <p className="text-[11px] uppercase text-ink-muted">
                          {item.groupType} · Min. {item.minQty} {item.unitLabel}
                        </p>
                      </div>
                      <ActiveStatusBadge isActive={item.isActive} />
                    </div>
                    <p className="font-sans text-sm font-bold text-ink tabular-nums">
                      {formatRupiah(item.unitPrice)} / {item.unitLabel}
                    </p>
                    {item.dieCutSurchargePer100 !== null ? (
                      <p className="text-xs text-ink-muted tabular-nums">
                        Die cut mesin: +{formatRupiah(item.dieCutSurchargePer100)} / 100 mata
                      </p>
                    ) : null}
                    {item.notes ? <p className="text-xs text-muted">{item.notes}</p> : null}
                    <button
                      type="button"
                      onClick={() => openEditExtraModal(item)}
                      className="btn-secondary min-h-[44px] w-full gap-1.5 text-xs"
                    >
                      <Pencil size={13} aria-hidden="true" />
                      <span>Edit Item Extra</span>
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Modal Edit Sel Matriks */}
      <Modal
        open={Boolean(editingCell)}
        onClose={() => setEditingCell(null)}
        title={
          editingCell
            ? `Edit Sel: Ukuran ${editingCell.sizeCode} · ${editingCell.printCode}`
            : 'Edit Sel Matriks'
        }
        size="sm"
      >
        <form onSubmit={(e) => void handleSaveCell(e)} className="space-y-4">
          <div>
            <label htmlFor="cell-retail" className="block text-xs font-semibold text-ink">
              Harga Eceran (Rp)
            </label>
            <input
              id="cell-retail"
              type="number"
              min={0}
              value={cellRetailInput}
              onChange={(e) => setCellRetailInput(e.target.value)}
              placeholder="Kosongkan bila tidak tersedia"
              className="input-sharp mt-1"
            />
          </div>
          <div>
            <label htmlFor="cell-wholesale" className="block text-xs font-semibold text-ink">
              Harga Grosir 12+ Pcs (Rp, Opsional)
            </label>
            <input
              id="cell-wholesale"
              type="number"
              min={0}
              value={cellWholesaleInput}
              onChange={(e) => setCellWholesaleInput(e.target.value)}
              placeholder="Kosongkan bila ikut harga eceran"
              className="input-sharp mt-1"
            />
          </div>
          <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm text-ink">
            <input
              type="checkbox"
              checked={cellAvailable}
              onChange={(e) => setCellAvailable(e.target.checked)}
              className="h-4 w-4 accent-crimson"
            />
            <span>Kombinasi ukuran &amp; sablon tersedia</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditingCell(null)}
              className="btn-secondary min-h-[44px] text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingCell}
              className="btn-primary min-h-[44px] text-xs"
            >
              {savingCell ? 'Menyimpan...' : 'Simpan Harga'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal Tambah / Edit Item Extra */}
      <Modal
        open={extraModalOpen}
        onClose={() => setExtraModalOpen(false)}
        title={editingExtra ? `Edit Extra: ${editingExtra.name}` : 'Tambah Item Extra Baru'}
        size="md"
      >
        <form onSubmit={(e) => void handleSaveExtra(e)} className="space-y-3.5">
          {!editingExtra ? (
            <div>
              <label htmlFor="extra-slug" className="block text-xs font-semibold text-ink">
                Slug Unik
              </label>
              <input
                id="extra-slug"
                required
                value={extraSlug}
                onChange={(e) => setExtraSlug(e.target.value)}
                placeholder="contoh: box-premium"
                className="input-sharp mt-1"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="extra-name" className="block text-xs font-semibold text-ink">
              Nama Item
            </label>
            <input
              id="extra-name"
              required
              value={extraName}
              onChange={(e) => setExtraName(e.target.value)}
              className="input-sharp mt-1"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="extra-group" className="block text-xs font-semibold text-ink">
                Kategori Grup
              </label>
              <select
                id="extra-group"
                value={extraGroup}
                onChange={(e) => setExtraGroup(e.target.value as MasterExtraGroup)}
                className="input-sharp mt-1"
              >
                <option value={MASTER_EXTRA_GROUP.PACKAGING}>Kemasan (Packaging)</option>
                <option value={MASTER_EXTRA_GROUP.MERCHANDISE}>Merchandise</option>
              </select>
            </div>
            <div>
              <label htmlFor="extra-price" className="block text-xs font-semibold text-ink">
                Harga Satuan (Rp)
              </label>
              <input
                id="extra-price"
                type="number"
                min={0}
                required
                value={extraPrice}
                onChange={(e) => setExtraPrice(e.target.value)}
                className="input-sharp mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="extra-min-qty" className="block text-xs font-semibold text-ink">
                Min. Order
              </label>
              <input
                id="extra-min-qty"
                type="number"
                min={1}
                required
                value={extraMinQty}
                onChange={(e) => setExtraMinQty(e.target.value)}
                className="input-sharp mt-1"
              />
            </div>
            <div>
              <label htmlFor="extra-unit" className="block text-xs font-semibold text-ink">
                Label Satuan
              </label>
              <input
                id="extra-unit"
                required
                value={extraUnitLabel}
                onChange={(e) => setExtraUnitLabel(e.target.value)}
                placeholder="pcs / lembar A3+"
                className="input-sharp mt-1"
              />
            </div>
            <div>
              <label htmlFor="extra-diecut" className="block text-xs font-semibold text-ink">
                Biaya Die Cut / 100
              </label>
              <input
                id="extra-diecut"
                type="number"
                min={0}
                value={extraDieCut}
                onChange={(e) => setExtraDieCut(e.target.value)}
                placeholder="Kosongkan"
                className="input-sharp mt-1"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="extra-sort" className="block text-xs font-semibold text-ink">
                Urutan Tampil
              </label>
              <input
                id="extra-sort"
                type="number"
                min={0}
                value={extraSortOrder}
                onChange={(e) => setExtraSortOrder(e.target.value)}
                className="input-sharp mt-1"
              />
            </div>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 self-end text-sm text-ink">
              <input
                type="checkbox"
                checked={extraActive}
                onChange={(e) => setExtraActive(e.target.checked)}
                className="h-4 w-4 accent-crimson"
              />
              <span>Aktif di Katalog</span>
            </label>
          </div>

          <div>
            <label htmlFor="extra-notes" className="block text-xs font-semibold text-ink">
              Catatan (Opsional)
            </label>
            <textarea
              id="extra-notes"
              rows={2}
              value={extraNotes}
              onChange={(e) => setExtraNotes(e.target.value)}
              className="input-sharp mt-1 min-h-[64px] py-2"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setExtraModalOpen(false)}
              className="btn-secondary min-h-[44px] text-xs"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingExtra}
              className="btn-primary min-h-[44px] text-xs"
            >
              {savingExtra ? 'Menyimpan...' : 'Simpan Extra'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
