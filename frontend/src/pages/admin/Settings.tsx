import { useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_SHIPPING_CONFIG,
  normalizeHomepageConfig,
  normalizeShippingConfig,
  type AppSettingsMapDto,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type GarmentModelDto,
  type HomepageConfigDto,
  type ShippingConfigDto,
  type UpdateAppSettingsDto,
} from '@yng/shared';
import { motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { HomepageLayoutTab } from '../../components/admin/settings/HomepageLayoutTab';
import { OperationalSettingsTab } from '../../components/admin/settings/OperationalSettingsTab';
import { ShippingSettingsTab } from '../../components/admin/settings/ShippingSettingsTab';
import { useToast } from '../../components/ui/toastContext';
import {
  getSettings,
  listCategories,
  listCollections,
  listModels,
  updateSettings,
} from '../../services/adminMasterService';
import { catalogQueryKeys } from '../../services/catalogService';
import { extractApiError } from '../../utils/apiError';
import { TAB_SPRING } from '../../utils/motion';

type SettingsTabKey = 'homepage' | 'operational' | 'shipping';

const SETTINGS_TABS: ReadonlyArray<{ key: SettingsTabKey; label: string }> = [
  { key: 'homepage', label: 'Tata Letak Beranda' },
  { key: 'shipping', label: 'Pengiriman & Tarif Zona' },
  { key: 'operational', label: 'Operasional & Sistem' },
];

export default function Settings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState<SettingsTabKey>('homepage');
  const [initialSettings, setInitialSettings] = useState<AppSettingsMapDto | null>(null);
  const [homepageConfig, setHomepageConfig] = useState<HomepageConfigDto>(DEFAULT_HOMEPAGE_CONFIG);
  const [shippingConfig, setShippingConfig] = useState<ShippingConfigDto>(DEFAULT_SHIPPING_CONFIG);
  const [categories, setCategories] = useState<CatalogCategoryDto[]>([]);
  const [collections, setCollections] = useState<CatalogCollectionDto[]>([]);
  const [models, setModels] = useState<GarmentModelDto[]>([]);
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const applySettingsResponse = useCallback(
    (
      settings: AppSettingsMapDto,
      nextHomepageConfig: HomepageConfigDto | undefined,
      nextShippingConfig: ShippingConfigDto | undefined,
      updatedList: string[]
    ) => {
      setInitialSettings(settings);
      setHomepageConfig(normalizeHomepageConfig(nextHomepageConfig));
      setShippingConfig(normalizeShippingConfig(nextShippingConfig));
      if (updatedList.length > 0) {
        const latest = updatedList
          .map((ts) => new Date(ts).getTime())
          .filter((ms) => !Number.isNaN(ms))
          .sort((a, b) => b - a)[0];
        if (latest) {
          setLastUpdatedLabel(
            new Intl.DateTimeFormat('id-ID', {
              dateStyle: 'medium',
              timeStyle: 'short',
              timeZone: 'Asia/Jakarta',
            }).format(new Date(latest))
          );
        }
      }
    },
    []
  );

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, categoriesRes, collectionsRes, modelsRes] = await Promise.all([
        getSettings(),
        listCategories(false),
        listCollections(false),
        listModels(false),
      ]);
      applySettingsResponse(
        settingsRes.settings,
        settingsRes.homepageConfig,
        settingsRes.shippingConfig,
        settingsRes.items.map((item) => item.updatedAt)
      );
      setCategories(categoriesRes);
      setCollections(collectionsRes);
      setModels(modelsRes);
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal memuat pengaturan studio.');
      toast(parsed.message, 'err', { details: parsed.details });
    } finally {
      setLoading(false);
    }
  }, [applySettingsResponse, toast]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleSaveHomepageConfig(nextConfig: HomepageConfigDto): Promise<boolean> {
    setSubmitting(true);
    try {
      const updated = await updateSettings({ homepageConfig: nextConfig });
      applySettingsResponse(
        updated.settings,
        updated.homepageConfig,
        updated.shippingConfig,
        updated.items.map((item) => item.updatedAt)
      );
      await queryClient.invalidateQueries({ queryKey: catalogQueryKeys.config });
      toast('Tata letak Beranda berhasil disimpan & diterbitkan.', 'ok');
      return true;
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan tata letak Beranda.');
      toast(parsed.message, 'err', { details: parsed.details });
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveShippingConfig(nextConfig: ShippingConfigDto): Promise<boolean> {
    setSubmitting(true);
    try {
      const updated = await updateSettings({ shippingConfig: nextConfig });
      applySettingsResponse(
        updated.settings,
        updated.homepageConfig,
        updated.shippingConfig,
        updated.items.map((item) => item.updatedAt)
      );
      await queryClient.invalidateQueries({ queryKey: catalogQueryKeys.config });
      toast('Pengaturan pengiriman & tarif zona berhasil disimpan.', 'ok');
      return true;
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan konfigurasi pengiriman.');
      toast(parsed.message, 'err', { details: parsed.details });
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSaveOperational(patch: UpdateAppSettingsDto): Promise<boolean> {
    setSubmitting(true);
    try {
      const updated = await updateSettings(patch);
      applySettingsResponse(
        updated.settings,
        updated.homepageConfig,
        updated.shippingConfig,
        updated.items.map((item) => item.updatedAt)
      );
      await queryClient.invalidateQueries({ queryKey: catalogQueryKeys.config });
      toast('Pengaturan operasional toko berhasil disimpan.', 'ok');
      return true;
    } catch (err: unknown) {
      const parsed = extractApiError(err, 'Gagal menyimpan pengaturan operasional.');
      toast(parsed.message, 'err', { details: parsed.details });
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-sm border border-line bg-surface p-5 shadow-[0_1px_2px_rgba(20,20,19,0.04)] sm:p-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Ruang Produksi · Studio OS</p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
              Pengaturan Studio &amp; Beranda
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
              Kurasi susunan konten Beranda publik secara aman tanpa merusak tata letak, serta
              kelola aturan operasional toko.
            </p>
          </div>
          {lastUpdatedLabel ? (
            <p className="text-xs text-muted">
              Pembaruan terakhir: <span className="tabular-price text-ink">{lastUpdatedLabel}</span>{' '}
              WIB
            </p>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Kategori pengaturan studio"
          className="mt-6 flex gap-1 overflow-x-auto border-b border-line pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {SETTINGS_TABS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`relative inline-flex min-h-touch shrink-0 items-center justify-center whitespace-nowrap px-4 py-2.5 font-display text-xs font-semibold transition-colors ${
                  isActive ? 'text-ink' : 'text-muted hover:text-ink'
                }`}
              >
                <span>{tab.label}</span>
                {isActive ? (
                  <motion.span
                    layoutId="settings-tab-indicator"
                    transition={TAB_SPRING}
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-crimson"
                  />
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {loading || !initialSettings ? (
        <div className="card-sharp p-6 text-center text-sm text-muted">
          Memuat pengaturan studio...
        </div>
      ) : activeTab === 'homepage' ? (
        <HomepageLayoutTab
          savedConfig={homepageConfig}
          categories={categories}
          collections={collections}
          models={models}
          saving={submitting}
          onSave={handleSaveHomepageConfig}
        />
      ) : activeTab === 'shipping' ? (
        <ShippingSettingsTab
          savedConfig={shippingConfig}
          submitting={submitting}
          onSave={handleSaveShippingConfig}
        />
      ) : (
        <OperationalSettingsTab
          initialSettings={initialSettings}
          submitting={submitting}
          onSave={handleSaveOperational}
        />
      )}
    </div>
  );
}
