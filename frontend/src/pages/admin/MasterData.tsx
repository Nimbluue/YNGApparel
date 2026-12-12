import { motion } from 'framer-motion';
import { useState } from 'react';
import { TAB_SPRING } from '../../utils/motion';
import CategoriesCollectionsTab from './master/CategoriesCollectionsTab';
import FabricsTab from './master/FabricsTab';
import ModelsTab from './master/ModelsTab';
import PricelistMatrixTab from './master/PricelistMatrixTab';
import PrintSizesTab from './master/PrintSizesTab';
import SizesTab from './master/SizesTab';

type MasterTabKey =
  'models' | 'categories-collections' | 'fabrics' | 'sizes' | 'print-sizes' | 'pricelist-extras';

const MASTER_TABS: ReadonlyArray<{ key: MasterTabKey; label: string }> = [
  { key: 'models', label: 'Bank Model' },
  { key: 'categories-collections', label: 'Kategori & Koleksi' },
  { key: 'fabrics', label: 'Bahan & Warna' },
  { key: 'sizes', label: 'Ukuran' },
  { key: 'print-sizes', label: 'Ukuran Sablon' },
  { key: 'pricelist-extras', label: 'Matriks Harga & Extra' },
];

export default function MasterData() {
  const [activeTab, setActiveTab] = useState<MasterTabKey>('models');
  const [includeInactive, setIncludeInactive] = useState(false);

  return (
    <div className="space-y-6">
      <section className="border-b border-line pb-0">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">Ruang Produksi · Katalog &amp; Harga</p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-ink sm:text-4xl">
              Master Data
            </h1>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted">
              Perubahan harga hanya berlaku untuk pesanan baru.
            </p>
          </div>

          {activeTab !== 'models' ? (
            <label className="inline-flex min-h-touch shrink-0 cursor-pointer items-center gap-2.5 rounded-[2px] border border-line bg-surface px-4 py-2 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={includeInactive}
                onChange={(event) => setIncludeInactive(event.target.checked)}
                className="h-4 w-4 accent-crimson"
              />
              <span>Tampilkan Nonaktif</span>
            </label>
          ) : null}
        </div>

        <div
          role="tablist"
          aria-label="Kategori master data"
          className="mt-6 flex gap-1 overflow-x-auto pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {MASTER_TABS.map((tab) => {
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
                    layoutId="master-tab-indicator"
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

      {activeTab === 'models' ? (
        <ModelsTab includeInactive={includeInactive} onChangeIncludeInactive={setIncludeInactive} />
      ) : null}
      {activeTab === 'categories-collections' ? (
        <CategoriesCollectionsTab includeInactive={includeInactive} />
      ) : null}
      {activeTab === 'fabrics' ? <FabricsTab includeInactive={includeInactive} /> : null}
      {activeTab === 'sizes' ? <SizesTab includeInactive={includeInactive} /> : null}
      {activeTab === 'print-sizes' ? <PrintSizesTab includeInactive={includeInactive} /> : null}
      {activeTab === 'pricelist-extras' ? (
        <PricelistMatrixTab includeInactive={includeInactive} />
      ) : null}
    </div>
  );
}
