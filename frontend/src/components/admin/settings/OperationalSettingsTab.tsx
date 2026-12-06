import type { AppSettingKey, AppSettingsMapDto, UpdateAppSettingsDto } from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useToast } from '../../ui/toastContext';
import { ACCORDION_TRANSITION } from '../../../utils/motion';

type OperationalSettingKey = Exclude<AppSettingKey, 'homepage_config' | 'shipping_config'>;
type SettingsFormStrings = Record<OperationalSettingKey, string>;

const NUMERIC_KEYS: ReadonlyArray<
  Exclude<OperationalSettingKey, 'store_name' | 'admin_whatsapp' | 'production_estimate_text'>
> = [
  'dp_percent',
  'dp_min_qty',
  'initial_payment_due_hours',
  'auto_complete_days',
  'dpi_ok_min',
  'dpi_warn_min',
  'max_design_file_mb',
  'signed_url_expiry_seconds',
  'temp_upload_ttl_hours',
];

const NUMERIC_RULES: Readonly<
  Record<(typeof NUMERIC_KEYS)[number], { label: string; min: number; max: number }>
> = {
  dp_percent: { label: 'Persentase DP (%)', min: 1, max: 99 },
  dp_min_qty: { label: 'Minimal Total Qty untuk DP (pcs)', min: 1, max: 10000 },
  initial_payment_due_hours: { label: 'Batas Bayar Awal Order Website (jam)', min: 1, max: 720 },
  auto_complete_days: { label: 'Otomatis Selesai Setelah Pengiriman (hari)', min: 1, max: 90 },
  dpi_ok_min: { label: 'Ambang DPI Aman Minimum', min: 50, max: 1200 },
  dpi_warn_min: { label: 'Ambang DPI Peringatan', min: 10, max: 1200 },
  max_design_file_mb: { label: 'Maks File Desain (MB)', min: 1, max: 50 },
  signed_url_expiry_seconds: { label: 'Masa Aktif Tautan File (detik)', min: 60, max: 86400 },
  temp_upload_ttl_hours: { label: 'Batas Simpan File Sementara (jam)', min: 1, max: 168 },
};

function mapToFormStrings(settings: AppSettingsMapDto): SettingsFormStrings {
  return {
    store_name: settings.store_name,
    admin_whatsapp: settings.admin_whatsapp,
    production_estimate_text: settings.production_estimate_text,
    dp_percent: String(settings.dp_percent),
    dp_min_qty: String(settings.dp_min_qty),
    initial_payment_due_hours: String(settings.initial_payment_due_hours),
    auto_complete_days: String(settings.auto_complete_days),
    dpi_ok_min: String(settings.dpi_ok_min),
    dpi_warn_min: String(settings.dpi_warn_min),
    max_design_file_mb: String(settings.max_design_file_mb),
    signed_url_expiry_seconds: String(settings.signed_url_expiry_seconds),
    temp_upload_ttl_hours: String(settings.temp_upload_ttl_hours),
  };
}

function parseStrictInt(raw: string): number | null {
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const num = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(num) ? num : null;
}

interface OperationalSettingsTabProps {
  initialSettings: AppSettingsMapDto;
  submitting: boolean;
  onSave: (patch: UpdateAppSettingsDto) => Promise<boolean>;
}

