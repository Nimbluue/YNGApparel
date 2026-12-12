import {
  COLLECTION_STATUS,
  HOMEPAGE_CONFIG_LIMITS,
  cloneDefaultHomepageConfig,
  type CatalogCategoryDto,
  type CatalogCollectionDto,
  type GarmentModelDto,
  type HomepageConfigDto,
  type HomepageSectionId,
} from '@yng/shared';
import { ArrowDown, ArrowUp, ExternalLink, Eye, Lock, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Locale } from '../../../context/publicDictionary';
import { buildCollectionTiles } from '../../../utils/homepageVisuals';
import { CategoriesSectionInspector } from './CategoriesSectionInspector';
import { CollectionChaptersInspector } from './CollectionChaptersInspector';
import { HeroSectionInspector } from './HeroSectionInspector';
import { HomepageDraftPreviewModal } from './HomepageDraftPreviewModal';
import { SectionLivePreview } from './SectionLivePreview';
import { StudioSpotlightInspector } from './StudioSpotlightInspector';

interface SectionMeta {
  title: string;
  description: string;
}

const SECTION_META: Record<HomepageSectionId, SectionMeta> = {
  hero: {
    title: 'Hero Full-Bleed & Mosaic',
    description: 'Panggung utama 55/45 dengan 1 foto besar, gradien gelap, CTA, dan mosaic 2×2.',
  },
  categories: {
    title: 'Strip 3 Kategori',
    description: 'Tiga kartu kategori persegi (1:1) dengan label dan jumlah model aktif.',
  },
  studio_spotlight: {
    title: 'Kurasi Pilihan Studio',
    description:
      'Panggung unggulan lintas koleksi & kategori (Horizontal Runway atau Grid Editorial 4 Kolom).',
  },
  collection_chapters: {
    title: 'Bab Koleksi & Runway',
    description:
      'Atur tiap bab koleksi sebagai Horizontal Runway (4/6/8/Semua kartu) atau Grid 50/50 dengan kurasi model/warna.',
  },
  production_capabilities: {
    title: 'Pita Keunggulan Produksi 12+',
    description:
      'Blok editorial ringkas keunggulan grosir 12+ pcs, 8 ukuran sablon DTF, dan 7 extra kemasan/merchandise.',
  },
  capsule_drops: {
    title: 'Capsule & Limited Drops',
    description:
      'Etalase kompak khusus koleksi aktif yang memiliki 1–4 visual agar nol ruang kosong.',
  },
  catalog_callout: {
    title: 'Pita Ajakan Katalog',
    description: 'Pita gelap ajakan menjelajahi seluruh katalog lengkap studio.',
  },
  studio_process: {
    title: 'Proses Studio 01–03',
    description:
      'Ringkasan 3 langkah pemesanan custom di studio (Pilih, Desain, Produksi & Lacak).',
  },
};

interface HomepageLayoutTabProps {
  savedConfig: HomepageConfigDto;
  categories: readonly CatalogCategoryDto[];
  collections: readonly CatalogCollectionDto[];
  models: readonly GarmentModelDto[];
  saving: boolean;
  onSave: (nextConfig: HomepageConfigDto) => Promise<boolean>;
}

