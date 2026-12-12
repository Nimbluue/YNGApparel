import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FULFILLMENT_TYPE,
  PAYMENT_SCHEME,
  SHIPPING_METHOD,
  calculateExtraLines,
  estimateProductionLeadTime,
  type CreateOrderRequestDto,
  type ExtraSelectionInput,
  type PaymentScheme,
  type PublicGarmentModelDto,
  type ShippingMethod,
  type ShippingRateOptionDto,
  type ShippingRatesInputDto,
  type UserAddressDto,
} from '@yng/shared';
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ExtrasSelectorPanel } from '../../components/custom-lab/ExtrasSelectorPanel';
import { OrderExtrasSummaryBlock } from '../../components/order/OrderExtrasSummaryBlock';
import { Badge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import {
  IndonesiaRegionFields,
  type IndonesiaRegionIds,
} from '../../components/ui/IndonesiaRegionFields';
import { CardSkeleton, Skeleton } from '../../components/ui/Skeleton';
import { EditorialBackBar } from '../../components/ui/EditorialBackBar';
import { PhoneInput } from '../../components/ui/PhoneInput';
import { useToast } from '../../components/ui/toastContext';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useCartStore } from '../../lib/store';
import { listAddresses } from '../../services/accountService';
import { ApiClientError } from '../../services/api';
import { cartQueryKeys, getCartItems } from '../../services/cartService';
import {
  catalogQueryKeys,
  getCatalogConfig,
  getCatalogModels,
  getMasterExtras,
} from '../../services/catalogService';
import {
  clearCheckoutSelection,
  createOrder,
  orderQueryKeys,
  readCheckoutSelection,
  saveCheckoutSelection,
} from '../../services/orderService';
import { getShippingRates, shippingQueryKeys } from '../../services/shippingService';
import { extractApiError } from '../../utils/apiError';
import { formatRupiah, formatWeightGram } from '../../utils/formatRupiah';
import {
  formatShippingBreakdownLine,
  formatShippingRateSourceLabel,
} from '../../utils/shippingBreakdown';
import { generateIdempotencyKey } from '../../utils/idempotency';
import {
  getLocalizedPaymentSchemeLabel,
  getLocalizedPrintPositionLabel,
} from '../../utils/localizedLabels';
import { resolveModelColorImageUrl } from '../../utils/modelColors';
import { formatWhatsApp, normalizeWhatsApp } from '../../utils/phone';
import { buildRecentTrackSummary, saveRecentTrack } from '../../utils/recentTracks';

interface ShippingAddressFormState {
  recipientName: string;
  recipientWhatsapp: string;
  provinceName: string;
  cityName: string;
  districtName: string;
  postalCode: string;
  fullAddress: string;
}

const EMPTY_SHIPPING_FORM: ShippingAddressFormState = {
  recipientName: '',
  recipientWhatsapp: '',
  provinceName: '',
  cityName: '',
  districtName: '',
  postalCode: '',
  fullAddress: '',
};

const CHECKOUT_EXTRAS_STORAGE_KEY = 'yng_checkout_extras_v1';

function readStoredCheckoutExtras(): ExtraSelectionInput[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_EXTRAS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ExtraSelectionInput[]) : [];
  } catch {
    return [];
  }
}

