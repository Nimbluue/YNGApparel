import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DEFAULT_HOMEPAGE_CONFIG,
  DEFAULT_SHIPPING_CONFIG,
  MODEL_COLOR_MODE,
  PAYMENT_SCHEME,
  PRINT_POSITION,
  toPublicShippingConfig,
  type PaymentScheme,
  type PricingQuoteRequestDto,
  type PricingQuoteResponseDto,
  type PublicCatalogConfigDto,
  type PublicGarmentModelDto,
  type UpsertCartItemRequestDto,
} from '@yng/shared';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Ruler, Search, Shirt, SlidersHorizontal, Star, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ModelReviewsSection } from '../../components/catalog/ModelReviewsSection';
import { ColorPicker } from '../../components/custom-lab/ColorPicker';
import { PriceSummary } from '../../components/custom-lab/PriceSummary';
import { PrintSpotPicker } from '../../components/custom-lab/PrintSpotPicker';
import {
  pickNextAvailablePrintPosition,
  type PrintSpotDraft,
} from '../../components/custom-lab/printSpotHelpers';
import { SizeMatrix } from '../../components/custom-lab/SizeMatrix';
import { ScrollReveal } from '../../components/motion/MotionPrimitives';
import { EditorialBackBar } from '../../components/ui/EditorialBackBar';
import { EditorialButton } from '../../components/ui/EditorialButton';
import { SizeChartModal } from '../../components/ui/SizeChartModal';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { IconTooltip } from '../../components/ui/IconTooltip';
import { CardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { WishlistHeartButton } from '../../components/ui/WishlistHeartButton';
import { useToast } from '../../components/ui/toastContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import {
  catalogQueryKeys,
  getCatalogCategories,
  getCatalogConfig,
  getCatalogModelBySlug,
  getCatalogModels,
  getCatalogPricelist,
  getCatalogPrintSizes,
  getCatalogSizes,
} from '../../services/catalogService';
import {
  addCartItem,
  cartQueryKeys,
  getCartItems,
  updateCartItem,
  uploadDesignFile,
} from '../../services/cartService';
import { requestPricingQuote } from '../../services/pricingService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah } from '../../utils/formatRupiah';
import {
  getLocalizedPrintPositionLabel,
  localizeProductionEstimate,
} from '../../utils/localizedLabels';
import { findMatchingColorVariant } from '../../utils/modelColors';
import {
  DRAWER_TRANSITION,
  IMAGE_CROSSFADE_TRANSITION,
  PANEL_TRANSITION,
  TAB_SPRING,
} from '../../utils/motion';
import { estimateCustomLabPricing, resolveActivePaymentScheme } from '../../utils/pricing';
import { rememberViewedModel } from '../../utils/recentlyViewed';
import { openWaLink } from '../../utils/whatsapp';

type IncompleteSection = 'fabric' | 'color' | 'size' | 'print';
type PickerFilterKey = 'all' | 'basic' | string;

function isBasicPlainModel(model: PublicGarmentModelDto): boolean {
  const collectionSlug = model.collection?.slug?.toLowerCase() ?? '';
  if (collectionSlug === 'basic-series' || collectionSlug === 'basic-logo-series') {
    return true;
  }
  return (
    /\bbasic\b|\bpolos\b|\bplain\b/i.test(model.name) ||
    /\bbasic\b/i.test(model.collection?.name ?? '')
  );
}

const DRAFT_STORAGE_KEY = 'yng_custom_lab_draft_v1';
const HEX_COLOR_REGEX = /^#[0-9A-Fa-f]{6}$/;
const ALLOWED_DESIGN_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'svg', 'pdf']);

interface CustomLabDraft {
  modelId: number | null;
  fabricId: number | null;
  isCustomColor: boolean;
  fabricColorId: number | null;
  selectedColorVariantId: string | null;
  customColorName: string;
  customColorHex: string;
  quantities: Record<number, number>;
  prints: PrintSpotDraft[];
  productionNotes: string;
  paymentScheme: PaymentScheme;
}

const DEFAULT_DRAFT: CustomLabDraft = {
  modelId: null,
  fabricId: null,
  isCustomColor: false,
  fabricColorId: null,
  selectedColorVariantId: null,
  customColorName: '',
  customColorHex: '',
  quantities: {},
  prints: [],
  productionNotes: '',
  paymentScheme: PAYMENT_SCHEME.FULL,
};

const FALLBACK_CONFIG: PublicCatalogConfigDto = {
  storeName: 'YNG Apparel',
  adminWhatsapp: '6280000000000',
  dpPercent: 70,
  dpMinQty: 12,
  productionEstimateText: '7-14 hari kerja',
  maxDesignFileMb: 20,
  homepageConfig: DEFAULT_HOMEPAGE_CONFIG,
  shippingConfig: toPublicShippingConfig(DEFAULT_SHIPPING_CONFIG),
};

