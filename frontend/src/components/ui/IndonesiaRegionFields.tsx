import { useQuery } from '@tanstack/react-query';
import type { RegionOptionDto } from '@yng/shared';
import { Check, ChevronDown, Loader2, Search } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLanguage } from '../../context/LanguageContext';
import {
  getDistricts,
  getProvinces,
  getRegencies,
  regionQueryKeys,
} from '../../services/regionService';

export interface IndonesiaRegionValue {
  provinceName: string;
  cityName: string;
  districtName: string;
  postalCode: string;
}

export interface IndonesiaRegionIds {
  provinceId: string | null;
  regencyId: string | null;
  districtId: string | null;
}

export interface IndonesiaRegionFieldsProps {
  idPrefix: string;
  value: IndonesiaRegionValue;
  onChange: (next: IndonesiaRegionValue) => void;
  onRegionIdsChange?: (ids: IndonesiaRegionIds) => void;
  disabled?: boolean;
  required?: boolean;
  enabled?: boolean;
  columns?: 1 | 2;
  labelClassName?: string;
}

function normalizeRegionCompare(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeKabPrefix(raw: string): string {
  return normalizeRegionCompare(raw).replace(/^kab\.\s+/, 'kabupaten ');
}

function findMatchingRegionOption(
  currentValue: string,
  options: readonly RegionOptionDto[]
): RegionOptionDto | null {
  const normalizedTarget = normalizeRegionCompare(currentValue);
  if (!normalizedTarget) return null;

  const exactMatch = options.find((opt) => normalizeRegionCompare(opt.name) === normalizedTarget);
  if (exactMatch) return exactMatch;

  const normalizedKabTarget = normalizeKabPrefix(currentValue);
  return options.find((opt) => normalizeKabPrefix(opt.name) === normalizedKabTarget) ?? null;
}

interface RegionComboboxProps {
  id: string;
  value: string;
  placeholder: string;
  searchPlaceholder: string;
  loadingLabel: string;
  emptyLabel: string;
  options: readonly RegionOptionDto[];
  selectedOption: RegionOptionDto | null;
  loading: boolean;
  disabled: boolean;
  onSelect: (option: RegionOptionDto) => void;
}

function RegionCombobox({
  id,
  value,
  placeholder,
  searchPlaceholder,
  loadingLabel,
  emptyLabel,
  options,
  selectedOption,
  loading,
  disabled,
  onSelect,
}: RegionComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setSearch('');
      return;
    }

    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscapeCapture = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleEscapeCapture, true);
    const frameId = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });

    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleEscapeCapture, true);
      window.cancelAnimationFrame(frameId);
    };
  }, [open]);

  const filteredOptions = useMemo(() => {
    const query = normalizeRegionCompare(search);
    if (!query) return options;
    return options.filter((opt) => normalizeRegionCompare(opt.name).includes(query));
  }, [options, search]);

  const displayText = selectedOption?.name ?? (value.trim() ? value : '');
  const listId = `${id}-listbox`;

  return (
    <div ref={containerRef} className="relative mt-1.5">
      <button
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-haspopup="listbox"
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        className={`input-sharp flex w-full items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:bg-bone disabled:text-muted ${
          displayText ? 'text-ink' : 'text-neutral-400'
        }`}
      >
        <span className="min-w-0 truncate">{displayText || placeholder}</span>
        {loading ? (
          <Loader2
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
            className="shrink-0 animate-spin text-muted"
          />
        ) : (
          <ChevronDown
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
            className={`shrink-0 text-muted transition-transform duration-150 ${
              open ? 'rotate-180 text-ink' : ''
            }`}
          />
        )}
      </button>

      {open ? (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 overflow-hidden rounded-sm border border-line bg-white shadow-lg">
          <div className="border-b border-line bg-white p-2">
            <div className="relative">
              <Search
                size={14}
                strokeWidth={1.5}
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="w-full rounded-sm border border-line bg-parchment py-1.5 pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-muted/65 focus:border-ink focus:bg-surface focus:outline-none"
              />
            </div>
          </div>

          <ul
            id={listId}
            role="listbox"
            className="max-h-56 overflow-y-auto py-1 [scrollbar-width:thin]"
          >
            {loading && options.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-muted">{loadingLabel}</li>
            ) : filteredOptions.length === 0 ? (
              <li className="px-3 py-2.5 text-xs text-muted">{emptyLabel}</li>
            ) : (
              filteredOptions.map((option) => {
                const isSelected = selectedOption?.id === option.id;
                return (
                  <li key={option.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(option);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-parchment ${
                        isSelected ? 'bg-parchment font-medium text-ink' : 'text-ink'
                      }`}
                    >
                      <span className="truncate">{option.name}</span>
                      {isSelected ? (
                        <Check
                          size={14}
                          strokeWidth={1.75}
                          aria-hidden="true"
                          className="shrink-0 text-ink"
                        />
                      ) : null}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Pemilih wilayah Indonesia berjenjang (Provinsi -> Kota/Kabupaten -> Kecamatan + Kode Pos)
 * dengan smart pre-fill case-insensitive dan fallback otomatis ke input teks manual bila API tidak terjangkau.
 */
export function IndonesiaRegionFields({
  idPrefix,
  value,
  onChange,
  onRegionIdsChange,
  disabled = false,
  required = true,
  enabled = true,
  columns = 2,
  labelClassName = 'block text-xs font-semibold text-ink',
}: IndonesiaRegionFieldsProps) {
  const { t } = useLanguage();
  const [userManualMode, setUserManualMode] = useState(false);

  const provincesQuery = useQuery({
    queryKey: regionQueryKeys.provinces,
    queryFn: getProvinces,
    enabled: enabled && !userManualMode,
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });

  const provinces = useMemo(() => provincesQuery.data ?? [], [provincesQuery.data]);
  const matchedProvince = useMemo(
    () => findMatchingRegionOption(value.provinceName, provinces),
    [provinces, value.provinceName]
  );

  const regenciesQuery = useQuery({
    queryKey: regionQueryKeys.regencies(matchedProvince?.id ?? ''),
    queryFn: () => getRegencies(matchedProvince?.id ?? ''),
    enabled: enabled && !userManualMode && Boolean(matchedProvince?.id),
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });

  const regencies = useMemo(() => regenciesQuery.data ?? [], [regenciesQuery.data]);
  const matchedRegency = useMemo(
    () => findMatchingRegionOption(value.cityName, regencies),
    [regencies, value.cityName]
  );

  const districtsQuery = useQuery({
    queryKey: regionQueryKeys.districts(matchedRegency?.id ?? ''),
    queryFn: () => getDistricts(matchedRegency?.id ?? ''),
    enabled: enabled && !userManualMode && Boolean(matchedRegency?.id),
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });

  const districts = useMemo(() => districtsQuery.data ?? [], [districtsQuery.data]);
  const matchedDistrict = useMemo(
    () => findMatchingRegionOption(value.districtName, districts),
    [districts, value.districtName]
  );

  useEffect(() => {
    onRegionIdsChange?.({
      provinceId: matchedProvince?.id ?? null,
      regencyId: matchedRegency?.id ?? null,
      districtId: matchedDistrict?.id ?? null,
    });
  }, [matchedProvince?.id, matchedRegency?.id, matchedDistrict?.id, onRegionIdsChange]);

  const hasRegionApiError =
    !userManualMode && (provincesQuery.isError || regenciesQuery.isError || districtsQuery.isError);
  const isManualMode = userManualMode || hasRegionApiError;

  function handleToggleMode() {
    if (isManualMode) {
      setUserManualMode(false);
      if (provincesQuery.isError) void provincesQuery.refetch();
      if (regenciesQuery.isError && matchedProvince) void regenciesQuery.refetch();
      if (districtsQuery.isError && matchedRegency) void districtsQuery.refetch();
      return;
    }
    setUserManualMode(true);
  }

  const gridClass =
    columns === 1 ? 'grid grid-cols-1 gap-4' : 'grid grid-cols-1 gap-4 sm:grid-cols-2';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-sans text-[11px] font-semibold uppercase tracking-[0.08em] text-muted">
          {t('region.province')} / {t('region.city')} / {t('region.district')}
        </span>
        <button
          type="button"
          onClick={handleToggleMode}
          disabled={disabled}
          className="text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline disabled:opacity-40"
        >
          {isManualMode ? t('region.chooseFromList') : t('region.typeManually')}
        </button>
      </div>

      {hasRegionApiError ? (
        <p className="rounded-sm border border-line bg-parchment px-3 py-2 text-xs leading-relaxed text-ink-muted">
          {t('region.fallbackNotice')}
        </p>
      ) : null}

      <div className={gridClass}>
        <div>
          <label htmlFor={`${idPrefix}-province`} className={labelClassName}>
            {t('region.province')}
          </label>
          {isManualMode ? (
            <input
              id={`${idPrefix}-province`}
              type="text"
              required={required}
              maxLength={100}
              disabled={disabled}
              value={value.provinceName}
              onChange={(event) => onChange({ ...value, provinceName: event.target.value })}
              placeholder={t('region.provincePlaceholder')}
              className="input-sharp mt-1.5"
            />
          ) : (
            <RegionCombobox
              id={`${idPrefix}-province`}
              value={value.provinceName}
              placeholder={t('region.selectProvince')}
              searchPlaceholder={t('region.searchPlaceholder')}
              loadingLabel={t('region.loading')}
              emptyLabel={t('region.noResults')}
              options={provinces}
              selectedOption={matchedProvince}
              loading={provincesQuery.isLoading}
              disabled={disabled}
              onSelect={(option) =>
                onChange({
                  ...value,
                  provinceName: option.name,
                  cityName: '',
                  districtName: '',
                })
              }
            />
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-city`} className={labelClassName}>
            {t('region.city')}
          </label>
          {isManualMode ? (
            <input
              id={`${idPrefix}-city`}
              type="text"
              required={required}
              maxLength={100}
              disabled={disabled}
              value={value.cityName}
              onChange={(event) => onChange({ ...value, cityName: event.target.value })}
              placeholder={t('region.cityPlaceholder')}
              className="input-sharp mt-1.5"
            />
          ) : (
            <RegionCombobox
              id={`${idPrefix}-city`}
              value={value.cityName}
              placeholder={
                matchedProvince ? t('region.selectCity') : t('region.selectProvinceFirst')
              }
              searchPlaceholder={t('region.searchPlaceholder')}
              loadingLabel={t('region.loading')}
              emptyLabel={t('region.noResults')}
              options={regencies}
              selectedOption={matchedRegency}
              loading={regenciesQuery.isLoading}
              disabled={disabled || !matchedProvince}
              onSelect={(option) =>
                onChange({
                  ...value,
                  cityName: option.name,
                  districtName: '',
                })
              }
            />
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-district`} className={labelClassName}>
            {t('region.district')}
          </label>
          {isManualMode ? (
            <input
              id={`${idPrefix}-district`}
              type="text"
              required={required}
              maxLength={100}
              disabled={disabled}
              value={value.districtName}
              onChange={(event) => onChange({ ...value, districtName: event.target.value })}
              placeholder={t('region.districtPlaceholder')}
              className="input-sharp mt-1.5"
            />
          ) : (
            <RegionCombobox
              id={`${idPrefix}-district`}
              value={value.districtName}
              placeholder={
                matchedRegency ? t('region.selectDistrict') : t('region.selectCityFirst')
              }
              searchPlaceholder={t('region.searchPlaceholder')}
              loadingLabel={t('region.loading')}
              emptyLabel={t('region.noResults')}
              options={districts}
              selectedOption={matchedDistrict}
              loading={districtsQuery.isLoading}
              disabled={disabled || !matchedRegency}
              onSelect={(option) =>
                onChange({
                  ...value,
                  districtName: option.name,
                })
              }
            />
          )}
        </div>

        <div>
          <label htmlFor={`${idPrefix}-postal`} className={labelClassName}>
            {t('region.postalCode')}
          </label>
          <input
            id={`${idPrefix}-postal`}
            type="text"
            inputMode="numeric"
            required={required}
            maxLength={5}
            disabled={disabled}
            value={value.postalCode}
            onChange={(event) =>
              onChange({
                ...value,
                postalCode: event.target.value.replace(/\D/g, '').slice(0, 5),
              })
            }
            placeholder={t('region.postalCodePlaceholder')}
            className="input-sharp tabular-price mt-1.5"
          />
        </div>
      </div>
    </div>
  );
}