export function HomepageLayoutTab({
  savedConfig,
  categories,
  collections,
  models,
  saving,
  onSave,
}: HomepageLayoutTabProps) {
  const [draft, setDraft] = useState<HomepageConfigDto>(() => structuredClone(savedConfig));
  const [selectedSectionId, setSelectedSectionId] = useState<HomepageSectionId>('hero');
  const [previewLocale, setPreviewLocale] = useState<Locale>('id');
  const [draftPreviewOpen, setDraftPreviewOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    setDraft(structuredClone(savedConfig));
  }, [savedConfig]);

  const isDirty = useMemo(
    () => JSON.stringify(draft) !== JSON.stringify(savedConfig),
    [draft, savedConfig]
  );

  const selectedSection = useMemo(
    () => draft.sections.find((s) => s.id === selectedSectionId) ?? draft.sections[0],
    [draft.sections, selectedSectionId]
  );

  const activeModels = useMemo(() => models.filter((m) => m.isActive), [models]);

  const capsuleBundles = useMemo(() => {
    return collections
      .filter((c) => c.isActive && c.status === COLLECTION_STATUS.ACTIVE)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((col) => buildCollectionTiles(col, activeModels))
      .filter((bundle) => bundle.tiles.length >= 1 && bundle.tiles.length < 5);
  }, [collections, activeModels]);

  function handleMoveSection(index: number, direction: -1 | 1) {
    if (index === 0) return;
    const target = index + direction;
    if (target < 1 || target >= draft.sections.length) return;
    const nextSections = draft.sections.map((item) => ({ ...item }));
    const current = nextSections[index];
    const swapped = nextSections[target];
    if (!current || !swapped) return;
    nextSections[index] = swapped;
    nextSections[target] = current;
    setDraft((prev) => ({ ...prev, sections: nextSections }));
  }

  function handleToggleSection(id: HomepageSectionId) {
    if (id === 'hero') return;
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) =>
        section.id === id ? { ...section, enabled: !section.enabled } : section
      ),
    }));
  }

  function handleResetDefault() {
    setDraft(cloneDefaultHomepageConfig());
    setConfirmResetOpen(false);
  }

  async function handlePublish() {
    await onSave(draft);
  }

  const selectedMeta = SECTION_META[selectedSectionId];

  return (
    <div className="space-y-6 pb-8">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Kolom Kiri: Susunan Seksi Beranda */}
        <section className="card-sharp p-4 sm:p-5 lg:col-span-5">
          <div className="border-b border-line pb-3">
            <h2 className="font-display text-base font-semibold text-ink">Susunan Seksi Beranda</h2>
            <p className="mt-1 text-xs text-ink-muted">
              Atur urutan dan visibilitas seksi Beranda. Struktur grid, warna, dan tipografi tetap
              terkunci aman.
            </p>
          </div>

          <ul className="mt-4 space-y-2">
            {draft.sections.map((section, index) => {
              const meta = SECTION_META[section.id];
              const isSelected = selectedSectionId === section.id;
              const isHero = section.id === 'hero';
              const stepNumber = String(index + 1).padStart(2, '0');

              return (
                <li
                  key={section.id}
                  className={`flex items-center justify-between gap-2 rounded-sm border border-line transition-colors ${
                    isSelected
                      ? 'border-l-[3px] border-l-crimson bg-parchment/70'
                      : 'bg-surface hover:bg-parchment/35'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSectionId(section.id)}
                    className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left focus:outline-none"
                  >
                    <span
                      className={`font-sans text-xs font-bold tabular-nums ${
                        isSelected ? 'text-crimson' : 'text-ink-muted'
                      }`}
                    >
                      {stepNumber}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{meta.title}</p>
                      <p className="mt-0.5 truncate text-[11px] text-ink-muted">
                        {isHero
                          ? 'Terkunci di atas'
                          : section.enabled
                            ? 'Tampil di Beranda'
                            : 'Disembunyikan'}
                      </p>
                    </div>
                  </button>

                  <div className="flex shrink-0 items-center gap-1.5 pr-3">
                    {isHero ? (
                      <span
                        title="Terkunci di atas"
                        className="inline-flex items-center gap-1 rounded-sm border border-line bg-parchment px-2 py-1 text-[11px] font-medium text-ink-muted"
                      >
                        <Lock size={12} aria-hidden="true" />
                        <span className="hidden sm:inline">Terkunci</span>
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          aria-label={`Naikkan ${meta.title}`}
                          disabled={saving || index <= 1}
                          onClick={() => handleMoveSection(index, -1)}
                          className="inline-flex h-8 w-8 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-ink hover:border-ink disabled:opacity-35"
                        >
                          <ArrowUp size={13} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Turunkan ${meta.title}`}
                          disabled={saving || index >= draft.sections.length - 1}
                          onClick={() => handleMoveSection(index, 1)}
                          className="inline-flex h-8 w-8 min-h-0 items-center justify-center rounded-sm border border-line bg-surface text-ink hover:border-ink disabled:opacity-35"
                        >
                          <ArrowDown size={13} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={section.enabled}
                          aria-label={`Aktifkan atau sembunyikan ${meta.title}`}
                          disabled={saving}
                          onClick={() => handleToggleSection(section.id)}
                          className={`relative ml-1 inline-flex h-6 w-11 min-h-0 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                            section.enabled
                              ? 'border-crimson bg-crimson'
                              : 'border-line-strong bg-stone'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              section.enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Kolom Kanan: Inspector Pengaturan Seksi */}
        <section className="card-sharp space-y-5 p-4 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
            <div>
              <p className="eyebrow">Inspector Pengaturan Seksi</p>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                {selectedMeta.title}
              </h2>
            </div>

            {selectedSection && selectedSection.id !== 'hero' ? (
              <label className="inline-flex cursor-pointer items-center gap-2.5 rounded-sm border border-line bg-parchment/60 px-3 py-1.5 text-xs font-semibold text-ink">
                <span>{selectedSection.enabled ? 'Seksi Aktif' : 'Disembunyikan'}</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={selectedSection.enabled}
                  disabled={saving}
                  onClick={() => handleToggleSection(selectedSection.id)}
                  className={`relative inline-flex h-6 w-11 min-h-0 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                    selectedSection.enabled
                      ? 'border-crimson bg-crimson'
                      : 'border-line-strong bg-stone'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      selectedSection.enabled ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </label>
            ) : null}
          </div>

          <SectionLivePreview
            sectionId={selectedSectionId}
            title={selectedMeta.title}
            description={selectedMeta.description}
            config={draft}
            categories={categories}
            collections={collections}
            models={models}
            previewLocale={previewLocale}
            onChangePreviewLocale={setPreviewLocale}
          />

          {selectedSectionId === 'hero' ? (
            <HeroSectionInspector
              value={draft.hero}
              collections={collections}
              models={models}
              disabled={saving}
              onChange={(hero) => setDraft((prev) => ({ ...prev, hero }))}
            />
          ) : null}

          {selectedSectionId === 'categories' ? (
            <CategoriesSectionInspector
              value={draft.categories}
              categories={categories}
              models={models}
              disabled={saving}
              onChange={(categoriesConfig) =>
                setDraft((prev) => ({ ...prev, categories: categoriesConfig }))
              }
            />
          ) : null}

          {selectedSectionId === 'collection_chapters' ? (
            <CollectionChaptersInspector
              value={draft.collectionChapters}
              collections={collections}
              models={models}
              disabled={saving}
              onChange={(collectionChapters) =>
                setDraft((prev) => ({ ...prev, collectionChapters }))
              }
            />
          ) : null}

          {selectedSectionId === 'studio_spotlight' ? (
            <StudioSpotlightInspector
              value={draft.studioSpotlight}
              categories={categories}
              collections={collections}
              models={models}
              disabled={saving}
              onChange={(studioSpotlight) => setDraft((prev) => ({ ...prev, studioSpotlight }))}
            />
          ) : null}

          {selectedSectionId === 'production_capabilities' ? (
            <div className="rounded-sm border border-line bg-parchment/30 p-4">
              <p className="text-xs leading-relaxed text-ink-muted">
                Blok{' '}
                <strong className="text-ink">Keunggulan Produksi Studio &amp; Grosir 12+</strong>{' '}
                menampilkan ringkasan resmi data Batch 13: tarif grosir otomatis{' '}
                <strong className="text-ink">12+ Pcs</strong>,{' '}
                <strong className="text-ink">8 ukuran sablon DTF</strong> (Logo hingga A2), serta{' '}
                <strong className="text-ink">7 extra kemasan &amp; merchandise brand</strong>{' '}
                disertai CTA langsung ke Custom Lab dan Katalog. Gunakan sakelar{' '}
                <strong className="text-ink">Seksi Aktif</strong> di atas untuk mengatur
                visibilitasnya.
              </p>
            </div>
          ) : null}

          {selectedSectionId === 'capsule_drops' ? (
            <div className="space-y-5">
              <div className="space-y-4 rounded-sm border border-line bg-parchment/30 p-4">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    Judul Seksi Capsule Drops (Opsional)
                  </h3>
                  <p className="mt-0.5 text-xs text-ink-muted">
                    Kosongkan untuk memakai judul bawaan kamus. Penyaluran koleksi 1–4 visual tetap
                    berjalan otomatis agar bebas ruang kosong.
                  </p>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="capsule-title-id" className="text-xs font-medium text-ink">
                        Judul Seksi · ID
                      </label>
                      <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                        {draft.capsuleDrops.titleId.length}/
                        {HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN}
                      </span>
                    </div>
                    <input
                      id="capsule-title-id"
                      type="text"
                      maxLength={HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN}
                      disabled={saving}
                      value={draft.capsuleDrops.titleId}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          capsuleDrops: { ...prev.capsuleDrops, titleId: e.target.value },
                        }))
                      }
                      placeholder="Bawaan: Capsule & Edisi Terbatas"
                      className="input-sharp mt-1"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="capsule-title-en" className="text-xs font-medium text-ink">
                        Judul Seksi · EN
                      </label>
                      <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                        {draft.capsuleDrops.titleEn.length}/
                        {HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN}
                      </span>
                    </div>
                    <input
                      id="capsule-title-en"
                      type="text"
                      maxLength={HOMEPAGE_CONFIG_LIMITS.CAPSULE_TITLE_MAX_LEN}
                      disabled={saving}
                      value={draft.capsuleDrops.titleEn}
                      onChange={(e) =>
                        setDraft((prev) => ({
                          ...prev,
                          capsuleDrops: { ...prev.capsuleDrops, titleEn: e.target.value },
                        }))
                      }
                      placeholder="Default: Capsule & Limited Drops"
                      className="input-sharp mt-1"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-2 rounded-sm border border-line bg-surface p-4">
                <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-muted">
                  Koleksi Terdeteksi Otomatis (1–4 Visual · {capsuleBundles.length} koleksi)
                </p>
                {capsuleBundles.length > 0 ? (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {capsuleBundles.map((bundle) => (
                      <div
                        key={bundle.collection.id}
                        className="flex items-center gap-3 rounded-sm border border-line bg-parchment/35 p-2.5"
                      >
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-sm bg-stone">
                          {bundle.tiles[0]?.imageUrl ? (
                            <img
                              src={bundle.tiles[0].imageUrl}
                              alt={bundle.collection.name}
                              className="h-full w-full object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-ink">
                            {bundle.collection.name}
                          </p>
                          <p className="font-sans text-[11px] text-ink-muted tabular-nums">
                            {bundle.tiles.length} visual · {bundle.modelCount} model
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="rounded-sm border border-dashed border-line-strong bg-parchment/40 p-3 text-xs text-ink-muted">
                    Belum ada koleksi berjumlah 1–4 visual saat ini. Seksi otomatis disembunyikan
                    hingga ada koleksi yang sesuai.
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {selectedSectionId === 'catalog_callout' ? (
            <div className="space-y-4 rounded-sm border border-line bg-parchment/30 p-4">
              <div>
                <h3 className="text-sm font-semibold text-ink">
                  Teks Pita Ajakan Katalog (Opsional)
                </h3>
                <p className="mt-1 text-xs text-ink-muted">
                  Kosongkan untuk memakai teks bawaan studio yang otomatis menghitung total{' '}
                  <span className="font-sans font-semibold text-ink tabular-nums">
                    {activeModels.length}
                  </span>{' '}
                  model aktif.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="callout-title-id" className="text-xs font-medium text-ink">
                      Judul Pita · ID
                    </label>
                    <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                      {draft.catalogCallout.titleId.length}/
                      {HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN}
                    </span>
                  </div>
                  <input
                    id="callout-title-id"
                    type="text"
                    maxLength={HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN}
                    disabled={saving}
                    value={draft.catalogCallout.titleId}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        catalogCallout: { ...prev.catalogCallout, titleId: e.target.value },
                      }))
                    }
                    placeholder={`Otomatis: Eksplorasi Seluruh ${activeModels.length || 79} Model Katalog`}
                    className="input-sharp mt-1"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="callout-title-en" className="text-xs font-medium text-ink">
                      Judul Pita · EN
                    </label>
                    <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                      {draft.catalogCallout.titleEn.length}/
                      {HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN}
                    </span>
                  </div>
                  <input
                    id="callout-title-en"
                    type="text"
                    maxLength={HOMEPAGE_CONFIG_LIMITS.CALLOUT_TITLE_MAX_LEN}
                    disabled={saving}
                    value={draft.catalogCallout.titleEn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        catalogCallout: { ...prev.catalogCallout, titleEn: e.target.value },
                      }))
                    }
                    placeholder={`Auto: Explore All ${activeModels.length || 79} Catalog Models`}
                    className="input-sharp mt-1"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="callout-sub-id" className="text-xs font-medium text-ink">
                      Subjudul Pita · ID
                    </label>
                    <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                      {draft.catalogCallout.subtitleId.length}/
                      {HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN}
                    </span>
                  </div>
                  <textarea
                    id="callout-sub-id"
                    rows={2}
                    maxLength={HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN}
                    disabled={saving}
                    value={draft.catalogCallout.subtitleId}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        catalogCallout: { ...prev.catalogCallout, subtitleId: e.target.value },
                      }))
                    }
                    placeholder="Bawaan: Filter berdasarkan kategori, koleksi, gramasi bahan, hingga rentang harga..."
                    className="input-sharp mt-1 min-h-[72px] resize-none"
                  />
                </div>

                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="callout-sub-en" className="text-xs font-medium text-ink">
                      Subjudul Pita · EN
                    </label>
                    <span className="font-sans text-[11px] text-ink-muted tabular-nums">
                      {draft.catalogCallout.subtitleEn.length}/
                      {HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN}
                    </span>
                  </div>
                  <textarea
                    id="callout-sub-en"
                    rows={2}
                    maxLength={HOMEPAGE_CONFIG_LIMITS.CALLOUT_SUBTITLE_MAX_LEN}
                    disabled={saving}
                    value={draft.catalogCallout.subtitleEn}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        catalogCallout: { ...prev.catalogCallout, subtitleEn: e.target.value },
                      }))
                    }
                    placeholder="Default: Filter by category, collection, fabric GSM, and price range..."
                    className="input-sharp mt-1 min-h-[72px] resize-none"
                  />
                </div>
              </div>
            </div>
          ) : null}

          {selectedSectionId === 'studio_process' ? (
            <div className="rounded-sm border border-line bg-parchment/30 p-4">
              <p className="text-xs leading-relaxed text-ink-muted">
                Teks 3 langkah proses studio (01 Pilih Siluet &amp; Bahan, 02 Desain &amp; Ukuran,
                03 Produksi &amp; Lacak) dikunci mengikuti kamus ID/EN agar seragam dan ringkas.
                Gunakan sakelar <strong className="text-ink">Seksi Aktif</strong> di atas bila ingin
                menampilkan atau menyembunyikan blok ini di Beranda.
              </p>
            </div>
          ) : null}
        </section>
      </div>

      {/* Sticky Bottom Action Bar */}
      <div className="sticky bottom-[calc(68px+env(safe-area-inset-bottom))] z-20 flex flex-wrap items-center justify-between gap-3 rounded-sm bg-ink px-4 py-3 text-white shadow-lg sm:px-5 sm:py-3.5 lg:bottom-4">
        <div className="flex items-center gap-2.5 text-xs">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              isDirty ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
            aria-hidden="true"
          />
          <span className="font-medium text-white/90">
            {isDirty ? 'Ada perubahan belum disimpan' : 'Sesuai tata letak terbitan terakhir'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {confirmResetOpen ? (
            <div className="flex items-center gap-1.5 rounded-sm border border-white/25 bg-white/10 px-2.5 py-1">
              <span className="text-xs text-white/90">Reset ke bawaan?</span>
              <button
                type="button"
                disabled={saving}
                onClick={handleResetDefault}
                className="min-h-[32px] rounded-sm bg-white px-2.5 text-xs font-semibold text-ink hover:bg-parchment"
              >
                Ya, Reset
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[32px] rounded-sm px-2 text-xs text-white/80 hover:text-white"
              >
                Batal
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex min-h-touch items-center gap-1.5 rounded-sm border border-white/30 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-white hover:bg-white/10 disabled:opacity-40"
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset Default</span>
            </button>
          )}

          <button
            type="button"
            disabled={saving}
            onClick={() => setDraftPreviewOpen(true)}
            className="inline-flex min-h-touch items-center gap-1.5 rounded-sm border border-white/30 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-white hover:bg-white/10 disabled:opacity-40"
          >
            <Eye size={14} aria-hidden="true" />
            <span>Pratinjau Draf</span>
          </button>

          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-touch items-center gap-1.5 rounded-sm border border-white/30 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-white hover:bg-white/10"
          >
            <span>Lihat Beranda</span>
            <ExternalLink size={13} aria-hidden="true" />
          </a>

          <button
            type="button"
            disabled={saving}
            onClick={() => void handlePublish()}
            className="inline-flex min-h-touch items-center justify-center rounded-sm border border-crimson bg-crimson px-5 py-2 font-display text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:border-crimson-hover hover:bg-crimson-hover disabled:opacity-40"
          >
            {saving ? 'Menyimpan...' : 'Simpan & Terbitkan'}
          </button>
        </div>
      </div>

      <HomepageDraftPreviewModal
        open={draftPreviewOpen}
        draft={draft}
        categories={categories}
        collections={collections}
        models={models}
        initialLocale={previewLocale}
        onClose={() => setDraftPreviewOpen(false)}
      />
    </div>
  );
}
