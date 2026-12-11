import {
  DEFAULT_SHIPPING_CONFIG,
  SHIPPING_CONFIG_LIMITS,
  type ShippingConfigDto,
  type ShippingZoneRateDto,
} from '@yng/shared';
import { Plus, RotateCcw, Trash2 } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useToast } from '../../ui/toastContext';

interface ShippingSettingsTabProps {
  savedConfig: ShippingConfigDto;
  submitting: boolean;
  onSave: (nextConfig: ShippingConfigDto) => Promise<boolean>;
}

function cloneConfig(config: ShippingConfigDto): ShippingConfigDto {
  return {
    ...config,
    zoneRates: config.zoneRates.map((zone) => ({ ...zone })),
  };
}

export function ShippingSettingsTab({ savedConfig, submitting, onSave }: ShippingSettingsTabProps) {
  const { toast } = useToast();
  const [draft, setDraft] = useState<ShippingConfigDto>(() => cloneConfig(savedConfig));
  const [searchZone, setSearchZone] = useState('');

  useEffect(() => {
    setDraft(cloneConfig(savedConfig));
  }, [savedConfig]);

  function updateZoneField(index: number, patch: Partial<ShippingZoneRateDto>) {
    setDraft((prev) => ({
      ...prev,
      zoneRates: prev.zoneRates.map((zone, idx) => (idx === index ? { ...zone, ...patch } : zone)),
    }));
  }

  function handleAddZoneRow() {
    if (draft.zoneRates.length >= SHIPPING_CONFIG_LIMITS.MAX_ZONE_RATES) {
      toast(`Maksimal ${SHIPPING_CONFIG_LIMITS.MAX_ZONE_RATES} zona provinsi.`, 'err');
      return;
    }
    const existingIds = new Set(draft.zoneRates.map((z) => z.provinceId.trim()));
    const unusedPreset = DEFAULT_SHIPPING_CONFIG.zoneRates.find(
      (z) => !existingIds.has(z.provinceId)
    );
    const nextRow: ShippingZoneRateDto = unusedPreset
      ? { ...unusedPreset }
      : {
          provinceId: String(90 + draft.zoneRates.length),
          provinceName: '',
          regRatePerKg: draft.defaultRatePerKg,
          expressRatePerKg: Math.round((draft.defaultRatePerKg * 150) / 100),
          etdReg: '3-5 hari',
          etdExpress: '1-2 hari',
        };
    setDraft((prev) => ({
      ...prev,
      zoneRates: [...prev.zoneRates, nextRow],
    }));
  }

  function handleRemoveZoneRow(index: number) {
    if (draft.zoneRates.length <= 1) {
      toast('Minimal satu tarif zona provinsi wajib dipertahankan.', 'err');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      zoneRates: prev.zoneRates.filter((_, idx) => idx !== index),
    }));
  }

  function handleResetDefaults() {
    setDraft(cloneConfig(DEFAULT_SHIPPING_CONFIG));
    toast('Form direset ke konfigurasi default Batam (belum disimpan).', 'ok');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const originLabel = draft.originLabel.trim();
    const originCityId = draft.originCityId?.trim() || null;
    const packagingWeightGram = Math.round(Number(draft.packagingWeightGram));
    const defaultRatePerKg = Math.round(Number(draft.defaultRatePerKg));
    const pickupAddress = draft.pickupAddress.trim();
    const pickupHours = draft.pickupHours.trim();

    if (originLabel.length < 2) {
      toast('Label asal workshop minimal 2 karakter.', 'err');
      return;
    }
    if (
      !Number.isInteger(packagingWeightGram) ||
      packagingWeightGram < SHIPPING_CONFIG_LIMITS.MIN_PACKAGING_WEIGHT_GRAM ||
      packagingWeightGram > SHIPPING_CONFIG_LIMITS.MAX_PACKAGING_WEIGHT_GRAM
    ) {
      toast(
        `Berat kemasan harus ${SHIPPING_CONFIG_LIMITS.MIN_PACKAGING_WEIGHT_GRAM}â€“${SHIPPING_CONFIG_LIMITS.MAX_PACKAGING_WEIGHT_GRAM} gram.`,
        'err'
      );
      return;
    }
    if (
      !Number.isInteger(defaultRatePerKg) ||
      defaultRatePerKg < SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG ||
      defaultRatePerKg > SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG
    ) {
      toast(
        `Tarif default per kg harus antara Rp ${SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG} dan Rp ${SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}.`,
        'err'
      );
      return;
    }
    if (draft.enablePickup && (pickupAddress.length < 5 || pickupHours.length < 3)) {
      toast('Alamat & jam operasional Self-Pickup wajib diisi saat opsi pickup diaktifkan.', 'err');
      return;
    }

    const seenIds = new Set<string>();
    const cleanedZones: ShippingZoneRateDto[] = [];
    for (let i = 0; i < draft.zoneRates.length; i += 1) {
      const z = draft.zoneRates[i]!;
      const provinceId = z.provinceId.trim();
      const provinceName = z.provinceName.trim();
      const regRatePerKg = Math.round(Number(z.regRatePerKg));
      const expressRatePerKg = Math.round(Number(z.expressRatePerKg));
      const etdReg = z.etdReg.trim();
      const etdExpress = z.etdExpress.trim();

      if (!provinceId || provinceName.length < 2) {
        toast(`Baris zona #${i + 1}: ID provinsi dan nama provinsi wajib diisi.`, 'err');
        return;
      }
      if (seenIds.has(provinceId.toLowerCase())) {
        toast(`ID provinsi "${provinceId}" duplikat pada tabel tarif zona.`, 'err');
        return;
      }
      seenIds.add(provinceId.toLowerCase());

      if (
        regRatePerKg < SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG ||
        regRatePerKg > SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG ||
        expressRatePerKg < regRatePerKg ||
        expressRatePerKg > SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG
      ) {
        toast(
          `Zona "${provinceName}": tarif express harus >= reguler (${SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG}â€“${SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}).`,
          'err'
        );
        return;
      }
      if (!etdReg || !etdExpress) {
        toast(`Zona "${provinceName}": estimasi hari reguler dan express wajib diisi.`, 'err');
        return;
      }

      cleanedZones.push({
        provinceId,
        provinceName,
        regRatePerKg,
        expressRatePerKg,
        etdReg,
        etdExpress,
      });
    }

    await onSave({
      originLabel,
      originCityId,
      packagingWeightGram,
      enablePickup: draft.enablePickup,
      pickupAddress,
      pickupHours,
      defaultRatePerKg,
      zoneRates: cleanedZones,
    });
  }

  const normalizedQuery = searchZone.trim().toLowerCase();
  const visibleZones = draft.zoneRates
    .map((zone, index) => ({ zone, index }))
    .filter(({ zone }) =>
      normalizedQuery
        ? zone.provinceName.toLowerCase().includes(normalizedQuery) ||
          zone.provinceId.toLowerCase().includes(normalizedQuery)
        : true
    );

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6" noValidate>
      {/* Asal Pengiriman & Kemasan */}
      <section className="card-sharp p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="eyebrow">Logistik &amp; Kalkulasi Otomatis</p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink">
              Asal Workshop, Kemasan &amp; Self-Pickup
            </h2>
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            disabled={submitting}
            className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
          >
            <RotateCcw size={14} strokeWidth={1.5} aria-hidden="true" />
            Reset Default
          </button>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="ship-origin-label" className="block text-sm font-medium text-ink">
              Label Kota / Workshop Asal
            </label>
            <input
              id="ship-origin-label"
              type="text"
              value={draft.originLabel}
              onChange={(e) => setDraft((prev) => ({ ...prev, originLabel: e.target.value }))}
              disabled={submitting}
              className="input-sharp mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="ship-origin-city-id" className="block text-sm font-medium text-ink">
              Origin City ID API (Opsional)
            </label>
            <input
              id="ship-origin-city-id"
              type="text"
              value={draft.originCityId ?? ''}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, originCityId: e.target.value || null }))
              }
              placeholder="Kosongkan untuk tabel zona"
              disabled={submitting}
              className="input-sharp mt-1.5 font-sans"
            />
          </div>

          <div>
            <label htmlFor="ship-packaging-weight" className="block text-sm font-medium text-ink">
              Berat Kemasan per Order (gram)
            </label>
            <input
              id="ship-packaging-weight"
              type="number"
              min={0}
              max={SHIPPING_CONFIG_LIMITS.MAX_PACKAGING_WEIGHT_GRAM}
              value={draft.packagingWeightGram}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  packagingWeightGram: Number(e.target.value) || 0,
                }))
              }
              disabled={submitting}
              className="input-sharp tabular-price mt-1.5"
            />
          </div>

          <div>
            <label htmlFor="ship-default-rate" className="block text-sm font-medium text-ink">
              Tarif Fallback Default / kg (Rp)
            </label>
            <input
              id="ship-default-rate"
              type="number"
              min={SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG}
              max={SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}
              step={500}
              value={draft.defaultRatePerKg}
              onChange={(e) =>
                setDraft((prev) => ({
                  ...prev,
                  defaultRatePerKg: Number(e.target.value) || 0,
                }))
              }
              disabled={submitting}
              className="input-sharp tabular-price mt-1.5"
            />
            <p className="mt-1 text-[11px] text-muted">
              Dipakai otomatis bila provinsi tujuan belum tercantum pada tabel zona di bawah.
            </p>
          </div>

          <div className="sm:col-span-2">
            <label className="flex cursor-pointer items-start gap-3 rounded-sm border border-line bg-parchment/70 p-3.5">
              <input
                type="checkbox"
                checked={draft.enablePickup}
                onChange={(e) => setDraft((prev) => ({ ...prev, enablePickup: e.target.checked }))}
                disabled={submitting}
                className="mt-0.5 h-4 w-4 accent-crimson"
              />
              <div>
                <span className="block text-sm font-semibold text-ink">
                  Aktifkan Opsi Ambil di Workshop (Self-Pickup Rp 0)
                </span>
                <span className="mt-0.5 block text-xs text-muted">
                  Pembeli dapat memilih ambil langsung di workshop tanpa biaya ongkir saat checkout.
                </span>
              </div>
            </label>
          </div>

          {draft.enablePickup ? (
            <>
              <div className="sm:col-span-2">
                <label htmlFor="ship-pickup-address" className="block text-sm font-medium text-ink">
                  Alamat Pengambilan Workshop
                </label>
                <input
                  id="ship-pickup-address"
                  type="text"
                  value={draft.pickupAddress}
                  onChange={(e) => setDraft((prev) => ({ ...prev, pickupAddress: e.target.value }))}
                  disabled={submitting}
                  className="input-sharp mt-1.5"
                />
              </div>

              <div>
                <label htmlFor="ship-pickup-hours" className="block text-sm font-medium text-ink">
                  Jam Operasional Pickup
                </label>
                <input
                  id="ship-pickup-hours"
                  type="text"
                  value={draft.pickupHours}
                  onChange={(e) => setDraft((prev) => ({ ...prev, pickupHours: e.target.value }))}
                  disabled={submitting}
                  className="input-sharp mt-1.5"
                />
              </div>
            </>
          ) : null}
        </div>
      </section>

      {/* Tabel Tarif Zona per Provinsi */}
      <section className="card-sharp p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
          <div>
            <p className="eyebrow">Tabel Tarif Fallback Lokal</p>
            <h2 className="mt-1 font-display text-lg font-semibold text-ink">
              Tarif Zona per Provinsi ({draft.zoneRates.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={searchZone}
              onChange={(e) => setSearchZone(e.target.value)}
              placeholder="Cari provinsi..."
              aria-label="Cari zona provinsi"
              className="input-sharp h-9 w-48 text-xs"
            />
            <button
              type="button"
              onClick={handleAddZoneRow}
              disabled={submitting}
              className="btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
            >
              <Plus size={14} strokeWidth={1.75} aria-hidden="true" />
              Tambah Provinsi
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[740px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-parchment font-sans text-[11px] uppercase tracking-wider text-muted">
                <th className="px-2.5 py-2.5">ID</th>
                <th className="px-2.5 py-2.5">Provinsi Tujuan</th>
                <th className="px-2.5 py-2.5">Reguler / kg (Rp)</th>
                <th className="px-2.5 py-2.5">ETD Reguler</th>
                <th className="px-2.5 py-2.5">Express / kg (Rp)</th>
                <th className="px-2.5 py-2.5">ETD Express</th>
                <th className="px-2.5 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {visibleZones.map(({ zone, index }) => (
                <tr key={`${index}-${zone.provinceId}`} className="hover:bg-parchment/40">
                  <td className="px-2.5 py-2">
                    <input
                      type="text"
                      value={zone.provinceId}
                      onChange={(e) => updateZoneField(index, { provinceId: e.target.value })}
                      disabled={submitting}
                      aria-label={`ID Provinsi baris ${index + 1}`}
                      className="input-sharp h-9 w-16 font-sans text-xs"
                    />
                  </td>
                  <td className="px-2.5 py-2">
                    <input
                      type="text"
                      value={zone.provinceName}
                      onChange={(e) => updateZoneField(index, { provinceName: e.target.value })}
                      disabled={submitting}
                      aria-label={`Nama Provinsi baris ${index + 1}`}
                      className="input-sharp h-9 min-w-[160px] text-xs"
                    />
                  </td>
                  <td className="px-2.5 py-2">
                    <input
                      type="number"
                      min={SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG}
                      max={SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}
                      step={500}
                      value={zone.regRatePerKg}
                      onChange={(e) =>
                        updateZoneField(index, { regRatePerKg: Number(e.target.value) || 0 })
                      }
                      disabled={submitting}
                      aria-label={`Tarif reguler ${zone.provinceName}`}
                      className="input-sharp tabular-price h-9 w-28 text-xs"
                    />
                  </td>
                  <td className="px-2.5 py-2">
                    <input
                      type="text"
                      value={zone.etdReg}
                      onChange={(e) => updateZoneField(index, { etdReg: e.target.value })}
                      disabled={submitting}
                      aria-label={`ETD reguler ${zone.provinceName}`}
                      className="input-sharp h-9 w-24 text-xs"
                    />
                  </td>
                  <td className="px-2.5 py-2">
                    <input
                      type="number"
                      min={SHIPPING_CONFIG_LIMITS.MIN_RATE_PER_KG}
                      max={SHIPPING_CONFIG_LIMITS.MAX_RATE_PER_KG}
                      step={500}
                      value={zone.expressRatePerKg}
                      onChange={(e) =>
                        updateZoneField(index, { expressRatePerKg: Number(e.target.value) || 0 })
                      }
                      disabled={submitting}
                      aria-label={`Tarif express ${zone.provinceName}`}
                      className="input-sharp tabular-price h-9 w-28 text-xs"
                    />
                  </td>
                  <td className="px-2.5 py-2">
                    <input
                      type="text"
                      value={zone.etdExpress}
                      onChange={(e) => updateZoneField(index, { etdExpress: e.target.value })}
                      disabled={submitting}
                      aria-label={`ETD express ${zone.provinceName}`}
                      className="input-sharp h-9 w-24 text-xs"
                    />
                  </td>
                  <td className="px-2.5 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleRemoveZoneRow(index)}
                      disabled={submitting || draft.zoneRates.length <= 1}
                      title="Hapus zona"
                      aria-label={`Hapus zona ${zone.provinceName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-sm border border-line text-muted transition-colors hover:border-red-300 hover:bg-red-50 hover:text-status-err disabled:opacity-35"
                    >
                      <Trash2 size={14} strokeWidth={1.5} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-5 flex justify-end border-t border-line pt-4">
          <button type="submit" disabled={submitting} className="btn-primary px-6 text-xs">
            {submitting ? 'Menyimpan...' : 'Simpan Konfigurasi Pengiriman'}
          </button>
        </div>
      </section>
    </form>
  );
}