function readInitialDraft(): CustomLabDraft {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<CustomLabDraft>;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_DRAFT;

    const quantities: Record<number, number> = {};
    if (parsed.quantities && typeof parsed.quantities === 'object') {
      for (const [key, value] of Object.entries(parsed.quantities)) {
        const sizeId = Number(key);
        const qty = typeof value === 'number' ? Math.floor(value) : 0;
        if (Number.isInteger(sizeId) && sizeId > 0 && qty > 0) {
          quantities[sizeId] = qty;
        }
      }
    }

    const validPositions = new Set<string>(Object.values(PRINT_POSITION));
    const prints: PrintSpotDraft[] = Array.isArray(parsed.prints)
      ? parsed.prints
          .filter((spot): spot is PrintSpotDraft => Boolean(spot && typeof spot === 'object'))
          .map((spot) => ({
            key: typeof spot.key === 'string' && spot.key ? spot.key : crypto.randomUUID(),
            printPosition: validPositions.has(spot.printPosition)
              ? spot.printPosition
              : PRINT_POSITION.FRONT_CHEST,
            printSizeId:
              typeof spot.printSizeId === 'number' && Number.isInteger(spot.printSizeId)
                ? spot.printSizeId
                : null,
            needsDesignHelp: Boolean(spot.needsDesignHelp),
            fileRef: typeof spot.fileRef === 'string' && spot.fileRef ? spot.fileRef : null,
            fileName: typeof spot.fileName === 'string' && spot.fileName ? spot.fileName : null,
            width: typeof spot.width === 'number' ? spot.width : null,
            height: typeof spot.height === 'number' ? spot.height : null,
          }))
      : [];

    return {
      modelId:
        typeof parsed.modelId === 'number' && Number.isInteger(parsed.modelId)
          ? parsed.modelId
          : null,
      fabricId:
        typeof parsed.fabricId === 'number' && Number.isInteger(parsed.fabricId)
          ? parsed.fabricId
          : null,
      isCustomColor: Boolean(parsed.isCustomColor),
      fabricColorId:
        typeof parsed.fabricColorId === 'number' && Number.isInteger(parsed.fabricColorId)
          ? parsed.fabricColorId
          : null,
      selectedColorVariantId:
        typeof parsed.selectedColorVariantId === 'string' && parsed.selectedColorVariantId
          ? parsed.selectedColorVariantId
          : null,
      customColorName: typeof parsed.customColorName === 'string' ? parsed.customColorName : '',
      customColorHex: typeof parsed.customColorHex === 'string' ? parsed.customColorHex : '',
      quantities,
      prints,
      productionNotes:
        typeof parsed.productionNotes === 'string' ? parsed.productionNotes.slice(0, 500) : '',
      paymentScheme:
        parsed.paymentScheme === PAYMENT_SCHEME.DP ? PAYMENT_SCHEME.DP : PAYMENT_SCHEME.FULL,
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

function saveDraftToSessionStorage(draft: CustomLabDraft): void {
  try {
    window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // Abaikan jika sessionStorage diblokir browser
  }
}

export default function CustomLab() {
  const { isGuest } = useAuth();
  const { locale, t, pick } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedModelSlug = searchParams.get('model');
  const requestedColorQuery = searchParams.get('color');
  const editCartItemUuid = searchParams.get('edit');
  const { toast } = useToast();

  const [draft, setDraft] = useState<CustomLabDraft>(() => readInitialDraft());
  const [serverQuote, setServerQuote] = useState<PricingQuoteResponseDto | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [uploadFeedbackBySpotKey, setUploadFeedbackBySpotKey] = useState<Record<string, string>>(
    {}
  );
  const [uploadingSpotKey, setUploadingSpotKey] = useState<string | null>(null);
  const [highlightedSection, setHighlightedSection] = useState<IncompleteSection | null>(null);
  const [switcherDrawerOpen, setSwitcherDrawerOpen] = useState(false);
  const [pickerFilter, setPickerFilter] = useState<PickerFilterKey>('all');
  const [pickerSearch, setPickerSearch] = useState('');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  useBodyScrollLock(switcherDrawerOpen);
  useEscapeKey(switcherDrawerOpen, () => setSwitcherDrawerOpen(false));
  const [notesExpanded, setNotesExpanded] = useState(
    () => readInitialDraft().productionNotes.trim().length > 0
  );

  const hydratedEditUuidRef = useRef<string | null>(null);
  const pendingColorQueryRef = useRef<string | null>(requestedColorQuery);
  const quoteRequestIdRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);
  const fabricSectionRef = useRef<HTMLElement>(null);
  const colorSectionRef = useRef<HTMLElement>(null);
  const sizeSectionRef = useRef<HTMLElement>(null);
  const printSectionRef = useRef<HTMLElement>(null);
  const highlightTimerRef = useRef<number | null>(null);

  const focusIncompleteSection = useCallback((section: IncompleteSection) => {
    const refMap: Record<IncompleteSection, HTMLElement | null> = {
      fabric: fabricSectionRef.current,
      color: colorSectionRef.current,
      size: sizeSectionRef.current,
      print: printSectionRef.current,
    };
    const targetEl = refMap[section];
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setHighlightedSection(section);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSection(null);
      highlightTimerRef.current = null;
    }, 1800);
  }, []);

  const modelsQuery = useQuery({
    queryKey: catalogQueryKeys.models,
    queryFn: getCatalogModels,
  });

  const categoriesQuery = useQuery({
    queryKey: catalogQueryKeys.categories,
    queryFn: getCatalogCategories,
  });

  const sizesQuery = useQuery({
    queryKey: catalogQueryKeys.sizes,
    queryFn: getCatalogSizes,
  });

  const printSizesQuery = useQuery({
    queryKey: catalogQueryKeys.printSizes,
    queryFn: getCatalogPrintSizes,
  });

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
  });

  const pricelistQuery = useQuery({
    queryKey: catalogQueryKeys.pricelist,
    queryFn: getCatalogPricelist,
    staleTime: 5 * 60_000,
  });

  const editCartQuery = useQuery({
    queryKey: cartQueryKeys.items,
    queryFn: getCartItems,
    enabled: Boolean(editCartItemUuid) && !isGuest,
  });

  useEffect(() => {
    if (!editCartItemUuid || !editCartQuery.data) return;
    if (hydratedEditUuidRef.current === editCartItemUuid) return;

    const targetItem = editCartQuery.data.items.find(
      (item) => item.cartItemUuid === editCartItemUuid
    );
    if (!targetItem) {
      hydratedEditUuidRef.current = editCartItemUuid;
      toast(
        pick(
          'Item keranjang yang akan diubah tidak ditemukan.',
          'The cart item to edit was not found.'
        ),
        'warn'
      );
      return;
    }

    const quantities: Record<number, number> = {};
    for (const s of targetItem.config.sizes) {
      if (s.qty > 0) {
        quantities[s.sizeId] = s.qty;
      }
    }

    const targetModel = (modelsQuery.data ?? []).find((m) => m.id === targetItem.modelId) ?? null;
    const matchedVariant =
      targetModel &&
      targetModel.colorMode === MODEL_COLOR_MODE.VARIANTS &&
      !targetItem.config.isCustomColor
        ? findMatchingColorVariant(targetModel.colorVariants, targetItem.config.colorName)
        : null;

    if (
      !matchedVariant &&
      !targetItem.config.isCustomColor &&
      targetItem.config.fabricColorId === null &&
      targetItem.config.colorName
    ) {
      pendingColorQueryRef.current = targetItem.config.colorName;
    }

    hydratedEditUuidRef.current = editCartItemUuid;
    setNotesExpanded(Boolean(targetItem.config.productionNotes?.trim()));
    setServerQuote(null);
    setQuoteError(null);
    setDraft({
      modelId: targetItem.modelId,
      fabricId: targetItem.fabricId,
      isCustomColor: targetItem.config.isCustomColor,
      fabricColorId: targetItem.config.fabricColorId,
      selectedColorVariantId: matchedVariant?.id ?? null,
      customColorName: targetItem.config.colorName ?? '',
      customColorHex: targetItem.config.colorHex ?? '',
      quantities,
      prints: targetItem.config.prints.map((p) => ({
        key: crypto.randomUUID(),
        printPosition: p.printPosition,
        printSizeId: p.printSizeId,
        needsDesignHelp: p.needsDesignHelp,
        fileRef: p.fileRef,
        fileName: p.fileName,
        width: null,
        height: null,
      })),
      productionNotes: targetItem.config.productionNotes ?? '',
      paymentScheme: PAYMENT_SCHEME.FULL,
    });
  }, [editCartItemUuid, editCartQuery.data, modelsQuery.data, toast, pick]);

  const models = useMemo(() => modelsQuery.data ?? [], [modelsQuery.data]);
  const categories = useMemo(
    () => [...(categoriesQuery.data ?? [])].sort((a, b) => a.sortOrder - b.sortOrder),
    [categoriesQuery.data]
  );

  const filteredPickerModels = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return models.filter((model) => {
      if (pickerFilter === 'basic' && !isBasicPlainModel(model)) {
        return false;
      }
      if (
        pickerFilter !== 'all' &&
        pickerFilter !== 'basic' &&
        model.category?.slug !== pickerFilter
      ) {
        return false;
      }
      if (!q) return true;
      const haystack = `${model.name} ${model.slug} ${model.category?.name ?? ''} ${
        model.collection?.name ?? ''
      }`.toLowerCase();
      return haystack.includes(q);
    });
  }, [models, pickerFilter, pickerSearch]);

  const showPickerStep =
    !editCartItemUuid &&
    (!requestedModelSlug?.trim() ||
      (models.length > 0 && !models.some((m) => m.slug === requestedModelSlug)));
  const sizes = useMemo(() => sizesQuery.data ?? [], [sizesQuery.data]);
  const printSizes = useMemo(() => printSizesQuery.data ?? [], [printSizesQuery.data]);
  const config = configQuery.data ?? FALLBACK_CONFIG;

  const selectedModel = useMemo(
    () => models.find((m) => m.id === draft.modelId) ?? null,
    [models, draft.modelId]
  );

  useEffect(() => {
    if (selectedModel) {
      rememberViewedModel(selectedModel);
    }
  }, [selectedModel]);

  const selectedModelIndex = useMemo(() => {
    if (!selectedModel) return 0;
    const idx = models.findIndex((m) => m.id === selectedModel.id);
    return idx >= 0 ? idx : 0;
  }, [models, selectedModel]);

  const modelDetailQuery = useQuery({
    queryKey: catalogQueryKeys.modelDetail(selectedModel?.slug ?? ''),
    queryFn: () => getCatalogModelBySlug(selectedModel!.slug),
    enabled: Boolean(selectedModel?.slug),
  });

  const availableFabrics = useMemo(
    () => modelDetailQuery.data?.fabrics ?? [],
    [modelDetailQuery.data]
  );

  const isModelDetailSynced = Boolean(
    selectedModel && modelDetailQuery.data && modelDetailQuery.data.id === selectedModel.id
  );
  const singleCompatibleFabric =
    isModelDetailSynced && availableFabrics.length === 1 ? availableFabrics[0]! : null;

  const selectedFabric = useMemo(
    () => availableFabrics.find((f) => f.id === draft.fabricId) ?? singleCompatibleFabric ?? null,
    [availableFabrics, draft.fabricId, singleCompatibleFabric]
  );

  const activeModel = (isModelDetailSynced ? modelDetailQuery.data : null) ?? selectedModel;
  const activeColorMode = activeModel?.colorMode ?? MODEL_COLOR_MODE.FABRIC_PRESET;
  const activeColorVariants = useMemo(
    () => (activeModel?.colorVariants ?? []).filter((variant) => variant.isActive),
    [activeModel?.colorVariants]
  );
  const selectedVariant = useMemo(
    () =>
      activeColorVariants.find((variant) => variant.id === draft.selectedColorVariantId) ??
      activeColorVariants[0] ??
      null,
    [activeColorVariants, draft.selectedColorVariantId]
  );
  const activeMainImageUrl = useMemo(() => {
    if (activeColorMode === MODEL_COLOR_MODE.VARIANTS && !draft.isCustomColor) {
      return selectedVariant?.imageUrl ?? activeModel?.imageUrl ?? null;
    }
    return activeModel?.imageUrl ?? null;
  }, [activeColorMode, draft.isCustomColor, selectedVariant?.imageUrl, activeModel?.imageUrl]);

  const activeCategory = modelDetailQuery.data?.category ?? selectedModel?.category ?? null;
  const sizeChartImageUrl = activeCategory?.sizeChartImageUrl ?? null;

  // Sinkronkan draft ke sessionStorage agar tidak hilang saat Guest pindah ke /login
  useEffect(() => {
    saveDraftToSessionStorage(draft);
  }, [draft]);

  // Tangkap ?color= jika diperbarui dari navigasi dan bersihkan param URL
  useEffect(() => {
    if (!requestedColorQuery) return;
    pendingColorQueryRef.current = requestedColorQuery;
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('color');
        return next;
      },
      { replace: true }
    );
  }, [requestedColorQuery, setSearchParams]);

  // Sinkronkan model dari parameter ?model=<slug> tanpa menimpa mode Pilih Model bila tidak ada query
  useEffect(() => {
    if (models.length === 0 || !requestedModelSlug) return;

    const matched = models.find((m) => m.slug === requestedModelSlug);
    if (!matched) return;

    const matchedVariant =
      matched.colorMode === MODEL_COLOR_MODE.VARIANTS
        ? findMatchingColorVariant(matched.colorVariants, pendingColorQueryRef.current)
        : null;

    if (matched.id === draft.modelId) {
      if (matchedVariant && draft.selectedColorVariantId !== matchedVariant.id) {
        pendingColorQueryRef.current = null;
        setServerQuote(null);
        setDraft((prev) => ({
          ...prev,
          isCustomColor: false,
          fabricColorId: null,
          selectedColorVariantId: matchedVariant.id,
          customColorName: '',
          customColorHex: '',
        }));
      }
      return;
    }

    if (matchedVariant) {
      pendingColorQueryRef.current = null;
    }
    setServerQuote(null);
    setQuoteError(null);
    setDraft((prev) => ({
      ...prev,
      modelId: matched.id,
      fabricId: null,
      isCustomColor: false,
      fabricColorId: null,
      selectedColorVariantId:
        matched.colorMode === MODEL_COLOR_MODE.VARIANTS
          ? (matchedVariant?.id ?? matched.colorVariants.find((v) => v.isActive)?.id ?? null)
          : null,
      customColorName: '',
      customColorHex: '',
    }));
  }, [models, draft.modelId, draft.selectedColorVariantId, requestedModelSlug]);

  // Otomatis pilih varian warna aktif pertama (atau yang cocok dari ?color=) untuk mode VARIANTS
  useEffect(() => {
    if (!activeModel || activeColorMode !== MODEL_COLOR_MODE.VARIANTS) return;
    if (activeColorVariants.length === 0) {
      if (draft.selectedColorVariantId !== null) {
        setDraft((prev) => ({ ...prev, selectedColorVariantId: null }));
      }
      return;
    }

    if (pendingColorQueryRef.current) {
      const matched = findMatchingColorVariant(activeColorVariants, pendingColorQueryRef.current);
      pendingColorQueryRef.current = null;
      if (matched) {
        setDraft((prev) => ({
          ...prev,
          isCustomColor: false,
          fabricColorId: null,
          selectedColorVariantId: matched.id,
          customColorName: '',
          customColorHex: '',
        }));
        setServerQuote(null);
        return;
      }
    }

    if (
      !draft.isCustomColor &&
      (!draft.selectedColorVariantId ||
        !activeColorVariants.some((variant) => variant.id === draft.selectedColorVariantId))
    ) {
      setDraft((prev) => ({
        ...prev,
        selectedColorVariantId: activeColorVariants[0]!.id,
      }));
    }
  }, [
    activeModel,
    activeColorMode,
    activeColorVariants,
    draft.isCustomColor,
    draft.selectedColorVariantId,
  ]);

  // Validasi ulang & otomatis pilih jika model hanya memiliki 1 bahan kompatibel
  useEffect(() => {
    if (!selectedModel || !modelDetailQuery.data) return;
    if (modelDetailQuery.data.id !== selectedModel.id) return;

    const modelFabrics = modelDetailQuery.data.fabrics;
    const isPresetMode =
      (modelDetailQuery.data.colorMode ?? MODEL_COLOR_MODE.FABRIC_PRESET) ===
      MODEL_COLOR_MODE.FABRIC_PRESET;

    if (modelFabrics.length === 1) {
      const onlyFabric = modelFabrics[0]!;
      if (draft.fabricId !== onlyFabric.id) {
        setDraft((prev) => ({
          ...prev,
          fabricId: onlyFabric.id,
          ...(isPresetMode
            ? {
                isCustomColor: false,
                fabricColorId: null,
                customColorName: '',
                customColorHex: '',
              }
            : {}),
        }));
        setServerQuote(null);
      }
      return;
    }

    if (draft.fabricId !== null && !modelFabrics.some((f) => f.id === draft.fabricId)) {
      setDraft((prev) => ({
        ...prev,
        fabricId: null,
        ...(isPresetMode
          ? {
              isCustomColor: false,
              fabricColorId: null,
              customColorName: '',
              customColorHex: '',
            }
          : {}),
      }));
      setServerQuote(null);
    }
  }, [selectedModel, modelDetailQuery.data, draft.fabricId]);

  // Validasi ulang preset warna bila bahan dimuat ulang (hanya mode FABRIC_PRESET)
  useEffect(() => {
    if (activeColorMode !== MODEL_COLOR_MODE.FABRIC_PRESET) return;
    if (!selectedFabric || draft.isCustomColor) return;
    if (
      draft.fabricColorId !== null &&
      !selectedFabric.colors.some((c) => c.id === draft.fabricColorId)
    ) {
      setDraft((prev) => ({
        ...prev,
        fabricColorId: null,
      }));
      setServerQuote(null);
    }
  }, [activeColorMode, selectedFabric, draft.isCustomColor, draft.fabricColorId]);

  const selectedPrintSizes = useMemo(() => {
    const map = new Map(printSizes.map((ps) => [ps.id, ps]));
    return draft.prints
      .map((spot) => (spot.printSizeId !== null ? map.get(spot.printSizeId) : undefined))
      .filter((ps): ps is NonNullable<typeof ps> => Boolean(ps));
  }, [draft.prints, printSizes]);

  const activeFabricPricelist = useMemo(() => {
    if (!selectedFabric || !pricelistQuery.data) return null;
    return pricelistQuery.data.fabrics.find((f) => f.fabricId === selectedFabric.id) ?? null;
  }, [selectedFabric, pricelistQuery.data]);

  const activeUnisexChart = useMemo(() => {
    const charts = pricelistQuery.data?.unisexSizeCharts;
    if (!charts) return null;
    const key = activeCategory?.name ?? activeFabricPricelist?.categoryName ?? '';
    return key ? (charts[key] ?? null) : null;
  }, [pricelistQuery.data, activeCategory?.name, activeFabricPricelist?.categoryName]);

  const hasAnySizeGuide = Boolean(
    sizeChartImageUrl ||
    (activeFabricPricelist && activeFabricPricelist.sizeChartRows.length > 0) ||
    activeUnisexChart
  );

  const localEstimate = useMemo(
    () =>
      estimateCustomLabPricing({
        model: selectedModel,
        fabric: selectedFabric,
        sizes,
        quantities: draft.quantities,
        selectedPrintSizes,
        config,
        fabricPricelist: activeFabricPricelist,
        printWholesale12Plus: pricelistQuery.data?.printWholesale12Plus,
      }),
    [
      selectedModel,
      selectedFabric,
      sizes,
      draft.quantities,
      selectedPrintSizes,
      config,
      activeFabricPricelist,
      pricelistQuery.data?.printWholesale12Plus,
    ]
  );

  // Reset pilihan pembayaran ke FULL secara otomatis bila qty di bawah ambang dpMinQty
  useEffect(() => {
    const activeMinQty = serverQuote?.dpMinQty ?? config.dpMinQty;
    const isEligible = localEstimate.totalQty >= activeMinQty;
    if (!isEligible && draft.paymentScheme === PAYMENT_SCHEME.DP) {
      setDraft((prev) => ({
        ...prev,
        paymentScheme: resolveActivePaymentScheme(prev.paymentScheme, false),
      }));
    }
  }, [localEstimate.totalQty, serverQuote?.dpMinQty, config.dpMinQty, draft.paymentScheme]);

  // Bangun payload POST /api/pricing/quote bila seluruh field wajib lengkap
  const quotePayload = useMemo<PricingQuoteRequestDto | null>(() => {
    if (!selectedModel || !selectedFabric) return null;

    const sizeEntries = sizes
      .map((size) => ({
        sizeId: size.id,
        qty: Math.max(0, Math.floor(draft.quantities[size.id] ?? 0)),
      }))
      .filter((entry) => entry.qty > 0);

    if (sizeEntries.length === 0) return null;

    if (draft.isCustomColor) {
      const trimmedName = draft.customColorName.trim();
      const trimmedHex = draft.customColorHex.trim();
      if (!trimmedName) return null;
      if (trimmedHex.length > 0 && !HEX_COLOR_REGEX.test(trimmedHex)) return null;
    } else if (activeColorMode === MODEL_COLOR_MODE.FIXED) {
      // Warna bawaan model FIXED bersifat otomatis tanpa wajib memilih warna terpisah.
    } else if (activeColorMode === MODEL_COLOR_MODE.VARIANTS) {
      if (!selectedVariant) return null;
    } else if (!draft.fabricColorId) {
      return null;
    }

    if (draft.prints.some((spot) => spot.printSizeId === null)) {
      return null;
    }

    const fixedColorName = activeModel?.defaultColorName?.trim() || 'Sesuai Foto Model';
    const fixedColorHex = activeModel?.defaultColorHex?.trim().toUpperCase() || null;

    const colorPayload = draft.isCustomColor
      ? {
          isCustomColor: true,
          colorName: draft.customColorName.trim(),
          ...(draft.customColorHex.trim()
            ? { colorHex: draft.customColorHex.trim().toUpperCase() }
            : {}),
        }
      : activeColorMode === MODEL_COLOR_MODE.FIXED
        ? {
            isCustomColor: false,
            colorName: fixedColorName,
            ...(fixedColorHex ? { colorHex: fixedColorHex } : {}),
          }
        : activeColorMode === MODEL_COLOR_MODE.VARIANTS
          ? {
              isCustomColor: false,
              colorName: selectedVariant!.name,
              colorHex: selectedVariant!.hexCode,
            }
          : {
              isCustomColor: false,
              fabricColorId: draft.fabricColorId!,
            };

    return {
      items: [
        {
          modelId: selectedModel.id,
          fabricId: selectedFabric.id,
          ...colorPayload,
          sizes: sizeEntries,
          prints: draft.prints.map((spot) => ({
            printSizeId: spot.printSizeId!,
            printPosition: spot.printPosition,
          })),
        },
      ],
    };
  }, [
    selectedModel,
    selectedFabric,
    activeModel?.defaultColorHex,
    activeModel?.defaultColorName,
    activeColorMode,
    selectedVariant,
    sizes,
    draft.quantities,
    draft.isCustomColor,
    draft.customColorName,
    draft.customColorHex,
    draft.fabricColorId,
    draft.prints,
  ]);

  const quoteMutation = useMutation({
    mutationFn: async (vars: { payload: PricingQuoteRequestDto; signal: AbortSignal }) =>
      requestPricingQuote(vars.payload, vars.signal),
  });

  const { mutateAsync: fetchQuoteAsync } = quoteMutation;

  useEffect(() => {
    if (!quotePayload || localEstimate.unavailableErrors.length > 0) {
      abortControllerRef.current?.abort();
      setServerQuote(null);
      setQuoteError(localEstimate.unavailableErrors[0] ?? null);
      return;
    }

    const requestId = ++quoteRequestIdRef.current;
    const timer = window.setTimeout(() => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      void fetchQuoteAsync({ payload: quotePayload, signal: controller.signal })
        .then((quoteData) => {
          if (quoteRequestIdRef.current !== requestId) return;
          setServerQuote(quoteData);
          setQuoteError(null);
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted || quoteRequestIdRef.current !== requestId) return;
          const parsed = extractApiError(
            err,
            pick('Gagal menghitung harga dari server.', 'Failed to calculate quote from server.')
          );
          setServerQuote(null);
          setQuoteError(parsed.message);
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [quotePayload, localEstimate.unavailableErrors, fetchQuoteAsync, pick]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleSelectModel = useCallback(
    (modelId: number, options?: { scrollToTop?: boolean }) => {
      const nextModel = models.find((m) => m.id === modelId) ?? null;
      if (!nextModel) return;

      setServerQuote(null);
      setQuoteError(null);
      setSwitcherDrawerOpen(false);
      setDraft((prev) => {
        if (prev.modelId === modelId) return prev;
        return {
          ...prev,
          modelId,
          fabricId: null,
          isCustomColor: false,
          fabricColorId: null,
          selectedColorVariantId:
            nextModel.colorMode === MODEL_COLOR_MODE.VARIANTS
              ? (nextModel.colorVariants.find((v) => v.isActive)?.id ?? null)
              : null,
          customColorName: '',
          customColorHex: '',
        };
      });

      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('model', nextModel.slug);
        next.delete('color');
        return next;
      });

      if (options?.scrollToTop) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [models, setSearchParams]
  );

  const handleReturnToModelPicker = useCallback(() => {
    setSwitcherDrawerOpen(false);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete('model');
      next.delete('color');
      return next;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [setSearchParams]);

  const handleSelectFabric = useCallback(
    (fabricId: number) => {
      setServerQuote(null);
      setQuoteError(null);
      setDraft((prev) => ({
        ...prev,
        fabricId,
        ...(activeColorMode === MODEL_COLOR_MODE.FABRIC_PRESET
          ? {
              isCustomColor: false,
              fabricColorId: null,
              customColorName: '',
              customColorHex: '',
            }
          : {}),
      }));
    },
    [activeColorMode]
  );

  const handleReset = useCallback(() => {
    abortControllerRef.current?.abort();
    setServerQuote(null);
    setQuoteError(null);
    setUploadFeedbackBySpotKey({});
    setDraft({
      ...DEFAULT_DRAFT,
      modelId: selectedModel?.id ?? draft.modelId ?? models[0]?.id ?? null,
    });
    toast(
      pick(
        'Konfigurasi Custom Lab dikembalikan ke awal.',
        'Custom Lab configuration has been reset.'
      ),
      'info'
    );
  }, [draft.modelId, models, pick, selectedModel?.id, toast]);

  const handleAddSpot = useCallback(() => {
    setDraft((prev) => ({
      ...prev,
      prints: [
        ...prev.prints,
        {
          key: crypto.randomUUID(),
          printPosition: pickNextAvailablePrintPosition(prev.prints),
          printSizeId: printSizes[0]?.id ?? null,
          needsDesignHelp: false,
          fileRef: null,
          fileName: null,
          width: null,
          height: null,
        },
      ],
    }));
  }, [printSizes]);

  const handleUpdateSpot = useCallback(
    (key: string, patch: Partial<Omit<PrintSpotDraft, 'key'>>) => {
      setDraft((prev) => ({
        ...prev,
        prints: prev.prints.map((spot) => (spot.key === key ? { ...spot, ...patch } : spot)),
      }));
    },
    []
  );

  const handleRemoveSpot = useCallback((key: string) => {
    setUploadFeedbackBySpotKey((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    setDraft((prev) => ({
      ...prev,
      prints: prev.prints.filter((spot) => spot.key !== key),
    }));
  }, []);

  const uploadDesignMutation = useMutation({
    mutationFn: async ({ spotKey, file }: { spotKey: string; file: File }) => {
      const result = await uploadDesignFile(file);
      return { spotKey, result };
    },
    onSuccess: ({ spotKey, result }) => {
      setDraft((prev) => ({
        ...prev,
        prints: prev.prints.map((spot) =>
          spot.key === spotKey
            ? {
                ...spot,
                needsDesignHelp: false,
                fileRef: result.fileRef,
                fileName: result.fileName,
                width: result.width,
                height: result.height,
              }
            : spot
        ),
      }));
      setUploadFeedbackBySpotKey((prev) => ({
        ...prev,
        [spotKey]: pick(
          `File "${result.fileName}" berhasil diunggah.`,
          `File "${result.fileName}" uploaded.`
        ),
      }));
      toast(pick('File desain berhasil diunggah.', 'Design file uploaded successfully.'), 'ok');
    },
    onError: (err, variables) => {
      const parsed = extractApiError(
        err,
        pick('Gagal mengunggah file desain.', 'Failed to upload design file.')
      );
      setUploadFeedbackBySpotKey((prev) => ({ ...prev, [variables.spotKey]: parsed.message }));
      toast(parsed.message, 'err');
    },
    onSettled: () => {
      setUploadingSpotKey(null);
    },
  });

  const handleRequestLoginForUpload = useCallback(() => {
    saveDraftToSessionStorage(draft);
    toast(
      pick(
        'Silakan masuk terlebih dahulu untuk mengunggah file desain.',
        'Please sign in first to upload a design file.'
      ),
      'info'
    );
    navigate('/login', { state: { from: '/custom-lab' } });
  }, [draft, navigate, pick, toast]);

  const handleSelectDesignFile = useCallback(
    (spotKey: string, file: File) => {
      saveDraftToSessionStorage(draft);
      if (isGuest) {
        handleRequestLoginForUpload();
        return;
      }

      const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
      if (!ALLOWED_DESIGN_EXTENSIONS.has(ext)) {
        const msg = pick(
          'Format file tidak didukung. Gunakan PNG, JPG, WEBP, SVG, atau PDF.',
          'Unsupported file format. Use PNG, JPG, WEBP, SVG, or PDF.'
        );
        setUploadFeedbackBySpotKey((prev) => ({ ...prev, [spotKey]: msg }));
        toast(msg, 'warn');
        return;
      }

      const maxBytes = config.maxDesignFileMb * 1024 * 1024;
      if (file.size <= 0 || file.size > maxBytes) {
        const msg = pick(
          `Ukuran file harus lebih dari 0 dan maksimal ${config.maxDesignFileMb} MB.`,
          `File size must be greater than 0 and up to ${config.maxDesignFileMb} MB.`
        );
        setUploadFeedbackBySpotKey((prev) => ({ ...prev, [spotKey]: msg }));
        toast(msg, 'warn');
        return;
      }

      setUploadingSpotKey(spotKey);
      setUploadFeedbackBySpotKey((prev) => {
        const next = { ...prev };
        delete next[spotKey];
        return next;
      });
      uploadDesignMutation.mutate({ spotKey, file });
    },
    [
      config.maxDesignFileMb,
      draft,
      handleRequestLoginForUpload,
      isGuest,
      pick,
      toast,
      uploadDesignMutation,
    ]
  );

  const colorSummary = useMemo(() => {
    if (draft.isCustomColor) {
      return draft.customColorName.trim()
        ? `${draft.customColorName.trim()} (Custom · WA)`
        : pick('Warna custom (belum diisi)', 'Custom color (not filled)');
    }
    if (activeColorMode === MODEL_COLOR_MODE.FIXED) {
      return activeModel?.defaultColorName?.trim() || t('lab.colorMatchesPhoto');
    }
    if (activeColorMode === MODEL_COLOR_MODE.VARIANTS) {
      return selectedVariant?.name ?? null;
    }
    if (!selectedFabric || draft.fabricColorId === null) return null;
    return selectedFabric.colors.find((c) => c.id === draft.fabricColorId)?.colorName ?? null;
  }, [
    draft.isCustomColor,
    draft.customColorName,
    draft.fabricColorId,
    activeColorMode,
    activeModel?.defaultColorName,
    selectedVariant?.name,
    pick,
    t,
    selectedFabric,
  ]);

  const activeColorHex = useMemo(() => {
    if (draft.isCustomColor) {
      const trimmed = draft.customColorHex.trim();
      return HEX_COLOR_REGEX.test(trimmed) ? trimmed.toUpperCase() : null;
    }
    if (activeColorMode === MODEL_COLOR_MODE.FIXED) {
      const trimmed = activeModel?.defaultColorHex?.trim() ?? '';
      return HEX_COLOR_REGEX.test(trimmed) ? trimmed.toUpperCase() : null;
    }
    if (activeColorMode === MODEL_COLOR_MODE.VARIANTS) {
      return selectedVariant?.hexCode ?? null;
    }
    if (!selectedFabric || draft.fabricColorId === null) return null;
    return selectedFabric.colors.find((c) => c.id === draft.fabricColorId)?.colorHex ?? null;
  }, [
    draft.isCustomColor,
    draft.customColorHex,
    draft.fabricColorId,
    activeColorMode,
    activeModel?.defaultColorHex,
    selectedVariant?.hexCode,
    selectedFabric,
  ]);

  const saveCartMutation = useMutation({
    mutationFn: async (payload: UpsertCartItemRequestDto) => {
      if (editCartItemUuid) {
        return updateCartItem(editCartItemUuid, payload);
      }
      return addCartItem(payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: cartQueryKeys.items });
      setDraft({
        ...DEFAULT_DRAFT,
        modelId: models[0]?.id ?? null,
      });
      setServerQuote(null);
      setQuoteError(null);
      setUploadFeedbackBySpotKey({});
      toast(
        editCartItemUuid
          ? pick(
              'Konfigurasi item keranjang berhasil diperbarui.',
              'Cart item configuration updated.'
            )
          : pick(
              'Item berhasil ditambahkan ke Keranjang Custom Lab.',
              'Item added to your Custom Lab cart.'
            ),
        'ok'
      );
      navigate('/keranjang');
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        pick('Gagal menyimpan item ke keranjang.', 'Failed to save item to cart.')
      );
      toast(parsed.message, 'err', { details: parsed.details });
    },
  });

  const handleAddToCart = useCallback(() => {
    saveDraftToSessionStorage(draft);
    if (isGuest) {
      toast(
        pick(
          'Silakan masuk terlebih dahulu untuk menyimpan ke keranjang.',
          'Please sign in first to save to your cart.'
        ),
        'info'
      );
      navigate('/login', { state: { from: '/custom-lab' } });
      return;
    }

    if (uploadingSpotKey) {
      toast(
        pick(
          'Tunggu proses unggah file desain selesai terlebih dahulu.',
          'Please wait for the design file upload to finish.'
        ),
        'warn'
      );
      focusIncompleteSection('print');
      return;
    }

    if (!selectedModel) {
      toast(
        pick('Pilih model pakaian terlebih dahulu.', 'Please select a garment model first.'),
        'warn'
      );
      return;
    }

    if (!selectedFabric) {
      toast(pick('Pilih jenis bahan terlebih dahulu.', 'Please select a fabric first.'), 'warn');
      focusIncompleteSection('fabric');
      return;
    }

    const customColorHexTrimmed = draft.customColorHex.trim();
    const isColorMissing = draft.isCustomColor
      ? draft.customColorName.trim().length < 2 ||
        (customColorHexTrimmed.length > 0 && !HEX_COLOR_REGEX.test(customColorHexTrimmed))
      : activeColorMode === MODEL_COLOR_MODE.FIXED
        ? false
        : activeColorMode === MODEL_COLOR_MODE.VARIANTS
          ? selectedVariant === null
          : draft.fabricColorId === null;

    if (isColorMissing) {
      toast(
        pick(
          'Pilih warna pakaian atau isi nama warna custom terlebih dahulu.',
          'Please select a garment color or enter a valid custom color first.'
        ),
        'warn'
      );
      focusIncompleteSection('color');
      return;
    }

    if (localEstimate.totalQty <= 0) {
      toast(
        pick(
          'Isi minimal 1 pcs pada matriks ukuran terlebih dahulu.',
          'Enter at least 1 pcs in the size matrix first.'
        ),
        'warn'
      );
      focusIncompleteSection('size');
      return;
    }

    if (localEstimate.unavailableErrors.length > 0) {
      toast(localEstimate.unavailableErrors[0]!, 'warn');
      focusIncompleteSection('size');
      return;
    }

    for (let i = 0; i < draft.prints.length; i += 1) {
      const spot = draft.prints[i]!;
      if (spot.printSizeId === null) {
        toast(
          pick(
            `Desain #${i + 1}: pilih ukuran sablon terlebih dahulu.`,
            `Print #${i + 1}: select a print size first.`
          ),
          'warn'
        );
        focusIncompleteSection('print');
        return;
      }
      if (!spot.needsDesignHelp && !spot.fileRef) {
        toast(
          pick(
            `Desain #${i + 1}: unggah file desain atau centang "Bantu desainkan (Gratis)".`,
            `Print #${i + 1}: upload a design file or select "Request free design help".`
          ),
          'warn'
        );
        focusIncompleteSection('print');
        return;
      }
    }

    if (!quotePayload || !quotePayload.items[0]) {
      toast(
        pick(
          'Lengkapi konfigurasi bahan, warna, dan ukuran terlebih dahulu.',
          'Please complete fabric, color, and size configuration first.'
        ),
        'warn'
      );
      focusIncompleteSection('size');
      return;
    }

    const baseItem = quotePayload.items[0];
    const trimmedNotes = draft.productionNotes.trim();
    const payload: UpsertCartItemRequestDto = {
      modelId: baseItem.modelId,
      fabricId: baseItem.fabricId,
      isCustomColor: baseItem.isCustomColor,
      ...(baseItem.isCustomColor
        ? {
            colorName: baseItem.colorName ?? '',
            ...(baseItem.colorHex ? { colorHex: baseItem.colorHex } : {}),
          }
        : baseItem.fabricColorId !== undefined && baseItem.fabricColorId !== null
          ? { fabricColorId: baseItem.fabricColorId }
          : {
              fabricColorId: null,
              colorName: baseItem.colorName ?? null,
              ...(baseItem.colorHex ? { colorHex: baseItem.colorHex } : {}),
            }),
      sizes: baseItem.sizes,
      prints: draft.prints.map((spot) => ({
        printSizeId: spot.printSizeId!,
        printPosition: spot.printPosition,
        needsDesignHelp: spot.needsDesignHelp,
        ...(spot.needsDesignHelp ? {} : { fileRef: spot.fileRef, fileName: spot.fileName }),
      })),
      ...(trimmedNotes ? { productionNotes: trimmedNotes } : { productionNotes: null }),
    };

    saveCartMutation.mutate(payload);
  }, [
    activeColorMode,
    draft,
    focusIncompleteSection,
    isGuest,
    localEstimate.totalQty,
    localEstimate.unavailableErrors,
    navigate,
    pick,
    quotePayload,
    saveCartMutation,
    selectedFabric,
    selectedModel,
    selectedVariant,
    toast,
    uploadingSpotKey,
  ]);

  const handleAskWhatsApp = useCallback(() => {
    const sizeText = sizes
      .map((s) => ({ code: s.code, qty: draft.quantities[s.id] ?? 0 }))
      .filter((item) => item.qty > 0)
      .map((item) => `${item.code}:${item.qty}`)
      .join(', ');

    const printText =
      draft.prints.length > 0
        ? draft.prints
            .map((spot) => {
              const pSize = printSizes.find((p) => p.id === spot.printSizeId);
              return `${getLocalizedPrintPositionLabel(spot.printPosition, locale)} (${pSize?.name ?? pick('Belum pilih ukuran', 'No size selected')})`;
            })
            .join(', ')
        : pick('Polos', 'Plain');

    const subtotal = serverQuote?.subtotalAmount ?? localEstimate.subtotalAmount;
    const totalQty = serverQuote?.totalQty ?? localEstimate.totalQty;

    const lines = [
      pick(
        'Halo admin YNG Apparel, saya ingin konsultasi pesanan Custom Lab:',
        'Hello YNG Apparel admin, I would like to consult on a Custom Lab order:'
      ),
      `- Model: ${selectedModel?.name ?? '-'}`,
      `- ${pick('Bahan', 'Fabric')}: ${selectedFabric?.name ?? '-'}`,
      `- ${pick('Warna', 'Color')}: ${colorSummary ?? '-'}`,
      `- ${pick('Ukuran', 'Sizes')} (${totalQty} pcs): ${sizeText || '-'}`,
      `- ${pick('Sablon', 'Print')}: ${printText}`,
      `- ${pick('Estimasi subtotal', 'Estimated subtotal')}: ${formatRupiah(subtotal)}`,
    ];

    openWaLink(config.adminWhatsapp, lines.join('\n'));
  }, [
    sizes,
    draft.quantities,
    draft.prints,
    printSizes,
    locale,
    pick,
    serverQuote?.subtotalAmount,
    serverQuote?.totalQty,
    localEstimate.subtotalAmount,
    localEstimate.totalQty,
    selectedModel?.name,
    selectedFabric?.name,
    colorSummary,
    config.adminWhatsapp,
  ]);

  const isInitialLoading =
    modelsQuery.isLoading ||
    sizesQuery.isLoading ||
    printSizesQuery.isLoading ||
    configQuery.isLoading;

  const initialError =
    modelsQuery.error || sizesQuery.error || printSizesQuery.error || configQuery.error;

  if (isInitialLoading) {
    return (
      <div className="grid gap-8 lg:grid-cols-2 xl:gap-12">
        <div className="space-y-4">
          <Skeleton className="aspect-[4/5] w-full rounded-sm" />
          <div className="flex gap-2.5 overflow-hidden">
            <Skeleton className="aspect-[4/5] w-20 shrink-0 rounded-sm sm:w-24" />
            <Skeleton className="aspect-[4/5] w-20 shrink-0 rounded-sm sm:w-24" />
            <Skeleton className="aspect-[4/5] w-20 shrink-0 rounded-sm sm:w-24" />
          </div>
        </div>
        <div className="space-y-5">
          <div className="space-y-3 border-b border-line pb-5">
            <Skeleton className="h-3 w-36" />
            <Skeleton className="h-9 w-64" />
            <Skeleton className="h-5 w-48" />
          </div>
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (initialError) {
    const parsed = extractApiError(
      initialError,
      pick('Gagal memuat katalog Custom Lab.', 'Failed to load Custom Lab catalog.')
    );
    return (
      <div className="mx-auto max-w-2xl py-6">
        <ErrorState
          eyebrow={t('common.errorEyebrow')}
          retryLabel={t('common.retry')}
          title={pick('Katalog belum dapat dimuat', 'Catalog could not be loaded')}
          message={parsed.message}
          retry={() => {
            void modelsQuery.refetch();
            void sizesQuery.refetch();
            void printSizesQuery.refetch();
            void configQuery.refetch();
          }}
        />
      </div>
    );
  }

  if (models.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-6">
        <EmptyState
          title={pick('Katalog produk belum tersedia', 'No catalog models available')}
          description={pick(
            'Admin belum mengaktifkan model pakaian di katalog. Silakan hubungi tim kami via WhatsApp.',
            'No garment models are active in the catalog yet. Please contact our team via WhatsApp.'
          )}
          action={
            <button type="button" onClick={handleAskWhatsApp} className="btn-primary">
              {pick('Hubungi via WhatsApp', 'Contact via WhatsApp')}
            </button>
          }
        />
      </div>
    );
  }

  const formattedIndex = String(selectedModelIndex + 1).padStart(2, '0');
  const formattedTotal = String(models.length).padStart(2, '0');

  function renderStepIndicator(activeStep: 1 | 2) {
    return (
      <nav
        aria-label={pick('Navigasi Custom Lab', 'Custom Lab navigation')}
        className="mb-6 flex items-center gap-6 border-b border-line"
      >
        {activeStep === 2 && !editCartItemUuid ? (
          <button
            type="button"
            onClick={handleReturnToModelPicker}
            className="relative inline-flex min-h-touch items-center pb-3 font-display text-xs font-medium uppercase tracking-[0.08em] text-ink-muted transition-colors hover:text-ink"
          >
            <span>{t('lab.step1Title')}</span>
          </button>
        ) : (
          <div
            className={`relative inline-flex min-h-touch items-center pb-3 font-display text-xs uppercase tracking-[0.08em] ${
              activeStep === 1 ? 'font-semibold text-ink' : 'font-medium text-ink-muted'
            }`}
          >
            <span>{t('lab.step1Title')}</span>
            {activeStep === 1 ? (
              <motion.span
                layoutId="custom-lab-step-underline"
                transition={TAB_SPRING}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-crimson"
              />
            ) : null}
          </div>
        )}

        <div
          className={`relative inline-flex min-h-touch items-center pb-3 font-display text-xs uppercase tracking-[0.08em] ${
            activeStep === 2 ? 'font-semibold text-ink' : 'font-medium text-ink-muted'
          }`}
        >
          <span>{t('lab.step2Title')}</span>
          {activeStep === 2 ? (
            <motion.span
              layoutId="custom-lab-step-underline"
              transition={TAB_SPRING}
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-crimson"
            />
          ) : null}
        </div>
      </nav>
    );
  }

  function renderPickerFilterControls(searchInputId: string, compact = false) {
    return (
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          className="no-scrollbar -mx-4 flex flex-nowrap items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0"
          role="tablist"
        >
          <button
            type="button"
            role="tab"
            aria-selected={pickerFilter === 'basic'}
            onClick={() => setPickerFilter('basic')}
            className={`inline-flex min-h-[38px] items-center gap-2 rounded-sm border px-3.5 text-xs font-semibold transition-colors duration-[180ms] ${
              pickerFilter === 'basic'
                ? 'border-ink bg-ink text-white'
                : 'border-line-strong bg-surface text-ink hover:border-ink'
            }`}
          >
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-crimson" />
            <span>{t('lab.filterBasic')}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={pickerFilter === 'all'}
            onClick={() => setPickerFilter('all')}
            className={`inline-flex min-h-[38px] items-center rounded-sm border px-3.5 text-xs font-semibold transition-colors duration-[180ms] ${
              pickerFilter === 'all'
                ? 'border-ink bg-ink text-white'
                : 'border-line bg-surface text-ink hover:border-ink'
            }`}
          >
            {t('lab.filterAll')}
          </button>

          {categories.map((category) => {
            const isActive = pickerFilter === category.slug;
            return (
              <button
                key={category.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setPickerFilter(category.slug)}
                className={`inline-flex min-h-[38px] items-center rounded-sm border px-3.5 text-xs font-semibold transition-colors duration-[180ms] ${
                  isActive
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-surface text-ink hover:border-ink'
                }`}
              >
                {category.name}
              </button>
            );
          })}
        </div>

        <div className={`relative w-full ${compact ? '' : 'sm:w-64 lg:w-72'}`}>
          <label htmlFor={searchInputId} className="sr-only">
            {t('lab.searchModelsPlaceholder')}
          </label>
          <Search
            size={15}
            strokeWidth={1.5}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted"
          />
          <input
            id={searchInputId}
            type="search"
            value={pickerSearch}
            onChange={(event) => setPickerSearch(event.target.value)}
            placeholder={t('lab.searchModelsPlaceholder')}
            className="input-sharp pl-9"
          />
        </div>
      </div>
    );
  }

  const labBreadcrumbs = [
    { label: t('breadcrumb.home'), to: '/' },
    { label: t('breadcrumb.catalog'), to: '/katalog' },
    ...(activeCategory && !showPickerStep
      ? [
          {
            label: activeCategory.name,
            to: `/katalog?kategori=${encodeURIComponent(activeCategory.slug)}`,
          },
        ]
      : []),
    {
      label: showPickerStep
        ? t('breadcrumb.customLab')
        : (selectedModel?.name ?? t('breadcrumb.customLab')),
    },
  ];

  if (showPickerStep) {
    return (
      <div className="space-y-6 pb-16">
        <EditorialBackBar
          fallbackTo="/katalog"
          breadcrumbs={labBreadcrumbs}
          mobileContext={t('lab.step1Title')}
        />

        {renderStepIndicator(1)}

        <header className="space-y-2 border-b border-line pb-5">
          <p className="eyebrow">Custom Lab · {config.storeName}</p>
          <h1 className="font-display text-2xl font-bold tracking-[-0.025em] text-ink sm:text-3xl">
            {t('lab.pickerHeading')}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-ink-muted">
            {t('lab.pickerSubtitle')}
          </p>
        </header>

        {renderPickerFilterControls('custom-lab-picker-search')}

        {filteredPickerModels.length === 0 ? (
          <EmptyState
            eyebrow={null}
            title={t('lab.noMatchingModels')}
            description={t('catalog.emptyBody')}
            action={
              <EditorialButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setPickerFilter('all');
                  setPickerSearch('');
                }}
              >
                {t('catalog.resetFilters')}
              </EditorialButton>
            }
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
            {filteredPickerModels.map((model) => (
              <article key={model.id} className="group relative flex flex-col">
                <WishlistHeartButton
                  modelSlug={model.slug}
                  modelName={model.name}
                  modelHint={model}
                  variant="overlay"
                  size="sm"
                  className="absolute right-2.5 top-2.5 z-10"
                />

                <button
                  type="button"
                  onClick={() => handleSelectModel(model.id, { scrollToTop: true })}
                  className="flex flex-1 flex-col text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
                >
                  <div className="relative aspect-[4/3] max-h-[340px] w-full overflow-hidden rounded-sm border border-line bg-stone sm:aspect-square sm:max-h-none">
                    {model.imageUrl ? (
                      <img
                        src={model.imageUrl}
                        alt={model.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover object-center transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-[1.035]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-stone text-ink-muted">
                        <Shirt size={28} strokeWidth={1.25} aria-hidden="true" />
                      </div>
                    )}

                    <span className="pointer-events-none absolute inset-x-3 bottom-3 inline-flex items-center justify-center gap-1.5 rounded-sm bg-obsidian/90 px-3 py-2 font-sans text-[11px] font-semibold uppercase tracking-[0.06em] text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                      <span>{t('lab.pickToCustomize')}</span>
                      <ArrowRight size={13} strokeWidth={1.75} aria-hidden="true" />
                    </span>
                  </div>

                  <div className="mt-3 space-y-1">
                    {model.collection || model.category ? (
                      <p className="truncate text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                        {[model.category?.name, model.collection?.name].filter(Boolean).join(' · ')}
                      </p>
                    ) : null}
                    <h2 className="line-clamp-1 font-display text-sm font-semibold text-ink transition-colors duration-[180ms] group-hover:text-crimson sm:text-base">
                      {model.name}
                    </h2>
                    <p className="font-sans text-xs font-semibold text-ink tabular-nums sm:text-sm">
                      {t('catalog.startingFrom', { price: formatRupiah(model.basePrice) })}
                    </p>
                  </div>
                </button>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="pb-28 lg:pb-12">
      <EditorialBackBar
        fallbackTo="/katalog"
        breadcrumbs={labBreadcrumbs}
        mobileContext={selectedModel?.name ?? t('breadcrumb.customLab')}
        className="mb-5"
      />

      {renderStepIndicator(2)}

      {/* Selected Model Bar + Tombol Ganti Model Drawer */}
      {selectedModel ? (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-sm border border-line bg-surface px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
              {selectedModel.imageUrl ? (
                <img
                  src={selectedModel.imageUrl}
                  alt={selectedModel.name}
                  className="h-full w-full object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-ink-muted">
                  <Shirt size={18} strokeWidth={1.5} aria-hidden="true" />
                </div>
              )}
            </div>
            <div className="min-w-0">
              <p className="font-sans text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                {t('lab.selectedModelLabel')}
              </p>
              <p className="truncate font-display text-sm font-semibold text-ink sm:text-base">
                {selectedModel.name}
              </p>
              {selectedModel.category || selectedModel.collection ? (
                <p className="truncate text-xs text-ink-muted">
                  {[selectedModel.category?.name, selectedModel.collection?.name]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              ) : null}
            </div>
          </div>

          {models.length > 1 ? (
            <button
              type="button"
              onClick={() => setSwitcherDrawerOpen(true)}
              className="inline-flex min-h-touch shrink-0 items-center gap-2 rounded-sm border border-ink bg-ink px-4 py-2 font-sans text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors duration-[180ms] hover:bg-obsidian-elevated active:scale-[0.985]"
            >
              <SlidersHorizontal size={14} strokeWidth={1.75} aria-hidden="true" />
              <span>{t('lab.changeModel')}</span>
            </button>
          ) : null}
        </div>
      ) : null}

      <div className="grid gap-8 lg:grid-cols-2 lg:items-start xl:gap-12">
        {/* Kolom Kiri PDP: Galeri Full-Bleed Model Aktif (sticky di desktop) */}
        <div className="min-w-0 space-y-3 lg:sticky lg:top-24">
          <div className="relative aspect-[4/3] max-h-[340px] w-full overflow-hidden rounded-sm border border-line bg-stone sm:aspect-square sm:max-h-none">
            {activeMainImageUrl ? (
              <AnimatePresence mode="wait" initial={false}>
                <motion.img
                  key={activeMainImageUrl}
                  src={activeMainImageUrl}
                  alt={
                    colorSummary
                      ? `${selectedModel?.name ?? ''} — ${colorSummary}`
                      : (selectedModel?.name ?? '')
                  }
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={IMAGE_CROSSFADE_TRANSITION}
                  className="h-full w-full object-cover object-center"
                />
              </AnimatePresence>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-2 px-6 text-center">
                <span className="font-display text-lg font-semibold text-ink">
                  {selectedModel?.name ?? pick('Model Pakaian', 'Garment Model')}
                </span>
                <span className="text-xs text-ink-muted">
                  {pick('Foto katalog segera hadir', 'Catalog photo coming soon')}
                </span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-ink-muted">
            <span>
              <span className="tabular-price font-medium text-ink">
                {formattedIndex} / {formattedTotal}
              </span>{' '}
              · {selectedModel?.name ?? '—'}
            </span>
            {colorSummary ? (
              <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                {activeColorHex ? (
                  <span
                    className="inline-block h-3 w-3 shrink-0 rounded-full border border-black/15"
                    style={{ backgroundColor: activeColorHex }}
                    aria-hidden="true"
                  />
                ) : null}
                <span>{colorSummary}</span>
              </span>
            ) : null}
          </div>
        </div>

        {/* Kolom Kanan PDP: Panel Konfigurasi (#FFFFFF) + PriceSummary Deep Obsidian */}
        <ScrollReveal className="min-w-0 space-y-6">
          <div className="space-y-7 rounded-[2px] border border-line bg-surface p-5 sm:p-7">
            <header className="border-b border-line pb-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="eyebrow">Custom Lab · {config.storeName}</p>
                <div className="flex items-center gap-2">
                  {selectedModel ? (
                    <WishlistHeartButton
                      modelSlug={selectedModel.slug}
                      modelName={selectedModel.name}
                      modelHint={selectedModel}
                      variant="inline"
                      size="sm"
                      showLabel
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex min-h-touch items-center rounded-sm border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors duration-[180ms] hover:border-ink hover:bg-parchment active:scale-[0.985]"
                  >
                    {pick('Reset', 'Reset')}
                  </button>
                </div>
              </div>

              <h1 className="mt-2 font-display text-2xl font-semibold text-ink sm:text-3xl lg:text-4xl">
                {selectedModel?.name ?? pick('Rancang Pakaian Custom', 'Design Custom Apparel')}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-3">
                <p className="text-base font-semibold text-ink">
                  {pick('Mulai', 'From')}{' '}
                  <span className="tabular-price">
                    {formatRupiah(selectedModel?.basePrice ?? 0)}
                  </span>{' '}
                  <span className="text-xs font-normal text-ink-muted">/ pcs</span>
                </p>
                <span className="rounded-sm border border-line bg-parchment px-3 py-1 font-sans text-xs font-medium text-ink-muted">
                  {t('lab.leadTime', {
                    estimate: localizeProductionEstimate(config.productionEstimateText, locale),
                  })}
                </span>
                {selectedModel && selectedModel.reviewCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-line bg-parchment px-2.5 py-1 font-sans text-xs font-semibold text-ink tabular-nums">
                    <Star size={13} className="fill-amber-400 text-amber-500" aria-hidden="true" />
                    <span>{selectedModel.averageRating.toFixed(1)}</span>
                    <span className="font-sans text-[11px] font-medium text-ink-muted">
                      ({selectedModel.reviewCount} {pick('ulasan', 'reviews')})
                    </span>
                  </span>
                ) : null}
              </div>

              {selectedModel?.description ? (
                <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                  {selectedModel.description}
                </p>
              ) : null}
            </header>

            {/* Bahan Pakaian */}
            <section
              ref={fabricSectionRef}
              className={`space-y-3 border-b border-line pb-6 transition-colors duration-300 ${
                highlightedSection === 'fabric'
                  ? '-mx-3 rounded-sm bg-crimson-soft/70 px-3 pt-3 ring-1 ring-crimson'
                  : ''
              }`}
              aria-labelledby="step-fabric-heading"
            >
              {modelDetailQuery.isLoading ? (
                <>
                  <h2
                    id="step-fabric-heading"
                    className="font-display text-base font-semibold text-ink"
                  >
                    {pick('Bahan', 'Fabric')}
                  </h2>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <CardSkeleton />
                    <CardSkeleton />
                  </div>
                </>
              ) : modelDetailQuery.error ? (
                <>
                  <h2
                    id="step-fabric-heading"
                    className="font-display text-base font-semibold text-ink"
                  >
                    {pick('Bahan', 'Fabric')}
                  </h2>
                  <ErrorState
                    eyebrow={t('common.errorEyebrow')}
                    retryLabel={t('common.retry')}
                    title={pick('Gagal memuat bahan model', 'Failed to load model fabrics')}
                    message={
                      extractApiError(
                        modelDetailQuery.error,
                        pick('Tidak dapat mengambil daftar bahan.', 'Could not fetch fabric list.')
                      ).message
                    }
                    retry={() => void modelDetailQuery.refetch()}
                  />
                </>
              ) : availableFabrics.length === 0 ? (
                <>
                  <h2
                    id="step-fabric-heading"
                    className="font-display text-base font-semibold text-ink"
                  >
                    {pick('Bahan', 'Fabric')}
                  </h2>
                  <p className="rounded-sm border border-dashed border-line-strong bg-parchment p-4 text-sm text-ink-muted">
                    {pick(
                      'Belum ada bahan aktif yang terhubung dengan model ini.',
                      'No active fabrics are linked to this model yet.'
                    )}
                  </p>
                </>
              ) : singleCompatibleFabric ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-sm border border-line bg-parchment px-4 py-3">
                  <h2
                    id="step-fabric-heading"
                    className="font-display text-xs font-semibold uppercase tracking-[0.14em] text-ink-muted"
                  >
                    {pick('Bahan', 'Fabric')}
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-display text-sm font-semibold text-ink">
                      {singleCompatibleFabric.name}
                    </span>
                    {singleCompatibleFabric.gsmWeight ? (
                      <span className="rounded-[2px] border border-line bg-surface px-2 py-0.5 font-sans text-[11px] text-ink-muted tabular-nums">
                        {singleCompatibleFabric.gsmWeight} GSM
                      </span>
                    ) : null}
                    {singleCompatibleFabric.additionalPrice > 0 ? (
                      <span className="tabular-price text-xs font-medium text-ink-muted">
                        +{formatRupiah(singleCompatibleFabric.additionalPrice)} / pcs
                      </span>
                    ) : null}
                  </div>
                </div>
              ) : (
                <>
                  <h2
                    id="step-fabric-heading"
                    className="font-display text-base font-semibold text-ink"
                  >
                    {pick('Bahan', 'Fabric')}
                  </h2>
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {availableFabrics.map((fabric) => {
                      const isSelected = selectedFabric?.id === fabric.id;
                      return (
                        <button
                          key={fabric.id}
                          type="button"
                          onClick={() => handleSelectFabric(fabric.id)}
                          aria-pressed={isSelected}
                          className={`flex flex-col justify-between rounded-sm border p-3.5 text-left transition-colors duration-[180ms] ${
                            isSelected
                              ? 'border-ink bg-ink text-white'
                              : 'border-line bg-surface text-ink hover:border-ink hover:bg-parchment'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-display text-sm font-semibold">{fabric.name}</p>
                              {fabric.gsmWeight ? (
                                <span
                                  className={`shrink-0 rounded-[2px] px-2 py-0.5 font-sans text-[11px] tabular-nums ${
                                    isSelected
                                      ? 'bg-white/15 text-neutral-200'
                                      : 'bg-parchment text-ink-muted'
                                  }`}
                                >
                                  {fabric.gsmWeight} GSM
                                </span>
                              ) : null}
                            </div>
                            {fabric.description ? (
                              <p
                                className={`line-clamp-2 text-xs leading-relaxed ${
                                  isSelected ? 'text-neutral-300' : 'text-ink-muted'
                                }`}
                              >
                                {fabric.description}
                              </p>
                            ) : null}
                          </div>

                          <p
                            className={`mt-2.5 text-xs font-semibold ${
                              isSelected ? 'text-white' : 'text-ink'
                            }`}
                          >
                            {fabric.additionalPrice > 0 ? (
                              <>
                                <span className="tabular-price">
                                  +{formatRupiah(fabric.additionalPrice)}
                                </span>{' '}
                                / pcs
                              </>
                            ) : (
                              pick('Termasuk harga dasar', 'Included in base price')
                            )}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </section>

            {/* Warna */}
            <section
              ref={colorSectionRef}
              className={`space-y-3 border-b border-line pb-6 transition-colors duration-300 ${
                highlightedSection === 'color'
                  ? '-mx-3 rounded-sm bg-crimson-soft/70 px-3 pt-3 ring-1 ring-crimson'
                  : ''
              }`}
              aria-labelledby="step-color-heading"
            >
              {!(activeColorMode === MODEL_COLOR_MODE.FIXED && !draft.isCustomColor) ? (
                <h2
                  id="step-color-heading"
                  className="font-display text-base font-semibold text-ink"
                >
                  {pick('Warna', 'Color')}
                </h2>
              ) : null}

              <ColorPicker
                colorMode={activeColorMode}
                colors={selectedFabric?.colors ?? []}
                selectedColorId={draft.fabricColorId}
                variants={activeColorVariants}
                selectedVariantId={selectedVariant?.id ?? null}
                defaultColorName={activeModel?.defaultColorName ?? null}
                defaultColorHex={activeModel?.defaultColorHex ?? null}
                allowCustomColor={
                  activeColorMode === MODEL_COLOR_MODE.FABRIC_PRESET
                    ? true
                    : (activeModel?.allowCustomColor ?? false)
                }
                isCustomColor={draft.isCustomColor}
                customColorName={draft.customColorName}
                customColorHex={draft.customColorHex}
                disabled={activeColorMode === MODEL_COLOR_MODE.FABRIC_PRESET && !selectedFabric}
                onSelectPresetColor={(colorId) => {
                  setDraft((prev) => ({
                    ...prev,
                    isCustomColor: false,
                    fabricColorId: colorId,
                    customColorName: '',
                    customColorHex: '',
                  }));
                }}
                onSelectVariant={(variantId) => {
                  setDraft((prev) => ({
                    ...prev,
                    isCustomColor: false,
                    fabricColorId: null,
                    selectedColorVariantId: variantId,
                    customColorName: '',
                    customColorHex: '',
                  }));
                }}
                onSelectCustomColor={() => {
                  setDraft((prev) => ({
                    ...prev,
                    isCustomColor: true,
                    fabricColorId: null,
                  }));
                }}
                onClearCustomColor={() => {
                  setDraft((prev) => ({
                    ...prev,
                    isCustomColor: false,
                    customColorName: '',
                    customColorHex: '',
                  }));
                }}
                onChangeCustomColorName={(value) => {
                  setDraft((prev) => ({ ...prev, customColorName: value }));
                }}
                onChangeCustomColorHex={(value) => {
                  setDraft((prev) => ({ ...prev, customColorHex: value }));
                }}
              />
            </section>

            {/* Matriks Ukuran */}
            <section
              ref={sizeSectionRef}
              className={`space-y-3 border-b border-line pb-6 transition-colors duration-300 ${
                highlightedSection === 'size'
                  ? '-mx-3 rounded-sm bg-crimson-soft/70 px-3 pt-3 ring-1 ring-crimson'
                  : ''
              }`}
              aria-labelledby="step-size-heading"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-3">
                  <h2
                    id="step-size-heading"
                    className="font-display text-base font-semibold text-ink"
                  >
                    {pick('Ukuran', 'Size')}
                  </h2>
                  {hasAnySizeGuide ? (
                    <button
                      type="button"
                      onClick={() => setSizeGuideOpen(true)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 border-b border-black/30 px-1 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink transition-colors duration-[180ms] hover:border-crimson hover:text-crimson focus:outline-none focus-visible:ring-1 focus-visible:ring-ink"
                    >
                      <Ruler size={13} strokeWidth={1.6} aria-hidden="true" />
                      <span>{t('lab.sizeGuide')}</span>
                    </button>
                  ) : null}
                </div>
                <p className="text-xs text-ink-muted">
                  {pick(
                    <>
                      Min.{' '}
                      <span className="tabular-price font-medium text-ink">
                        {config.dpMinQty} pcs
                      </span>{' '}
                      untuk opsi DP{' '}
                      <span className="tabular-price font-medium text-ink">
                        {config.dpPercent}%
                      </span>
                    </>,
                    <>
                      Min.{' '}
                      <span className="tabular-price font-medium text-ink">
                        {config.dpMinQty} pcs
                      </span>{' '}
                      for{' '}
                      <span className="tabular-price font-medium text-ink">
                        {config.dpPercent}%
                      </span>{' '}
                      deposit
                    </>
                  )}
                </p>
              </div>

              <SizeMatrix
                sizes={sizes}
                quantities={draft.quantities}
                fabricPricelist={activeFabricPricelist}
                selectedPrintSizes={selectedPrintSizes}
                printWholesale12Plus={pricelistQuery.data?.printWholesale12Plus}
                onChangeQuantity={(sizeId, nextQty) => {
                  setDraft((prev) => {
                    const nextQuantities = { ...prev.quantities };
                    if (nextQty <= 0) {
                      delete nextQuantities[sizeId];
                    } else {
                      nextQuantities[sizeId] = nextQty;
                    }
                    return { ...prev, quantities: nextQuantities };
                  });
                }}
              />
            </section>

            {/* Desain Sablon */}
            <section
              ref={printSectionRef}
              className={`space-y-3 border-b border-line pb-6 transition-colors duration-300 ${
                highlightedSection === 'print'
                  ? '-mx-3 rounded-sm bg-crimson-soft/70 px-3 pt-3 ring-1 ring-crimson'
                  : ''
              }`}
              aria-labelledby="step-print-heading"
            >
              <h2 id="step-print-heading" className="font-display text-base font-semibold text-ink">
                {pick('Desain Sablon', 'Print Design')}
              </h2>

              <PrintSpotPicker
                spots={draft.prints}
                printSizes={printSizes}
                isGuest={isGuest}
                maxDesignFileMb={config.maxDesignFileMb}
                uploadingSpotKey={uploadingSpotKey}
                onAddSpot={handleAddSpot}
                onUpdateSpot={handleUpdateSpot}
                onRemoveSpot={handleRemoveSpot}
                onRequestLoginForUpload={handleRequestLoginForUpload}
                onSelectDesignFile={handleSelectDesignFile}
                uploadFeedbackBySpotKey={uploadFeedbackBySpotKey}
              />
            </section>

            {/* Catatan Produksi (Collapsible) */}
            <section className="space-y-3" aria-labelledby="step-notes-heading">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id="step-notes-heading"
                  className="font-display text-base font-semibold text-ink"
                >
                  {pick('Catatan', 'Notes')}
                </h2>
                <button
                  type="button"
                  aria-expanded={notesExpanded}
                  aria-controls="custom-lab-notes-panel"
                  onClick={() => setNotesExpanded((prev) => !prev)}
                  className="inline-flex min-h-[36px] items-center rounded-sm border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors duration-[180ms] hover:border-ink hover:bg-parchment"
                >
                  {notesExpanded ? t('notes.hideProductionNote') : t('notes.addProductionNote')}
                </button>
              </div>

              {notesExpanded ? (
                <div id="custom-lab-notes-panel" className="space-y-1.5">
                  <textarea
                    id="custom-lab-production-notes"
                    rows={3}
                    maxLength={500}
                    value={draft.productionNotes}
                    onChange={(event) => {
                      setDraft((prev) => ({ ...prev, productionNotes: event.target.value }));
                    }}
                    placeholder={t('notes.productionPlaceholder')}
                    className="input-sharp min-h-[84px] resize-y py-2.5"
                  />
                  <p className="text-right font-sans text-[11px] text-ink-muted tabular-nums">
                    {draft.productionNotes.length}/500
                  </p>
                </div>
              ) : null}
            </section>
          </div>

          <PriceSummary
            layout="inline"
            modelName={selectedModel?.name ?? null}
            fabricName={selectedFabric?.name ?? null}
            colorSummary={colorSummary}
            printSpotsCount={draft.prints.length}
            localEstimate={localEstimate}
            serverQuote={serverQuote}
            isQuotePending={quoteMutation.isPending}
            quoteError={quoteError}
            isReadyForServerQuote={Boolean(quotePayload)}
            config={config}
            selectedPaymentScheme={draft.paymentScheme}
            onChangePaymentScheme={(scheme) =>
              setDraft((prev) => ({
                ...prev,
                paymentScheme: resolveActivePaymentScheme(
                  scheme,
                  serverQuote?.dpEligible ?? localEstimate.dpEligible
                ),
              }))
            }
            isGuest={isGuest}
            isSubmittingCart={saveCartMutation.isPending}
            submitCartLabel={
              editCartItemUuid ? pick('Simpan Perubahan Keranjang', 'Save Cart Changes') : undefined
            }
            onAddToCart={handleAddToCart}
            onAskWhatsApp={handleAskWhatsApp}
          />
        </ScrollReveal>
      </div>

      {selectedModel ? <ModelReviewsSection modelSlug={selectedModel.slug} /> : null}

      {/* Slide-Over Quick-Switcher Drawer dari Kanan (Ganti Model Tanpa Meninggalkan Custom Lab) */}
      {typeof document !== 'undefined'
        ? createPortal(
            <AnimatePresence>
              {switcherDrawerOpen ? (
                <div data-lenis-prevent className="fixed inset-0 z-[999]">
                  <motion.div
                    aria-hidden="true"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={PANEL_TRANSITION}
                    onClick={() => setSwitcherDrawerOpen(false)}
                    className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
                  />

                  <motion.aside
                    role="dialog"
                    aria-modal="true"
                    aria-label={t('lab.switcherTitle')}
                    data-lenis-prevent
                    initial={{ x: '100%' }}
                    animate={{ x: 0 }}
                    exit={{ x: '100%' }}
                    transition={DRAWER_TRANSITION}
                    className="fixed inset-y-0 right-0 z-10 flex w-full max-w-[480px] flex-col border-l border-line bg-surface md:inset-y-3 md:right-3 md:h-[calc(100vh-1.5rem)] md:rounded-sm md:border md:border-line md:shadow-2xl"
                  >
                    <div className="flex h-14 shrink-0 items-center justify-between border-b border-line px-5">
                      <h2 className="font-display text-sm font-bold uppercase tracking-[0.08em] text-ink">
                        {t('lab.switcherTitle')}
                      </h2>
                      <IconTooltip
                        label={t('lab.switcherClose')}
                        compact
                        tooltipAlign="right"
                        onClick={() => setSwitcherDrawerOpen(false)}
                        className="h-10 w-10 text-ink hover:bg-parchment"
                      >
                        <X size={20} strokeWidth={1.5} aria-hidden="true" />
                      </IconTooltip>
                    </div>

                    <div className="shrink-0 border-b border-line bg-parchment/70 p-4">
                      {renderPickerFilterControls('drawer-picker-search', true)}
                    </div>

                    <div className="flex-1 overflow-y-auto p-4 sm:p-5">
                      {filteredPickerModels.length === 0 ? (
                        <p className="py-10 text-center text-sm text-ink-muted">
                          {t('lab.noMatchingModels')}
                        </p>
                      ) : (
                        <div className="grid grid-cols-2 gap-3.5">
                          {filteredPickerModels.map((model) => {
                            const isSelected = selectedModel?.id === model.id;
                            return (
                              <button
                                key={model.id}
                                type="button"
                                onClick={() => handleSelectModel(model.id)}
                                aria-pressed={isSelected}
                                className={`group flex flex-col overflow-hidden rounded-sm border text-left transition-colors duration-[180ms] ${
                                  isSelected
                                    ? 'border-crimson bg-ink text-white'
                                    : 'border-line bg-surface text-ink hover:border-ink hover:bg-parchment'
                                }`}
                              >
                                <div className="aspect-square w-full overflow-hidden bg-stone">
                                  {model.imageUrl ? (
                                    <img
                                      src={model.imageUrl}
                                      alt={model.name}
                                      loading="lazy"
                                      decoding="async"
                                      className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.035]"
                                    />
                                  ) : (
                                    <div className="flex h-full w-full items-center justify-center text-ink-muted">
                                      <Shirt size={22} strokeWidth={1.25} aria-hidden="true" />
                                    </div>
                                  )}
                                </div>
                                <div className="flex flex-1 flex-col justify-between gap-1 p-3">
                                  <p className="line-clamp-1 font-display text-xs font-semibold sm:text-sm">
                                    {model.name}
                                  </p>
                                  <p
                                    className={`font-sans text-[11px] font-semibold tabular-nums ${
                                      isSelected ? 'text-neutral-300' : 'text-ink-muted'
                                    }`}
                                  >
                                    {pick('Mulai', 'From')} {formatRupiah(model.basePrice)}
                                  </p>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </motion.aside>
                </div>
              ) : null}
            </AnimatePresence>,
            document.body
          )
        : null}

      <SizeChartModal
        open={sizeGuideOpen && hasAnySizeGuide}
        onClose={() => setSizeGuideOpen(false)}
        categoryName={activeCategory?.name ?? activeFabricPricelist?.categoryName ?? null}
        categoryImageUrl={sizeChartImageUrl}
        fabricPricelist={activeFabricPricelist}
        unisexSizeChart={activeUnisexChart}
      />
    </div>
  );
}