export function OperationalSettingsTab({
  initialSettings,
  submitting,
  onSave,
}: OperationalSettingsTabProps) {
  const { toast } = useToast();
  const [form, setForm] = useState<SettingsFormStrings>(() => mapToFormStrings(initialSettings));
  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    setForm(mapToFormStrings(initialSettings));
  }, [initialSettings]);

  function setField(key: OperationalSettingKey, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const storeName = form.store_name.trim();
    const adminWa = form.admin_whatsapp.trim();
    const prodEstimate = form.production_estimate_text.trim();

    if (!storeName || !adminWa || !prodEstimate) {
      toast('Nama toko, WhatsApp admin, dan teks estimasi produksi tidak boleh kosong.', 'err');
      return;
    }

    const parsedNumeric: Partial<Record<(typeof NUMERIC_KEYS)[number], number>> = {};
    for (const key of NUMERIC_KEYS) {
      const rule = NUMERIC_RULES[key];
      const parsed = parseStrictInt(form[key]);
      if (parsed === null || parsed < rule.min || parsed > rule.max) {
        toast(
          `${rule.label} harus berupa bilangan bulat antara ${rule.min} sampai ${rule.max}.`,
          'err'
        );
        return;
      }
      parsedNumeric[key] = parsed;
    }

    const dpiOkMin = parsedNumeric.dpi_ok_min ?? initialSettings.dpi_ok_min;
    const dpiWarnMin = parsedNumeric.dpi_warn_min ?? initialSettings.dpi_warn_min;
    if (dpiOkMin <= dpiWarnMin) {
      toast('Nilai Ambang DPI Aman harus lebih besar daripada Ambang DPI Peringatan.', 'err');
      return;
    }

    const patch: UpdateAppSettingsDto = {};
    if (storeName !== initialSettings.store_name) patch.store_name = storeName;
    if (adminWa !== initialSettings.admin_whatsapp) patch.admin_whatsapp = adminWa;
    if (prodEstimate !== initialSettings.production_estimate_text) {
      patch.production_estimate_text = prodEstimate;
    }

    for (const key of NUMERIC_KEYS) {
      const val = parsedNumeric[key];
      if (val !== undefined && val !== initialSettings[key]) {
        patch[key] = val;
      }
    }

    if (Object.keys(patch).length === 0) {
      toast('Tidak ada perubahan pengaturan operasional yang perlu disimpan.', 'info');
      return;
    }

    await onSave(patch);
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="space-y-6" noValidate>
      {/* Kartu 1: Identitas & WhatsApp Studio */}
      <section className="card-sharp p-4 sm:p-6">
        <div className="border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            Identitas &amp; WhatsApp Studio
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Informasi dasar brand yang tampil kepada pelanggan di seluruh toko.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="set-store-name" className="block text-sm font-medium text-ink">
              Nama Brand / Toko
            </label>
            <input
              id="set-store-name"
              type="text"
              value={form.store_name}
              onChange={(event) => setField('store_name', event.target.value)}
              className="input-sharp mt-1.5"
              disabled={submitting}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Muncul pada judul halaman toko, struk tagihan, dan header pesan WhatsApp.
            </p>
          </div>

          <div>
            <label htmlFor="set-admin-wa" className="block text-sm font-medium text-ink">
              Nomor WhatsApp Admin
            </label>
            <input
              id="set-admin-wa"
              type="tel"
              value={form.admin_whatsapp}
              onChange={(event) => setField('admin_whatsapp', event.target.value)}
              placeholder="6281234567890"
              className="input-sharp mt-1.5 font-mono"
              disabled={submitting}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Tujuan tombol konsultasi WhatsApp pelanggan (otomatis diubah ke format{' '}
              <span className="font-mono">62xxx</span>).
            </p>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-estimate" className="block text-sm font-medium text-ink">
              Teks Estimasi Produksi
            </label>
            <input
              id="set-estimate"
              type="text"
              value={form.production_estimate_text}
              onChange={(event) => setField('production_estimate_text', event.target.value)}
              placeholder="7-14 hari kerja"
              className="input-sharp mt-1.5"
              disabled={submitting}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Ditampilkan ke pelanggan di Custom Lab dan halaman checkout sebagai perkiraan waktu
              pengerjaan.
            </p>
          </div>
        </div>
      </section>

      {/* Kartu 2: Aturan DP & Siklus Order */}
      <section className="card-sharp p-4 sm:p-6">
        <div className="border-b border-line pb-3">
          <h2 className="font-display text-base font-semibold text-ink">
            Aturan DP &amp; Siklus Order
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Mengatur syarat uang muka dan tenggat waktu otomatis pada pesanan baru.
          </p>
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="set-dp-percent" className="block text-sm font-medium text-ink">
              Persentase DP (1–99%)
            </label>
            <input
              id="set-dp-percent"
              type="number"
              inputMode="numeric"
              min={1}
              max={99}
              value={form.dp_percent}
              onChange={(event) => setField('dp_percent', event.target.value)}
              className="input-sharp tabular-price mt-1.5"
              disabled={submitting}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Porsi uang muka yang harus dibayar di awal saat pelanggan memilih pembayaran bertahap.
            </p>
          </div>

          <div>
            <label htmlFor="set-dp-min-qty" className="block text-sm font-medium text-ink">
              Minimal Total Qty untuk DP (pcs)
            </label>
            <input
              id="set-dp-min-qty"
              type="number"
              inputMode="numeric"
              min={1}
              value={form.dp_min_qty}
              onChange={(event) => setField('dp_min_qty', event.target.value)}
              className="input-sharp tabular-price mt-1.5"
              disabled={submitting}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Pesanan di bawah jumlah ini wajib bayar lunas 100% di awal; jika terpenuhi, opsi DP
              terbuka.
            </p>
          </div>

          <div>
            <label htmlFor="set-due-hours" className="block text-sm font-medium text-ink">
              Batas Bayar Awal Order Website (jam)
            </label>
            <input
              id="set-due-hours"
              type="number"
              inputMode="numeric"
              min={1}
              max={720}
              value={form.initial_payment_due_hours}
              onChange={(event) => setField('initial_payment_due_hours', event.target.value)}
              className="input-sharp tabular-price mt-1.5"
              disabled={submitting}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Pesanan website yang belum mengunggah bukti bayar melewati batas jam ini akan
              dibatalkan otomatis.
            </p>
          </div>

          <div>
            <label htmlFor="set-auto-complete" className="block text-sm font-medium text-ink">
              Otomatis Selesai Setelah Pengiriman (hari)
            </label>
            <input
              id="set-auto-complete"
              type="number"
              inputMode="numeric"
              min={1}
              max={90}
              value={form.auto_complete_days}
              onChange={(event) => setField('auto_complete_days', event.target.value)}
              className="input-sharp tabular-price mt-1.5"
              disabled={submitting}
            />
            <p className="mt-1 text-xs text-ink-muted">
              Order berstatus dikirim dan lunas otomatis berubah menjadi Selesai setelah jumlah hari
              ini.
            </p>
          </div>
        </div>
      </section>

      {/* Kartu 3: Accordion Tertutup Default — Pengaturan Teknis Lanjutan */}
      <section className="card-sharp overflow-hidden">
        <button
          type="button"
          aria-expanded={advancedOpen}
          onClick={() => setAdvancedOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left transition-colors hover:bg-parchment/50 sm:px-6"
        >
          <div>
            <h2 className="font-display text-base font-semibold text-ink">
              Pengaturan Teknis Lanjutan (Batas File Desain, DPI &amp; Masa Tautan)
            </h2>
            <p className="mt-0.5 text-xs text-ink-muted">
              Atur batas ukuran unggahan file desain, ambang ketajaman cetak, dan masa berlaku
              tautan privat.
            </p>
          </div>
          <motion.span
            animate={{ rotate: advancedOpen ? 180 : 0 }}
            transition={ACCORDION_TRANSITION}
            className="shrink-0 text-ink-muted"
          >
            <ChevronDown size={18} aria-hidden="true" />
          </motion.span>
        </button>

        <AnimatePresence initial={false}>
          {advancedOpen ? (
            <motion.div
              key="advanced-settings-panel"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={ACCORDION_TRANSITION}
              className="overflow-hidden border-t border-line"
            >
              <div className="grid gap-4 p-4 sm:grid-cols-2 sm:p-6 lg:grid-cols-3">
                <div>
                  <label htmlFor="set-max-design" className="block text-sm font-medium text-ink">
                    Maks File Desain (MB)
                  </label>
                  <input
                    id="set-max-design"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    value={form.max_design_file_mb}
                    onChange={(event) => setField('max_design_file_mb', event.target.value)}
                    className="input-sharp tabular-price mt-1.5"
                    disabled={submitting}
                  />
                  <p className="mt-1 text-xs text-ink-muted">
                    Ukuran file maksimal per unggahan artwork pelanggan di Custom Lab (1–50 MB).
                  </p>
                </div>

                <div>
                  <label htmlFor="set-dpi-ok" className="block text-sm font-medium text-ink">
                    Ambang DPI Aman Minimum
                  </label>
                  <input
                    id="set-dpi-ok"
                    type="number"
                    inputMode="numeric"
                    min={50}
                    max={1200}
                    value={form.dpi_ok_min}
                    onChange={(event) => setField('dpi_ok_min', event.target.value)}
                    className="input-sharp tabular-price mt-1.5"
                    disabled={submitting}
                  />
                  <p className="mt-1 text-xs text-ink-muted">
                    Resolusi minimum agar gambar desain dianggap tajam dan siap cetak tanpa
                    peringatan.
                  </p>
                </div>

                <div>
                  <label htmlFor="set-dpi-warn" className="block text-sm font-medium text-ink">
                    Ambang DPI Peringatan
                  </label>
                  <input
                    id="set-dpi-warn"
                    type="number"
                    inputMode="numeric"
                    min={10}
                    max={1200}
                    value={form.dpi_warn_min}
                    onChange={(event) => setField('dpi_warn_min', event.target.value)}
                    className="input-sharp tabular-price mt-1.5"
                    disabled={submitting}
                  />
                  <p className="mt-1 text-xs text-ink-muted">
                    Batas bawah sebelum sistem memberi peringatan resolusi rendah (harus lebih kecil
                    dari DPI Aman).
                  </p>
                </div>

                <div>
                  <label htmlFor="set-signed-expiry" className="block text-sm font-medium text-ink">
                    Masa Aktif Tautan File (detik)
                  </label>
                  <input
                    id="set-signed-expiry"
                    type="number"
                    inputMode="numeric"
                    min={60}
                    max={86400}
                    value={form.signed_url_expiry_seconds}
                    onChange={(event) => setField('signed_url_expiry_seconds', event.target.value)}
                    className="input-sharp tabular-price mt-1.5"
                    disabled={submitting}
                  />
                  <p className="mt-1 text-xs text-ink-muted">
                    Lama tautan sementara untuk mengunduh file desain, bukti bayar, dan foto QC
                    (default 3600 detik / 1 jam).
                  </p>
                </div>

                <div>
                  <label htmlFor="set-tmp-ttl" className="block text-sm font-medium text-ink">
                    Batas Simpan File Sementara (jam)
                  </label>
                  <input
                    id="set-tmp-ttl"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={168}
                    value={form.temp_upload_ttl_hours}
                    onChange={(event) => setField('temp_upload_ttl_hours', event.target.value)}
                    className="input-sharp tabular-price mt-1.5"
                    disabled={submitting}
                  />
                  <p className="mt-1 text-xs text-ink-muted">
                    File unggahan sementara yang tidak jadi masuk ke pesanan akan dibersihkan
                    otomatis setelah melewati batas ini.
                  </p>
                </div>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </section>

      <div className="flex flex-wrap gap-3">
        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={submitting}>
          {submitting ? 'Menyimpan...' : 'Simpan Pengaturan'}
        </button>
        <button
          type="button"
          onClick={() => setForm(mapToFormStrings(initialSettings))}
          className="btn-secondary w-full sm:w-auto"
          disabled={submitting}
        >
          Reset Perubahan
        </button>
      </div>
    </form>
  );
}
