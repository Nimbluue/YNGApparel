import type { CreateUserAddressDto, UserAddressDto } from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { DRAWER_TRANSITION, PANEL_TRANSITION } from '../../utils/motion';
import { formatWhatsApp } from '../../utils/phone';
import { AdminFeedbackBanner } from '../admin/AdminFeedbackBanner';
import { IndonesiaRegionFields } from '../ui/IndonesiaRegionFields';

interface AddressFormState {
  label: string;
  recipientName: string;
  recipientWhatsapp: string;
  provinceName: string;
  cityName: string;
  districtName: string;
  postalCode: string;
  fullAddress: string;
  isDefault: boolean;
}

const EMPTY_ADDRESS_FORM: AddressFormState = {
  label: '',
  recipientName: '',
  recipientWhatsapp: '',
  provinceName: '',
  cityName: '',
  districtName: '',
  postalCode: '',
  fullAddress: '',
  isDefault: false,
};

export interface AccountAddressDrawerProps {
  open: boolean;
  editingAddress: UserAddressDto | null;
  saving: boolean;
  serverError: { message: string; details?: string[] } | null;
  onDismissServerError: () => void;
  onClose: () => void;
  onSubmit: (payload: CreateUserAddressDto) => Promise<void>;
}

/**
 * Slide-over drawer kanan untuk menambah atau mengedit alamat pengiriman tersimpan pada `/akun`.
 */