export default function Checkout() {
  const { locale, t, pick } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const { checkedItems, uncheckAll } = useCartStore();

  const stateUuids = useMemo(() => {
    const rawState = location.state as { cartItemUuids?: unknown } | null;
    if (Array.isArray(rawState?.cartItemUuids)) {
      return rawState.cartItemUuids.filter(
        (uuid): uuid is string => typeof uuid === 'string' && uuid.length > 0
      );
    }
    return [];
  }, [location.state]);

  const targetUuids = useMemo(() => {
    if (stateUuids.length > 0) return stateUuids;
    if (checkedItems.size > 0) return [...checkedItems];
    return readCheckoutSelection();
  }, [checkedItems, stateUuids]);

  useEffect(() => {
    if (targetUuids.length > 0) {
      saveCheckoutSelection(targetUuids);
    }
  }, [targetUuids]);

  const cartQuery = useQuery({
    queryKey: cartQueryKeys.items,
    queryFn: getCartItems,
  });

  const addressesQuery = useQuery({
    queryKey: ['account', 'addresses'] as const,
    queryFn: listAddresses,
  });

  const configQuery = useQuery({
    queryKey: catalogQueryKeys.config,
    queryFn: getCatalogConfig,
  });

  const modelsQuery = useQuery({
    queryKey: catalogQueryKeys.models,
    queryFn: getCatalogModels,
    retry: false,
  });

  const extrasQuery = useQuery({
    queryKey: catalogQueryKeys.extras,
    queryFn: getMasterExtras,
    staleTime: 5 * 60_000,
  });

  const modelById = useMemo(() => {
    const map = new Map<number, PublicGarmentModelDto>();
    for (const model of modelsQuery.data ?? []) {
      map.set(model.id, model);
    }
    return map;
  }, [modelsQuery.data]);

  const [shippingMethod, setShippingMethod] = useState<ShippingMethod>(SHIPPING_METHOD.COURIER);
  const [addressMode, setAddressMode] = useState<'saved' | 'new'>('saved');
  const [selectedAddressUuid, setSelectedAddressUuid] = useState<string | null>(null);
  const [shippingForm, setShippingForm] = useState<ShippingAddressFormState>(EMPTY_SHIPPING_FORM);
  const [manualRegionIds, setManualRegionIds] = useState<IndonesiaRegionIds>({
    provinceId: null,
    regencyId: null,
    districtId: null,
  });
  const [selectedRateKey, setSelectedRateKey] = useState<string | null>(null);
  const [pickupName, setPickupName] = useState('');
  const [pickupWhatsapp, setPickupWhatsapp] = useState('');
  const [paymentScheme, setPaymentScheme] = useState<PaymentScheme>(PAYMENT_SCHEME.FULL);
  const [extraSelections, setExtraSelections] = useState<ExtraSelectionInput[]>(() =>
    readStoredCheckoutExtras()
  );
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (extraSelections.length > 0) {
        window.sessionStorage.setItem(CHECKOUT_EXTRAS_STORAGE_KEY, JSON.stringify(extraSelections));
      } else {
        window.sessionStorage.removeItem(CHECKOUT_EXTRAS_STORAGE_KEY);
      }
    } catch {
      // Abaikan error kuota storage
    }
  }, [extraSelections]);

  const handleRegionIdsChange = useCallback((ids: IndonesiaRegionIds) => {
    setManualRegionIds((prev) =>
      prev.provinceId === ids.provinceId &&
      prev.regencyId === ids.regencyId &&
      prev.districtId === ids.districtId
        ? prev
        : ids
    );
  }, []);

  const publicShippingConfig = configQuery.data?.shippingConfig;
  const enablePickup = publicShippingConfig?.enablePickup ?? true;

  useEffect(() => {
    if (!enablePickup && shippingMethod === SHIPPING_METHOD.PICKUP) {
      setShippingMethod(SHIPPING_METHOD.COURIER);
    }
  }, [enablePickup, shippingMethod]);

  const selectionSignature = targetUuids.join(',');
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const prevSignatureRef = useRef<string>(selectionSignature);

  useEffect(() => {
    if (prevSignatureRef.current !== selectionSignature) {
      prevSignatureRef.current = selectionSignature;
      idempotencyKeyRef.current = generateIdempotencyKey();
    }
  }, [selectionSignature]);

  // Isi bawaan nama & WA dari profil user jika kolom masih kosong
  useEffect(() => {
    if (!user) return;
    const defaultWa = user.whatsapp ? formatWhatsApp(user.whatsapp) : '';
    setPickupName((prev) => (prev.trim() ? prev : user.fullName));
    setPickupWhatsapp((prev) => (prev.trim() ? prev : defaultWa));
    setShippingForm((prev) => ({
      ...prev,
      recipientName: prev.recipientName.trim() ? prev.recipientName : user.fullName,
      recipientWhatsapp: prev.recipientWhatsapp.trim() ? prev.recipientWhatsapp : defaultWa,
    }));
  }, [user]);

  const addresses: UserAddressDto[] = useMemo(
    () => addressesQuery.data ?? [],
    [addressesQuery.data]
  );

  // Sinkronkan mode & alamat tersimpan bawaan
  useEffect(() => {
    if (addressesQuery.isLoading) return;
    if (addresses.length === 0) {
      setAddressMode('new');
      setSelectedAddressUuid(null);
      return;
    }
    const stillExists =
      selectedAddressUuid !== null &&
      addresses.some((addr) => addr.addressUuid === selectedAddressUuid);
    if (!stillExists) {
      const preferred = addresses.find((addr) => addr.isDefault) ?? addresses[0];
      setSelectedAddressUuid(preferred ? preferred.addressUuid : null);
    }
  }, [addresses, addressesQuery.isLoading, selectedAddressUuid]);

  const selectedItems = useMemo(() => {
    const allItems = cartQuery.data?.items ?? [];
    const targetSet = new Set(targetUuids);
    return allItems.filter((item) => targetSet.has(item.cartItemUuid));
  }, [cartQuery.data?.items, targetUuids]);

  const savedDestinationReady =
    addressMode === 'saved' && addresses.length > 0 && Boolean(selectedAddressUuid);
  const manualDestinationReady =
    (addressMode === 'new' || addresses.length === 0) &&
    shippingForm.provinceName.trim().length >= 2;
  const hasCourierDestination = savedDestinationReady || manualDestinationReady;

  const shippingRatesInput: ShippingRatesInputDto = useMemo(() => {
    const cartItemUuids = selectedItems.map((item) => item.cartItemUuid);
    if (shippingMethod === SHIPPING_METHOD.PICKUP) {
      return { cartItemUuids };
    }
    if (savedDestinationReady && selectedAddressUuid) {
      return {
        cartItemUuids,
        addressUuid: selectedAddressUuid,
      };
    }
    if (manualDestinationReady) {
      return {
        cartItemUuids,
        provinceId: manualRegionIds.provinceId,
        provinceName: shippingForm.provinceName.trim(),
        regencyId: manualRegionIds.regencyId,
        districtId: manualRegionIds.districtId,
      };
    }
    return { cartItemUuids };
  }, [
    manualDestinationReady,
    manualRegionIds.districtId,
    manualRegionIds.provinceId,
    manualRegionIds.regencyId,
    savedDestinationReady,
    selectedAddressUuid,
    selectedItems,
    shippingForm.provinceName,
    shippingMethod,
  ]);

  const shippingRatesEnabled =
    Boolean(user) &&
    selectedItems.length > 0 &&
    (shippingMethod === SHIPPING_METHOD.PICKUP || hasCourierDestination);

  const shippingRatesQuery = useQuery({
    queryKey: shippingQueryKeys.rates(shippingRatesInput),
    queryFn: () => getShippingRates(shippingRatesInput),
    enabled: shippingRatesEnabled,
    staleTime: 60_000,
    retry: 1,
  });

  const courierOptions: ShippingRateOptionDto[] = useMemo(
    () =>
      (shippingRatesQuery.data?.options ?? []).filter(
        (opt) => opt.method === SHIPPING_METHOD.COURIER
      ),
    [shippingRatesQuery.data?.options]
  );

  const pickupOption: ShippingRateOptionDto | undefined = useMemo(
    () =>
      (shippingRatesQuery.data?.options ?? []).find((opt) => opt.method === SHIPPING_METHOD.PICKUP),
    [shippingRatesQuery.data?.options]
  );

  useEffect(() => {
    if (shippingMethod === SHIPPING_METHOD.PICKUP) {
      setSelectedRateKey(
        pickupOption
          ? `${pickupOption.courierCode}:${pickupOption.serviceCode}`
          : 'PICKUP:SELF_PICKUP'
      );
      return;
    }

    if (courierOptions.length === 0) {
      setSelectedRateKey(null);
      return;
    }

    const stillAvailable =
      selectedRateKey !== null &&
      courierOptions.some((opt) => `${opt.courierCode}:${opt.serviceCode}` === selectedRateKey);
    if (!stillAvailable) {
      const first = courierOptions[0]!;
      setSelectedRateKey(`${first.courierCode}:${first.serviceCode}`);
    }
  }, [courierOptions, pickupOption, selectedRateKey, shippingMethod]);

  const selectedShippingOption: ShippingRateOptionDto | null = useMemo(() => {
    if (shippingMethod === SHIPPING_METHOD.PICKUP) {
      return (
        pickupOption ?? {
          method: SHIPPING_METHOD.PICKUP,
          courierCode: 'PICKUP',
          courierName: 'Ambil di Workshop',
          serviceCode: 'SELF_PICKUP',
          serviceName: 'Ambil Sendiri di Workshop',
          cost: 0,
          etd: 'Siap diambil setelah QC selesai',
          source: 'PICKUP',
        }
      );
    }
    if (!hasCourierDestination || !selectedRateKey) {
      return null;
    }
    return (
      courierOptions.find((opt) => `${opt.courierCode}:${opt.serviceCode}` === selectedRateKey) ??
      null
    );
  }, [courierOptions, hasCourierDestination, pickupOption, selectedRateKey, shippingMethod]);

  const masterExtras = useMemo(() => extrasQuery.data ?? [], [extrasQuery.data]);
  const extrasSummary = useMemo(
    () => calculateExtraLines(masterExtras, extraSelections),
    [masterExtras, extraSelections]
  );

  const checkoutSummary = useMemo(() => {
    const dpMinQty = cartQuery.data?.summary.dpMinQty ?? configQuery.data?.dpMinQty ?? 12;
    const dpPercent = cartQuery.data?.summary.dpPercent ?? configQuery.data?.dpPercent ?? 70;
    const hasUnavailable = selectedItems.some((item) => !item.isAvailable);
    const totalQty = selectedItems
      .filter((item) => item.isAvailable)
      .reduce((sum, item) => sum + item.itemQty, 0);
    const itemsSubtotalAmount = selectedItems
      .filter((item) => item.isAvailable)
      .reduce((sum, item) => sum + item.lineSubtotal, 0);
    const extrasTotal = extrasSummary.ok ? extrasSummary.total : 0;
    const subtotalAmount = itemsSubtotalAmount + extrasTotal;
    const dpEligible = !hasUnavailable && totalQty >= dpMinQty;
    const dpAmount = Math.round((subtotalAmount * dpPercent) / 100);
    const shippingFeeResolved =
      shippingMethod === SHIPPING_METHOD.PICKUP
        ? 0
        : selectedShippingOption
          ? selectedShippingOption.cost
          : null;
    const effectiveShippingFee = shippingFeeResolved ?? 0;
    const grandTotal = subtotalAmount + effectiveShippingFee;
    const settlementAmount = Math.max(0, grandTotal - dpAmount);

    return {
      hasUnavailable,
      totalQty,
      itemsSubtotalAmount,
      extrasTotal,
      extrasLines: extrasSummary.ok ? extrasSummary.lines : [],
      subtotalAmount,
      shippingFeeResolved,
      grandTotal,
      dpMinQty,
      dpPercent,
      dpEligible,
      dpAmount,
      settlementAmount,
      missingForDp: Math.max(0, dpMinQty - totalQty),
      payableNow: paymentScheme === PAYMENT_SCHEME.DP && dpEligible ? dpAmount : grandTotal,
    };
  }, [
    cartQuery.data?.summary.dpMinQty,
    cartQuery.data?.summary.dpPercent,
    configQuery.data?.dpMinQty,
    configQuery.data?.dpPercent,
    extrasSummary,
    paymentScheme,
    selectedItems,
    selectedShippingOption,
    shippingMethod,
  ]);

  // Turunkan ke skema LUNAS bila total qty item terpilih tidak lagi memenuhi DP
  useEffect(() => {
    if (!checkoutSummary.dpEligible && paymentScheme === PAYMENT_SCHEME.DP) {
      setPaymentScheme(PAYMENT_SCHEME.FULL);
    }
  }, [checkoutSummary.dpEligible, paymentScheme]);

  const createOrderMutation = useMutation({
    mutationFn: ({
      payload,
      idempotencyKey,
    }: {
      payload: CreateOrderRequestDto;
      idempotencyKey: string;
    }) => createOrder(payload, idempotencyKey),
    onSuccess: async (order) => {
      const phoneLast4 = order.customerWhatsapp.replace(/\D/g, '').slice(-4);
      if (/^[0-9]{4}$/.test(phoneLast4)) {
        saveRecentTrack({
          orderCode: order.orderCode,
          phoneLast4,
          summary: buildRecentTrackSummary(order),
        });
      }
      queryClient.setQueryData(orderQueryKeys.detail(order.transactionUuid), order);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: cartQueryKeys.items }),
        queryClient.invalidateQueries({ queryKey: orderQueryKeys.all }),
      ]);
      uncheckAll();
      clearCheckoutSelection();
      setExtraSelections([]);
      if (typeof window !== 'undefined') {
        window.sessionStorage.removeItem(CHECKOUT_EXTRAS_STORAGE_KEY);
      }
      toast(
        pick(`Pesanan ${order.orderCode} berhasil dibuat.`, `Order ${order.orderCode} created.`),
        'ok'
      );
      navigate(`/pesanan/${order.transactionUuid}`, {
        replace: true,
        state: { justCreated: true },
      });
    },
    onError: (err) => {
      const parsed = extractApiError(
        err,
        pick(
          'Gagal membuat pesanan. Silakan periksa kembali data Anda.',
          'Failed to create order. Please review your details.'
        )
      );
      const detailMsg =
        parsed.details.length > 0
          ? `${parsed.message} (${parsed.details.join('; ')})`
          : parsed.message;
      setFormError(detailMsg);
      toast(parsed.message, 'err');
      if (err instanceof ApiClientError && (err.status === 400 || err.status === 409)) {
        idempotencyKeyRef.current = generateIdempotencyKey();
      }
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    if (selectedItems.length === 0) {
      setFormError(
        pick(
          'Tidak ada item keranjang yang dipilih untuk checkout.',
          'No cart items selected for checkout.'
        )
      );
      return;
    }

    if (checkoutSummary.hasUnavailable) {
      setFormError(
        pick(
          'Sebagian item yang dipilih sudah tidak tersedia. Kembali ke keranjang untuk memperbarui atau menghapusnya.',
          'Some selected items are no longer available. Return to your cart to update or remove them.'
        )
      );
      return;
    }

    const effectiveScheme: PaymentScheme =
      paymentScheme === PAYMENT_SCHEME.DP && checkoutSummary.dpEligible
        ? PAYMENT_SCHEME.DP
        : PAYMENT_SCHEME.FULL;

    const cartItemUuids = selectedItems.map((item) => item.cartItemUuid);

    if (shippingMethod === SHIPPING_METHOD.COURIER) {
      if (!selectedShippingOption || selectedShippingOption.method !== SHIPPING_METHOD.COURIER) {
        setFormError(
          pick(
            'Pilih tujuan pengiriman serta layanan kurir terlebih dahulu.',
            'Please choose a shipping destination and courier service first.'
          )
        );
        return;
      }

      if (addressMode === 'saved' && addresses.length > 0) {
        if (!selectedAddressUuid) {
          setFormError(
            pick(
              'Pilih alamat pengiriman tersimpan terlebih dahulu.',
              'Please select a saved shipping address first.'
            )
          );
          return;
        }
        createOrderMutation.mutate({
          idempotencyKey: idempotencyKeyRef.current,
          payload: {
            cartItemUuids,
            fulfillmentType: FULFILLMENT_TYPE.SHIP,
            shippingMethod: SHIPPING_METHOD.COURIER,
            courierCode: selectedShippingOption.courierCode,
            serviceCode: selectedShippingOption.serviceCode,
            addressUuid: selectedAddressUuid,
            paymentScheme: effectiveScheme,
            ...(extraSelections.length > 0 ? { extras: extraSelections } : {}),
          },
        });
        return;
      }

      const recipientName = shippingForm.recipientName.trim();
      const normalizedWa = normalizeWhatsApp(shippingForm.recipientWhatsapp);
      const provinceName = shippingForm.provinceName.trim();
      const cityName = shippingForm.cityName.trim();
      const districtName = shippingForm.districtName.trim();
      const postalCode = shippingForm.postalCode.trim();
      const fullAddress = shippingForm.fullAddress.trim();

      if (recipientName.length < 2) {
        setFormError(
          pick('Nama penerima minimal 2 karakter.', 'Recipient name must be at least 2 characters.')
        );
        return;
      }
      if (!normalizedWa) {
        setFormError(
          pick(
            'Format nomor telepon penerima tidak valid.',
            'Invalid recipient phone number format.'
          )
        );
        return;
      }
      if (provinceName.length < 2 || cityName.length < 2 || districtName.length < 2) {
        setFormError(
          pick(
            'Provinsi, kota/kabupaten, dan kecamatan wajib diisi lengkap.',
            'Province, city, and district are required.'
          )
        );
        return;
      }
      if (!/^[0-9]{5}$/.test(postalCode)) {
        setFormError(
          pick('Kode pos harus terdiri dari 5 digit angka.', 'Postal code must be 5 digits.')
        );
        return;
      }
      if (fullAddress.length < 5) {
        setFormError(
          pick(
            'Alamat lengkap minimal 5 karakter.',
            'Full street address must be at least 5 characters.'
          )
        );
        return;
      }

      createOrderMutation.mutate({
        idempotencyKey: idempotencyKeyRef.current,
        payload: {
          cartItemUuids,
          fulfillmentType: FULFILLMENT_TYPE.SHIP,
          shippingMethod: SHIPPING_METHOD.COURIER,
          courierCode: selectedShippingOption.courierCode,
          serviceCode: selectedShippingOption.serviceCode,
          provinceId: manualRegionIds.provinceId,
          regencyId: manualRegionIds.regencyId,
          districtId: manualRegionIds.districtId,
          address: {
            recipientName,
            recipientWhatsapp: normalizedWa,
            provinceName,
            cityName,
            districtName,
            postalCode,
            fullAddress,
            provinceId: manualRegionIds.provinceId,
            regencyId: manualRegionIds.regencyId,
            districtId: manualRegionIds.districtId,
          },
          paymentScheme: effectiveScheme,
          ...(extraSelections.length > 0 ? { extras: extraSelections } : {}),
        },
      });
      return;
    }

    const trimmedPickupName = pickupName.trim();
    const normalizedPickupWa = normalizeWhatsApp(pickupWhatsapp);
    if (trimmedPickupName.length < 2) {
      setFormError(
        pick(
          'Nama pengambil pesanan minimal 2 karakter.',
          'Pickup contact name must be at least 2 characters.'
        )
      );
      return;
    }
    if (!normalizedPickupWa) {
      setFormError(
        pick(
          'Format nomor telepon pengambil pesanan tidak valid.',
          'Invalid pickup phone number format.'
        )
      );
      return;
    }

    createOrderMutation.mutate({
      idempotencyKey: idempotencyKeyRef.current,
      payload: {
        cartItemUuids,
        fulfillmentType: FULFILLMENT_TYPE.PICKUP,
        shippingMethod: SHIPPING_METHOD.PICKUP,
        courierCode: 'PICKUP',
        serviceCode: 'SELF_PICKUP',
        pickupName: trimmedPickupName,
        pickupWhatsapp: normalizedPickupWa,
        paymentScheme: effectiveScheme,
        ...(extraSelections.length > 0 ? { extras: extraSelections } : {}),
      },
    });
  }

  if (cartQuery.isLoading) {
    return (
      <div className="w-full space-y-6">
        <div className="space-y-2 border-b border-line pb-5">
          <Skeleton className="h-3 w-36" />
          <Skeleton className="h-9 w-64" />
        </div>
        <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <div className="w-full min-w-0 space-y-4 lg:col-span-7">
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <div className="w-full min-w-0 lg:col-span-5">
            <CardSkeleton />
          </div>
        </div>
      </div>
    );
  }

  if (cartQuery.error) {
    const parsed = extractApiError(
      cartQuery.error,
      pick('Gagal memuat data checkout dari keranjang.', 'Failed to load checkout data from cart.')
    );
    return (
      <div className="mx-auto max-w-2xl py-6">
        <ErrorState
          eyebrow={t('common.errorEyebrow')}
          retryLabel={t('common.retry')}
          title={pick('Halaman checkout belum dapat dimuat', 'Checkout page could not be loaded')}
          message={parsed.message}
          retry={() => void cartQuery.refetch()}
        />
      </div>
    );
  }

  if (selectedItems.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-8">
        <EmptyState
          title={pick('Belum ada item keranjang dipilih', 'No cart items selected')}
          description={pick(
            'Pilih minimal satu konfigurasi Custom Lab di keranjang sebelum melanjutkan ke tahap checkout.',
            'Select at least one Custom Lab configuration in your cart before proceeding to checkout.'
          )}
          action={
            <div className="flex flex-wrap justify-center gap-3">
              <Link to="/keranjang" className="btn-primary">
                {pick('Kembali ke Keranjang', 'Back to Cart')}
              </Link>
              <Link to="/custom-lab" className="btn-secondary">
                {pick('Buka Custom Lab', 'Open Custom Lab')}
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  return (
    <div className="w-full space-y-6 pb-28 lg:pb-10">
      <EditorialBackBar
        fallbackTo="/keranjang"
        breadcrumbs={[
          { label: t('breadcrumb.home'), to: '/' },
          { label: t('breadcrumb.cart'), to: '/keranjang' },
          { label: t('breadcrumb.checkout') },
        ]}
      />

      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div className="min-w-0">
          <p className="eyebrow">YNG Studio · {pick('Checkout Pesanan', 'Order Checkout')}</p>
          <h1 className="mt-2 font-display text-2xl font-semibold text-ink sm:text-3xl">
            {pick('Konfirmasi Pengiriman & Pembayaran', 'Confirm Delivery & Payment')}
          </h1>
        </div>
      </header>

      {checkoutSummary.hasUnavailable ? (
        <div
          role="alert"
          className="rounded-sm border border-red-200 bg-red-50 px-4 py-3.5 text-xs leading-relaxed text-status-err sm:text-sm"
        >
          {pick(
            <>
              Sebagian item yang dipilih sudah tidak tersedia karena pembaruan katalog. Kembali ke{' '}
              <Link to="/keranjang" className="font-semibold underline">
                Keranjang
              </Link>{' '}
              untuk memperbarui atau menghapus item terkait.
            </>,
            <>
              Some selected items are unavailable due to catalog updates. Return to your{' '}
              <Link to="/keranjang" className="font-semibold underline">
                Cart
              </Link>{' '}
              to update or remove them.
            </>
          )}
        </div>
      ) : null}

      {formError ? (
        <div
          role="alert"
          className="rounded-sm border border-red-200 bg-red-50 px-4 py-3.5 text-xs leading-relaxed text-status-err sm:text-sm"
        >
          {formError}
        </div>
      ) : null}

      <form
        onSubmit={handleSubmit}
        className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-12"
      >
        {/* Kolom Kiri: Pengiriman, Pembayaran, & Rincian Item */}
        <div className="w-full min-w-0 space-y-6 lg:col-span-7">
          {/* Metode Pengiriman / Pengambilan */}
          <section className="rounded-sm border border-line bg-white p-5 sm:p-6">
            <div className="border-b border-line pb-4">
              <p className="eyebrow">{pick('Pengiriman', 'Delivery')}</p>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                {pick('Pilih Metode Penerimaan Pesanan', 'Choose Fulfillment Method')}
              </h2>
            </div>

            <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setShippingMethod(SHIPPING_METHOD.COURIER)}
                className={`flex min-h-touch w-full flex-col items-start rounded-sm border p-4 text-left transition-colors duration-[180ms] ${
                  shippingMethod === SHIPPING_METHOD.COURIER
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-parchment text-ink hover:border-ink'
                }`}
              >
                <span className="font-display text-sm font-semibold">
                  {pick('Kirim via Ekspedisi', 'Courier Delivery')}
                </span>
                <span
                  className={`mt-1 text-xs ${
                    shippingMethod === SHIPPING_METHOD.COURIER
                      ? 'text-neutral-300'
                      : 'text-ink-muted'
                  }`}
                >
                  {pick(
                    'Ongkir dihitung otomatis dari berat produk & tujuan (cukup 1x bayar).',
                    'Shipping calculated automatically from product weight & destination (single payment).'
                  )}
                </span>
              </button>

              {enablePickup ? (
                <button
                  type="button"
                  onClick={() => setShippingMethod(SHIPPING_METHOD.PICKUP)}
                  className={`flex min-h-touch w-full flex-col items-start rounded-sm border p-4 text-left transition-colors duration-[180ms] ${
                    shippingMethod === SHIPPING_METHOD.PICKUP
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-parchment text-ink hover:border-ink'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold">
                      {pick('Ambil di Workshop', 'Workshop Pickup')}
                    </span>
                    <span className="tabular-price text-xs font-bold">Rp 0</span>
                  </div>
                  <span
                    className={`mt-1 text-xs ${
                      shippingMethod === SHIPPING_METHOD.PICKUP
                        ? 'text-neutral-300'
                        : 'text-ink-muted'
                    }`}
                  >
                    {pick(
                      'Ambil langsung di workshop tanpa biaya ongkos kirim.',
                      'Pick up directly at workshop with zero shipping fee.'
                    )}
                  </span>
                </button>
              ) : null}
            </div>

            {shippingMethod === SHIPPING_METHOD.COURIER ? (
              <div className="mt-5 space-y-4">
                {addresses.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAddressMode('saved')}
                      className={`inline-flex min-h-touch items-center rounded-sm border px-4 text-xs font-semibold transition-colors duration-[180ms] ${
                        addressMode === 'saved'
                          ? 'border-ink bg-ink text-white'
                          : 'border-line bg-surface text-ink hover:border-ink'
                      }`}
                    >
                      {pick('Pilih Alamat Tersimpan', 'Saved Addresses')} ({addresses.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddressMode('new')}
                      className={`inline-flex min-h-touch items-center rounded-sm border px-4 text-xs font-semibold transition-colors duration-[180ms] ${
                        addressMode === 'new'
                          ? 'border-ink bg-ink text-white'
                          : 'border-line bg-surface text-ink hover:border-ink'
                      }`}
                    >
                      {pick('+ Pakai Alamat Baru', '+ Use New Address')}
                    </button>
                  </div>
                ) : null}

                {addressMode === 'saved' && addresses.length > 0 ? (
                  <div className="space-y-2.5">
                    {addresses.map((addr) => {
                      const active = selectedAddressUuid === addr.addressUuid;
                      return (
                        <button
                          key={addr.addressUuid}
                          type="button"
                          onClick={() => setSelectedAddressUuid(addr.addressUuid)}
                          className={`w-full rounded-sm border p-4 text-left transition-colors duration-[180ms] ${
                            active
                              ? 'border-ink bg-parchment ring-1 ring-ink'
                              : 'border-line bg-surface hover:border-ink'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-display text-sm font-semibold text-ink">
                                {addr.label}
                              </span>
                              {addr.isDefault ? (
                                <Badge variant="ok">{pick('Utama', 'Default')}</Badge>
                              ) : null}
                            </div>
                            <span className="tabular-price text-xs text-ink-muted">
                              {formatWhatsApp(addr.recipientWhatsapp)}
                            </span>
                          </div>
                          <p className="mt-1.5 text-sm font-medium text-ink">
                            {addr.recipientName}
                          </p>
                          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                            {addr.fullAddress}, {addr.districtName}, {addr.cityName},{' '}
                            {addr.provinceName}{' '}
                            <span className="tabular-price">{addr.postalCode}</span>
                          </p>
                        </button>
                      );
                    })}
                    <p className="text-xs text-muted">
                      {pick(
                        <>
                          Kelola alamat tersimpan di{' '}
                          <Link to="/akun" className="font-semibold text-ink underline">
                            Akun Saya
                          </Link>
                          .
                        </>,
                        <>
                          Manage saved addresses in{' '}
                          <Link to="/akun" className="font-semibold text-ink underline">
                            My Account
                          </Link>
                          .
                        </>
                      )}
                    </p>
                  </div>
                ) : (
                  <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="checkout-recipient-name"
                        className="block text-xs font-semibold text-ink"
                      >
                        {pick('Nama Penerima', 'Recipient Name')}
                      </label>
                      <input
                        id="checkout-recipient-name"
                        type="text"
                        required
                        maxLength={150}
                        value={shippingForm.recipientName}
                        onChange={(e) =>
                          setShippingForm((prev) => ({ ...prev, recipientName: e.target.value }))
                        }
                        placeholder={pick('Nama lengkap penerima', 'Recipient full name')}
                        className="input-sharp mt-1.5"
                      />
                    </div>

                    <div>
                      <PhoneInput
                        id="checkout-recipient-wa"
                        label={pick('Nomor Telepon Penerima', 'Recipient Phone Number')}
                        value={shippingForm.recipientWhatsapp}
                        onChange={(next) =>
                          setShippingForm((prev) => ({
                            ...prev,
                            recipientWhatsapp: next,
                          }))
                        }
                        required
                      />
                      {user && !user.whatsapp && !shippingForm.recipientWhatsapp.trim() ? (
                        <p className="mt-1.5 text-[11px] font-medium text-crimson">
                          {pick(
                            'Akun Google Anda belum menyimpan nomor telepon — lengkapi nomor aktif di atas sebelum membuat pesanan.',
                            'Your Google account has no saved phone number yet — please enter an active number above before placing your order.'
                          )}
                        </p>
                      ) : null}
                    </div>

                    <div className="sm:col-span-2">
                      <IndonesiaRegionFields
                        idPrefix="checkout"
                        columns={2}
                        value={{
                          provinceName: shippingForm.provinceName,
                          cityName: shippingForm.cityName,
                          districtName: shippingForm.districtName,
                          postalCode: shippingForm.postalCode,
                        }}
                        onRegionIdsChange={handleRegionIdsChange}
                        onChange={(region) =>
                          setShippingForm((prev) => ({
                            ...prev,
                            provinceName: region.provinceName,
                            cityName: region.cityName,
                            districtName: region.districtName,
                            postalCode: region.postalCode,
                          }))
                        }
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="checkout-full-address"
                        className="block text-xs font-semibold text-ink"
                      >
                        {pick('Alamat Lengkap', 'Full Address')}
                      </label>
                      <textarea
                        id="checkout-full-address"
                        required
                        rows={3}
                        maxLength={500}
                        value={shippingForm.fullAddress}
                        onChange={(e) =>
                          setShippingForm((prev) => ({ ...prev, fullAddress: e.target.value }))
                        }
                        placeholder={pick(
                          'Nama jalan, no., RT/RW, patokan',
                          'Street, unit, landmarks'
                        )}
                        className="input-sharp mt-1.5 min-h-[88px] resize-y py-2"
                      />
                    </div>
                  </div>
                )}

                {/* Pilihan Kurir & Layanan Otomatis */}
                <div className="border-t border-line pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="eyebrow">{pick('Layanan Ekspedisi', 'Courier Options')}</p>
                      <h3 className="mt-0.5 font-display text-sm font-semibold text-ink">
                        {pick('Pilih Kurir & Paket Pengiriman', 'Select Courier & Service')}
                      </h3>
                    </div>
                    {shippingRatesQuery.data ? (
                      <span className="tabular-price rounded-[2px] border border-line bg-parchment px-2.5 py-1 text-xs font-medium text-ink">
                        {pick('Estimasi berat:', 'Est. weight:')}{' '}
                        {formatWeightGram(shippingRatesQuery.data.totalWeightGram)} &rarr;{' '}
                        {pick('dibulatkan', 'chargeable')}{' '}
                        <strong>{shippingRatesQuery.data.chargeableWeightKg} kg</strong>
                      </span>
                    ) : null}
                  </div>

                  {!hasCourierDestination ? (
                    <p className="mt-3 rounded-sm border border-line bg-parchment px-3.5 py-3 text-xs text-ink-muted">
                      {pick(
                        'Pilih alamat tersimpan atau isi provinsi tujuan di atas untuk melihat estimasi berat dan tarif ongkir otomatis.',
                        'Select a saved address or enter destination province above to calculate shipping rates.'
                      )}
                    </p>
                  ) : shippingRatesQuery.isLoading ? (
                    <div className="mt-3 space-y-2.5">
                      <Skeleton className="h-14 w-full" />
                      <Skeleton className="h-14 w-full" />
                    </div>
                  ) : shippingRatesQuery.isError ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-sm border border-red-200 bg-red-50 px-3.5 py-3 text-xs text-status-err">
                      <span>
                        {pick(
                          'Gagal menghitung ongkos kirim untuk tujuan tersebut.',
                          'Failed to calculate shipping rates for this destination.'
                        )}
                      </span>
                      <button
                        type="button"
                        onClick={() => void shippingRatesQuery.refetch()}
                        className="font-semibold underline"
                      >
                        {t('common.retry')}
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-2">
                      {courierOptions.map((option) => {
                        const rateKey = `${option.courierCode}:${option.serviceCode}`;
                        const active = selectedRateKey === rateKey;
                        return (
                          <button
                            key={rateKey}
                            type="button"
                            onClick={() => setSelectedRateKey(rateKey)}
                            className={`flex w-full items-center justify-between gap-3 rounded-sm border p-3.5 text-left transition-colors duration-[180ms] ${
                              active
                                ? 'border-ink bg-ink text-white'
                                : 'border-line bg-parchment text-ink hover:border-ink'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="font-display text-sm font-semibold">
                                  {option.courierName} · {option.serviceName}
                                </p>
                                <span
                                  className={`rounded-sm border px-1.5 py-0.5 text-[10px] font-medium ${
                                    active
                                      ? 'border-white/20 bg-white/10 text-neutral-200'
                                      : 'border-line bg-surface text-ink-muted'
                                  }`}
                                >
                                  {formatShippingRateSourceLabel(option.source, locale)}
                                </span>
                              </div>
                              <p
                                className={`mt-0.5 text-xs ${
                                  active ? 'text-neutral-300' : 'text-ink-muted'
                                }`}
                              >
                                {pick('Estimasi tiba', 'Est. delivery')}: {option.etd}
                              </p>
                            </div>
                            <span className="tabular-price shrink-0 text-sm font-bold">
                              {formatRupiah(option.cost)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="rounded-sm border border-line bg-parchment p-4 text-xs leading-relaxed text-ink-muted">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-semibold text-ink">
                      {pick('Pengambilan Langsung di Workshop', 'Direct Workshop Pickup')}
                    </p>
                    <span className="tabular-price font-semibold text-ink">Rp 0</span>
                  </div>
                  <p className="mt-1.5">
                    {publicShippingConfig?.pickupAddress ??
                      'Workshop YNG Apparel, Batam, Kepulauan Riau'}
                  </p>
                  {publicShippingConfig?.pickupHours ? (
                    <p className="mt-1 text-ink-muted">
                      {pick('Jam operasional:', 'Hours:')}{' '}
                      <span className="font-medium text-ink">
                        {publicShippingConfig.pickupHours}
                      </span>
                    </p>
                  ) : null}
                  <p className="mt-2">
                    {pick(
                      <>
                        Status pesanan akan berubah menjadi <strong>Siap Diambil</strong> pada
                        halaman detail pesanan setelah pressing &amp; QC selesai.
                      </>,
                      <>
                        Your order status will update to <strong>Ready for Pickup</strong> once
                        pressing &amp; QC are completed.
                      </>
                    )}
                  </p>
                </div>

                <div className="grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="checkout-pickup-name"
                      className="block text-xs font-semibold text-ink"
                    >
                      {pick('Nama Pengambil', 'Pickup Contact Name')}
                    </label>
                    <input
                      id="checkout-pickup-name"
                      type="text"
                      required
                      maxLength={150}
                      value={pickupName}
                      onChange={(e) => setPickupName(e.target.value)}
                      placeholder={pick('Nama yang akan mengambil', 'Name of person picking up')}
                      className="input-sharp mt-1.5"
                    />
                  </div>
                  <div>
                    <PhoneInput
                      id="checkout-pickup-wa"
                      label={pick('Nomor Telepon Pengambil', 'Pickup Phone Number')}
                      value={pickupWhatsapp}
                      onChange={setPickupWhatsapp}
                      required
                    />
                    {user && !user.whatsapp && !pickupWhatsapp.trim() ? (
                      <p className="mt-1.5 text-[11px] font-medium text-crimson">
                        {pick(
                          'Akun Google Anda belum menyimpan nomor telepon — lengkapi nomor aktif di atas sebelum membuat pesanan.',
                          'Your Google account has no saved phone number yet — please enter an active number above before placing your order.'
                        )}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </section>

          {/* Skema Pembayaran */}
          <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
            <div className="border-b border-line pb-4">
              <p className="eyebrow">{pick('Pembayaran', 'Payment')}</p>
              <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                {pick('Pilih Pembayaran Lunas atau DP', 'Choose Full Payment or Deposit')}{' '}
                <span className="tabular-price">{checkoutSummary.dpPercent}%</span>
              </h2>
            </div>

            <div className="mt-4 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentScheme(PAYMENT_SCHEME.FULL)}
                className={`flex min-h-touch w-full flex-col justify-between rounded-sm border p-4 text-left transition-colors duration-[180ms] ${
                  paymentScheme === PAYMENT_SCHEME.FULL
                    ? 'border-ink bg-ink text-white'
                    : 'border-line bg-parchment text-ink hover:border-ink'
                }`}
              >
                <div className="w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold">
                      {pick('Lunas (100%) · 1x Bayar', 'Full Payment (100%) · Single Pay')}
                    </span>
                    <span className="tabular-price text-sm font-bold">
                      {formatRupiah(checkoutSummary.grandTotal)}
                    </span>
                  </div>
                  <p
                    className={`mt-1.5 text-xs ${
                      paymentScheme === PAYMENT_SCHEME.FULL ? 'text-neutral-300' : 'text-ink-muted'
                    }`}
                  >
                    {pick(
                      'Sudah termasuk biaya produksi + ongkos kirim — cukup 1x transfer & upload bukti.',
                      'Includes production + shipping — only 1 bank transfer & proof upload required.'
                    )}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={!checkoutSummary.dpEligible}
                onClick={() => {
                  if (checkoutSummary.dpEligible) {
                    setPaymentScheme(PAYMENT_SCHEME.DP);
                  }
                }}
                className={`flex min-h-touch w-full flex-col justify-between rounded-sm border p-4 text-left transition-colors duration-[180ms] ${
                  !checkoutSummary.dpEligible
                    ? 'cursor-not-allowed border-line bg-parchment/70 opacity-60'
                    : paymentScheme === PAYMENT_SCHEME.DP
                      ? 'border-ink bg-ink text-white'
                      : 'border-line bg-parchment text-ink hover:border-ink'
                }`}
              >
                <div className="w-full">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-sm font-semibold">
                      {getLocalizedPaymentSchemeLabel(
                        PAYMENT_SCHEME.DP,
                        checkoutSummary.dpPercent,
                        locale
                      )}
                    </span>
                    <span className="tabular-price text-sm font-bold">
                      {formatRupiah(checkoutSummary.dpAmount)}
                    </span>
                  </div>
                  {checkoutSummary.dpEligible ? (
                    <p
                      className={`mt-1.5 text-xs ${
                        paymentScheme === PAYMENT_SCHEME.DP ? 'text-neutral-300' : 'text-ink-muted'
                      }`}
                    >
                      {pick('Sisa pelunasan', 'Remaining balance')}{' '}
                      <span className="tabular-price font-semibold">
                        {formatRupiah(checkoutSummary.settlementAmount)}
                      </span>{' '}
                      {pick('dibayar setelah pressing & QC.', 'paid after pressing & QC.')}
                    </p>
                  ) : (
                    <p className="mt-1.5 text-xs text-ink-muted">
                      {pick(
                        <>
                          Minimal{' '}
                          <span className="tabular-price font-semibold text-ink">
                            {checkoutSummary.dpMinQty} pcs
                          </span>{' '}
                          pada item terpilih (kurang{' '}
                          <span className="tabular-price font-semibold text-ink">
                            {checkoutSummary.missingForDp} pcs
                          </span>
                          ).
                        </>,
                        <>
                          Minimum{' '}
                          <span className="tabular-price font-semibold text-ink">
                            {checkoutSummary.dpMinQty} pcs
                          </span>{' '}
                          on selected items (add{' '}
                          <span className="tabular-price font-semibold text-ink">
                            {checkoutSummary.missingForDp} pcs
                          </span>
                          ).
                        </>
                      )}
                    </p>
                  )}
                </div>
              </button>
            </div>
          </section>

          {/* Tambahan Kemasan & Merchandise (Extra) */}
          {masterExtras.length > 0 ? (
            <ExtrasSelectorPanel
              extras={masterExtras}
              selections={extraSelections}
              onChange={setExtraSelections}
            />
          ) : null}

          {/* Rincian Item Terpilih */}
          <section className="rounded-sm border border-line bg-surface p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-4">
              <div>
                <p className="eyebrow">{pick('Rincian Item', 'Items')}</p>
                <h2 className="mt-1 font-display text-lg font-semibold text-ink">
                  {pick('Item yang Akan Diproduksi', 'Items for Production')} (
                  {selectedItems.length})
                </h2>
              </div>
              <span className="tabular-price text-xs font-semibold text-ink-muted">
                {checkoutSummary.totalQty} pcs
              </span>
            </div>

            <div className="mt-4 space-y-3.5">
              {selectedItems.map((item, idx) => {
                const pricing = item.pricing;
                const colorName =
                  pricing?.colorName ??
                  item.config.colorName ??
                  (item.config.isCustomColor
                    ? pick('Warna Custom', 'Custom Color')
                    : pick('Preset warna', 'Preset color'));
                const colorHex = pricing?.colorHex ?? item.config.colorHex;
                const catalogModel = modelById.get(item.modelId);
                const thumbnailUrl = resolveModelColorImageUrl(catalogModel, colorName);

                return (
                  <article
                    key={item.cartItemUuid}
                    className="rounded-sm border border-line bg-parchment/75 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <div className="aspect-[3/4] w-14 shrink-0 overflow-hidden rounded-sm border border-line bg-stone">
                          {thumbnailUrl ? (
                            <img
                              src={thumbnailUrl}
                              alt={pricing?.modelName ?? `Item #${idx + 1}`}
                              className="h-full w-full object-cover object-center"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center font-display text-xs font-bold uppercase tracking-wider text-ink-muted">
                              {(pricing?.modelName ?? `#${idx + 1}`).slice(0, 2)}
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display text-sm font-semibold text-ink sm:text-base">
                              {pricing?.modelName ?? `Item #${idx + 1}`}
                            </h3>
                            {item.config.isCustomColor ? (
                              <Badge variant="warn">
                                {pick('Warna Custom · WA', 'Custom Color · WA')}
                              </Badge>
                            ) : null}
                          </div>
                          <p className="mt-1 text-xs text-ink-muted">
                            {pick('Bahan:', 'Fabric:')}{' '}
                            <span className="font-medium text-ink">
                              {pricing?.fabricName ?? `#${item.fabricId}`}
                            </span>{' '}
                            · {pick('Warna:', 'Color:')}{' '}
                            <span className="inline-flex items-center gap-1.5 font-medium text-ink">
                              {colorHex ? (
                                <span
                                  className="inline-block h-2.5 w-2.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: colorHex }}
                                  aria-hidden="true"
                                />
                              ) : null}
                              <span>{colorName}</span>
                            </span>
                          </p>
                        </div>
                      </div>

                      <div className="text-right">
                        <p className="tabular-price text-sm font-bold text-ink sm:text-base">
                          {item.isAvailable ? formatRupiah(item.lineSubtotal) : '—'}
                        </p>
                        <p className="tabular-price text-xs text-ink-muted">{item.itemQty} pcs</p>
                      </div>
                    </div>

                    {pricing ? (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {pricing.sizes.map((s) => (
                          <span
                            key={s.sizeId}
                            className="inline-flex items-center gap-1.5 rounded-sm border border-line bg-surface px-2.5 py-1 text-xs"
                          >
                            <span className="font-sans font-semibold text-ink">{s.sizeCode}</span>
                            <span className="tabular-price text-ink-muted">× {s.qty}</span>
                            <span className="tabular-price text-ink">
                              ({formatRupiah(s.unitPrice)})
                            </span>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {item.config.prints.length > 0 ? (
                      <ul className="mt-3 space-y-1">
                        {item.config.prints.map((spot, spotIdx) => {
                          const matched = pricing?.prints[spotIdx];
                          return (
                            <li
                              key={`${item.cartItemUuid}-print-${spotIdx}`}
                              className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted"
                            >
                              <span>
                                {pick('Sablon', 'Print')}{' '}
                                {getLocalizedPrintPositionLabel(spot.printPosition, locale)}
                                {matched ? ` · ${matched.printSizeName}` : ''}
                              </span>
                              {spot.needsDesignHelp ? (
                                <span className="font-medium text-ink">
                                  {pick('Bantuan Desain Gratis', 'Free Design Help')}
                                </span>
                              ) : (
                                <span className="truncate font-sans text-[11px] text-ink">
                                  {spot.fileName ?? pick('File terunggah', 'File uploaded')}
                                </span>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="mt-2 text-xs text-ink-muted">
                        {pick('Polos (tanpa sablon)', 'Plain (no prints)')}
                      </p>
                    )}

                    {item.config.productionNotes ? (
                      <p className="mt-2 rounded-sm border border-line bg-surface px-3 py-2 text-xs text-ink-muted">
                        <span className="font-semibold text-ink">
                          {pick('Catatan: ', 'Notes: ')}
                        </span>
                        {item.config.productionNotes}
                      </p>
                    ) : null}
                  </article>
                );
              })}
            </div>
          </section>
        </div>

        {/* Kolom Kanan: Ringkasan Pesanan Kontras Deep Obsidian */}
        <aside className="w-full min-w-0 lg:sticky lg:top-24 lg:col-span-5">
          <div className="w-full space-y-5 rounded-sm border border-white/10 bg-ink p-5 text-white sm:p-6">
            <div className="border-b border-white/10 pb-4">
              <p className="font-sans text-[11px] font-semibold uppercase tracking-[0.1em] text-neutral-400">
                {pick('Ringkasan Tagihan', 'Receipt Summary')}
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-[#F5F3EF]">
                {pick('Ringkasan Pesanan', 'Order Summary')}
              </h2>
            </div>

            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-neutral-400">{pick('Item tercentang', 'Selected items')}</dt>
                <dd className="tabular-price font-semibold text-[#F5F3EF]">
                  {selectedItems.length} {pick('item', 'items')} · {checkoutSummary.totalQty} pcs
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-neutral-400">{pick('Metode terima', 'Fulfillment')}</dt>
                <dd className="text-right font-medium text-[#F5F3EF]">
                  {shippingMethod === SHIPPING_METHOD.PICKUP
                    ? pick('Ambil di Workshop', 'Workshop Pickup')
                    : selectedShippingOption
                      ? `${selectedShippingOption.courierCode} ${selectedShippingOption.serviceCode}`
                      : pick('Kirim via Ekspedisi', 'Courier Delivery')}
                </dd>
              </div>
              {shippingRatesQuery.data ? (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-neutral-400">{pick('Estimasi berat', 'Total weight')}</dt>
                  <dd className="tabular-price font-medium text-neutral-300">
                    {formatWeightGram(shippingRatesQuery.data.totalWeightGram)} (
                    {shippingRatesQuery.data.chargeableWeightKg} kg)
                  </dd>
                </div>
              ) : null}
              <div className="flex items-center justify-between gap-2">
                <dt className="text-neutral-400">
                  {pick('Subtotal produksi', 'Production subtotal')}
                </dt>
                <dd className="tabular-price font-semibold text-[#F5F3EF]">
                  {formatRupiah(checkoutSummary.subtotalAmount)}
                </dd>
              </div>
              <OrderExtrasSummaryBlock
                extras={checkoutSummary.extrasLines}
                extrasTotal={checkoutSummary.extrasTotal}
              />
              <div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-neutral-400">{pick('Ongkos kirim', 'Shipping fee')}</dt>
                  <dd className="tabular-price font-semibold text-[#F5F3EF]">
                    {shippingMethod === SHIPPING_METHOD.PICKUP
                      ? pick('Rp 0 (Ambil di Workshop)', 'Rp 0 (Workshop Pickup)')
                      : checkoutSummary.shippingFeeResolved !== null
                        ? formatRupiah(checkoutSummary.shippingFeeResolved)
                        : pick('Pilih tujuan dulu', 'Select destination first')}
                  </dd>
                </div>
                {(() => {
                  const breakdownLine =
                    shippingMethod === SHIPPING_METHOD.PICKUP
                      ? formatShippingBreakdownLine(
                          {
                            shippingMethod: SHIPPING_METHOD.PICKUP,
                            totalWeightGram: 0,
                            shippingCost: 0,
                          },
                          locale
                        )
                      : selectedShippingOption && shippingRatesQuery.data
                        ? formatShippingBreakdownLine(
                            {
                              shippingMethod: SHIPPING_METHOD.COURIER,
                              totalWeightGram: shippingRatesQuery.data.totalWeightGram,
                              chargeableWeightKg: shippingRatesQuery.data.chargeableWeightKg,
                              shippingCost: selectedShippingOption.cost,
                            },
                            locale
                          )
                        : null;
                  if (!breakdownLine) return null;
                  const sourceText =
                    shippingMethod === SHIPPING_METHOD.PICKUP
                      ? null
                      : selectedShippingOption
                        ? formatShippingRateSourceLabel(selectedShippingOption.source, locale)
                        : null;
                  return (
                    <p className="mt-1 text-right font-sans text-[11px] text-neutral-400 tabular-nums">
                      {breakdownLine}
                      {sourceText ? ` · ${sourceText}` : ''}
                    </p>
                  );
                })()}
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-white/10 pt-2.5">
                <dt className="text-neutral-300">{pick('Total pesanan', 'Order total')}</dt>
                <dd className="tabular-price font-semibold text-white">
                  {formatRupiah(checkoutSummary.grandTotal)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 border-t border-white/10 pt-3">
                <dt className="font-display font-semibold text-[#F5F3EF]">
                  {paymentScheme === PAYMENT_SCHEME.DP && checkoutSummary.dpEligible
                    ? `${pick('Tagihan awal', 'Initial bill')} (${getLocalizedPaymentSchemeLabel(
                        PAYMENT_SCHEME.DP,
                        checkoutSummary.dpPercent,
                        locale
                      )})`
                    : pick('Total Bayar (1x Transfer)', 'Total Due (Single Pay)')}
                </dt>
                <dd className="tabular-price text-2xl font-bold tracking-tight text-white">
                  {formatRupiah(checkoutSummary.payableNow)}
                </dd>
              </div>
              {paymentScheme === PAYMENT_SCHEME.DP && checkoutSummary.dpEligible ? (
                <div className="flex items-center justify-between gap-2 text-xs text-neutral-400">
                  <dt>
                    {pick(
                      'Sisa pelunasan (termasuk ongkir)',
                      'Remaining settlement (incl. shipping)'
                    )}
                  </dt>
                  <dd className="tabular-price font-semibold text-neutral-200">
                    {formatRupiah(checkoutSummary.settlementAmount)}
                  </dd>
                </div>
              ) : null}
            </dl>

            <div className="rounded-sm border border-white/10 bg-obsidian-elevated p-4 text-xs leading-relaxed text-neutral-300">
              <p className="font-medium text-white">
                {paymentScheme === PAYMENT_SCHEME.DP && checkoutSummary.dpEligible
                  ? pick(
                      'Ongkir sudah terkunci ke dalam sisa pelunasan (tidak ada tagihan ongkir terpisah).',
                      'Shipping fee is locked into the final settlement (no separate shipping bill).'
                    )
                  : pick(
                      'Pembayaran Lunas sudah termasuk ongkos kirim — cukup 1x transfer & upload bukti bayar.',
                      'Full payment already includes shipping — only 1 transfer & proof upload needed.'
                    )}
              </p>
              <p className="mt-2">
                {pick(
                  'Rekening bank/QRIS dan unggah bukti pembayaran tersedia pada halaman detail pesanan.',
                  'Studio bank/QRIS accounts and payment proof upload appear on the order detail page.'
                )}
              </p>
              <p className="mt-2">
                {pick('Estimasi produksi:', 'Production lead time:')}{' '}
                <strong className="tabular-price text-white">
                  {(() => {
                    const lt = estimateProductionLeadTime(checkoutSummary.totalQty);
                    return pick(
                      `${lt.minWorkdays}–${lt.maxWorkdays} hari kerja`,
                      `${lt.minWorkdays}–${lt.maxWorkdays} business days`
                    );
                  })()}
                </strong>
              </p>
              <p className="mt-2 border-t border-white/10 pt-2 text-[11px] text-neutral-400">
                {pick(
                  'Catatan ekspedisi: Risiko keterlambatan atau kerusakan selama perjalanan mengikuti ketentuan pihak ekspedisi setelah paket diserahkan & resi terbit.',
                  'Expedition note: Transit delays or handling risks follow the courier’s terms once the parcel is handed over and waybill is issued.'
                )}
              </p>
            </div>

            <button
              type="submit"
              disabled={
                createOrderMutation.isPending ||
                checkoutSummary.hasUnavailable ||
                (shippingMethod === SHIPPING_METHOD.PICKUP && !enablePickup) ||
                (shippingMethod === SHIPPING_METHOD.COURIER &&
                  (!hasCourierDestination ||
                    shippingRatesQuery.isLoading ||
                    !selectedShippingOption))
              }
              className="btn-crimson w-full disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createOrderMutation.isPending
                ? pick('Memproses Pesanan...', 'Placing Order...')
                : pick('Buat Pesanan', 'Place Order')}
            </button>
          </div>
        </aside>

        {/* Mobile Sticky Bottom Checkout Bar (< lg) */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-black/10 bg-[#FAF9F6]/95 px-4 py-3 pb-[calc(12px+env(safe-area-inset-bottom))] backdrop-blur-md lg:hidden">
          <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="tabular-price truncate font-display text-base font-bold text-ink">
                {formatRupiah(checkoutSummary.payableNow)}
              </p>
              <p className="truncate text-[11px] text-ink-muted">
                {paymentScheme === PAYMENT_SCHEME.DP && checkoutSummary.dpEligible
                  ? getLocalizedPaymentSchemeLabel(
                      PAYMENT_SCHEME.DP,
                      checkoutSummary.dpPercent,
                      locale
                    )
                  : pick('Total Bayar', 'Total Due')}{' '}
                · {checkoutSummary.totalQty} pcs
              </p>
            </div>
            <button
              type="submit"
              disabled={
                createOrderMutation.isPending ||
                checkoutSummary.hasUnavailable ||
                (shippingMethod === SHIPPING_METHOD.PICKUP && !enablePickup) ||
                (shippingMethod === SHIPPING_METHOD.COURIER &&
                  (!hasCourierDestination ||
                    shippingRatesQuery.isLoading ||
                    !selectedShippingOption))
              }
              className="btn-crimson shrink-0 px-4 text-xs disabled:cursor-not-allowed disabled:opacity-50"
            >
              {createOrderMutation.isPending
                ? pick('Memproses...', 'Processing...')
                : pick('Buat Pesanan', 'Place Order')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