export function AccountAddressDrawer({
  open,
  editingAddress,
  saving,
  serverError,
  onDismissServerError,
  onClose,
  onSubmit,
}: AccountAddressDrawerProps) {
  const { t, pick } = useLanguage();
  const [form, setForm] = useState<AddressFormState>(EMPTY_ADDRESS_FORM);
  const [validationError, setValidationError] = useState<string | null>(null);

  useBodyScrollLock(open);
  useEscapeKey(open, () => {
    if (!saving) onClose();
  });

  useEffect(() => {
    if (!open) return;
    setValidationError(null);
    if (editingAddress) {
      setForm({
        label: editingAddress.label,
        recipientName: editingAddress.recipientName,
        recipientWhatsapp: formatWhatsApp(editingAddress.recipientWhatsapp),
        provinceName: editingAddress.provinceName,
        cityName: editingAddress.cityName,
        districtName: editingAddress.districtName,
        postalCode: editingAddress.postalCode,
        fullAddress: editingAddress.fullAddress,
        isDefault: editingAddress.isDefault,
      });
    } else {
      setForm(EMPTY_ADDRESS_FORM);
    }
  }, [editingAddress, open]);

  async function handleFormSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setValidationError(null);
    onDismissServerError();

    const payload: CreateUserAddressDto = {
      label: form.label.trim(),
      recipientName: form.recipientName.trim(),
      recipientWhatsapp: form.recipientWhatsapp.trim(),
      provinceName: form.provinceName.trim(),
      cityName: form.cityName.trim(),
      districtName: form.districtName.trim(),
      postalCode: form.postalCode.trim(),
      fullAddress: form.fullAddress.trim(),
      isDefault: form.isDefault,
    };

    if (!payload.label) {
      setValidationError(pick('Label alamat wajib diisi.', 'Address label is required.'));
      return;
    }
    if (payload.recipientName.length < 2) {
      setValidationError(
        pick('Nama penerima minimal 2 karakter.', 'Recipient name must be at least 2 characters.')
      );
      return;
    }
    if (!payload.recipientWhatsapp) {
      setValidationError(
        pick('Nomor WhatsApp penerima wajib diisi.', 'Recipient WhatsApp number is required.')
      );
      return;
    }
    if (!payload.provinceName || !payload.cityName || !payload.districtName) {
      setValidationError(
        pick(
          'Provinsi, kota/kabupaten, dan kecamatan wajib diisi.',
          'Province, city, and district are required.'
        )
      );
      return;
    }
    if (!/^[0-9]{5}$/.test(payload.postalCode)) {
      setValidationError(
        pick('Kode pos harus terdiri dari 5 digit angka.', 'Postal code must be 5 digits.')
      );
      return;
    }
    if (payload.fullAddress.length < 5) {
      setValidationError(
        pick('Alamat lengkap minimal 5 karakter.', 'Full address must be at least 5 characters.')
      );
      return;
    }

    await onSubmit(payload);
  }

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-50">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={PANEL_TRANSITION}
            onClick={() => {
              if (!saving) onClose();
            }}
            className="fixed inset-0 bg-obsidian/60 backdrop-blur-[2px]"
          />

          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-address-drawer-title"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={DRAWER_TRANSITION}
            className="fixed inset-y-0 right-0 z-10 flex w-[94vw] max-w-[520px] flex-col border-l border-line bg-surface"
          >
            <header className="flex h-16 shrink-0 items-center justify-between border-b border-line px-5 sm:px-6">
              <h2
                id="account-address-drawer-title"
                className="font-display text-base font-semibold text-ink"
              >
                {editingAddress ? t('account.editAddressTitle') : t('account.newAddressTitle')}
              </h2>

              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                aria-label={t('account.closeDrawer')}
                className="inline-flex h-10 w-10 min-h-[40px] items-center justify-center rounded-sm text-ink transition-colors hover:bg-parchment disabled:opacity-40"
              >
                <X size={20} strokeWidth={1.5} aria-hidden="true" />
              </button>
            </header>

            <form
              onSubmit={(event) => void handleFormSubmit(event)}
              className="flex flex-1 flex-col overflow-hidden"
              noValidate
            >
              <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
                {validationError ? (
                  <AdminFeedbackBanner
                    variant="error"
                    message={validationError}
                    onDismiss={() => setValidationError(null)}
                  />
                ) : null}

                {serverError ? (
                  <AdminFeedbackBanner
                    variant="error"
                    message={serverError.message}
                    details={serverError.details}
                    onDismiss={onDismissServerError}
                  />
                ) : null}

                <div>
                  <label htmlFor="acc-addr-label" className="block text-xs font-semibold text-ink">
                    {t('account.addressLabel')}
                  </label>
                  <input
                    id="acc-addr-label"
                    type="text"
                    maxLength={60}
                    value={form.label}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, label: event.target.value }))
                    }
                    placeholder={t('account.addressLabelPlaceholder')}
                    className="input-sharp mt-1.5"
                    disabled={saving}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="acc-addr-recipient"
                      className="block text-xs font-semibold text-ink"
                    >
                      {t('account.recipientName')}
                    </label>
                    <input
                      id="acc-addr-recipient"
                      type="text"
                      maxLength={150}
                      value={form.recipientName}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, recipientName: event.target.value }))
                      }
                      placeholder={t('account.recipientNamePlaceholder')}
                      className="input-sharp mt-1.5"
                      disabled={saving}
                    />
                  </div>

                  <div>
                    <label htmlFor="acc-addr-wa" className="block text-xs font-semibold text-ink">
                      {t('account.recipientWhatsapp')}
                    </label>
                    <input
                      id="acc-addr-wa"
                      type="tel"
                      maxLength={25}
                      value={form.recipientWhatsapp}
                      onChange={(event) =>
                        setForm((prev) => ({ ...prev, recipientWhatsapp: event.target.value }))
                      }
                      placeholder="0812xxxxxxxx"
                      className="input-sharp tabular-price mt-1.5 font-mono"
                      disabled={saving}
                    />
                  </div>
                </div>

                <div className="border-t border-line pt-4">
                  <IndonesiaRegionFields
                    idPrefix="acc-addr"
                    enabled={open}
                    columns={2}
                    disabled={saving}
                    value={{
                      provinceName: form.provinceName,
                      cityName: form.cityName,
                      districtName: form.districtName,
                      postalCode: form.postalCode,
                    }}
                    onChange={(region) =>
                      setForm((prev) => ({
                        ...prev,
                        provinceName: region.provinceName,
                        cityName: region.cityName,
                        districtName: region.districtName,
                        postalCode: region.postalCode,
                      }))
                    }
                  />
                </div>

                <div>
                  <label htmlFor="acc-addr-full" className="block text-xs font-semibold text-ink">
                    {t('account.fullAddress')}
                  </label>
                  <textarea
                    id="acc-addr-full"
                    rows={3}
                    maxLength={500}
                    value={form.fullAddress}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, fullAddress: event.target.value }))
                    }
                    placeholder={t('account.fullAddressPlaceholder')}
                    className="input-sharp mt-1.5 min-h-[88px] resize-y py-2"
                    disabled={saving}
                  />
                </div>

                <label className="inline-flex min-h-touch cursor-pointer items-center gap-2.5 text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={form.isDefault}
                    onChange={(event) =>
                      setForm((prev) => ({ ...prev, isDefault: event.target.checked }))
                    }
                    className="h-4 w-4 accent-crimson"
                    disabled={saving}
                  />
                  <span>{t('account.setAsDefault')}</span>
                </label>
              </div>

              <footer className="flex shrink-0 items-center justify-end gap-3 border-t border-line bg-parchment px-5 py-4 sm:px-6">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="btn-secondary rounded-sm px-5 py-2.5 text-xs"
                >
                  {t('account.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="btn-primary rounded-sm px-5 py-2.5 text-xs"
                >
                  {saving
                    ? t('account.saving')
                    : editingAddress
                      ? t('account.saveAddressChanges')
                      : t('account.saveNewAddress')}
                </button>
              </footer>
            </form>
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
