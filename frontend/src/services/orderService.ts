import {
  FULFILLMENT_TYPE,
  PRODUCTION_STATUS,
  type ApiSuccessResponse,
  type ConfirmOrderReceivedInput,
  type CreateOrderRequestDto,
  type CustomerCancelOrderRequestDto,
  type CustomerCancelOrderResponseDto,
  type FulfillmentType,
  type OrderDetailDto,
  type OrderSummaryDto,
  type PaginationMeta,
  type PaymentMethod,
  type ProductionStatus,
  type ResubmitOrderItemDesignInput,
  type Rupiah,
  type UploadDeliveryProofResultDto,
  type UploadPaymentProofResultDto,
} from '@yng/shared';
import { formatRupiah } from '../utils/formatRupiah';
import api from './api';
import { graphqlRequest } from './graphqlClient';

export const CHECKOUT_SELECTION_STORAGE_KEY = 'yng_checkout_selection_v1';

export const orderQueryKeys = {
  all: ['orders'] as const,
  list: (page: number, limit: number) => ['orders', 'list', page, limit] as const,
  detail: (transactionUuid: string) => ['orders', 'detail', transactionUuid] as const,
};

const ORDER_DETAIL_FIELDS = `
  transactionUuid
  orderCode
  source
  customerName
  customerWhatsapp
  fulfillmentType
  shippingMethod
  provinceName
  cityName
  districtName
  postalCode
  fullAddress
  totalQty
  totalWeightGram
  dpMinQtySnapshot
  isDpEligible
  paymentScheme
  dpPercentSnapshot
  subtotalAmount
  extras {
    slug
    name
    groupType
    unitLabel
    qty
    unitPrice
    dieCutEyes
    dieCutSurcharge
    lineTotal
    notes
  }
  extrasTotal
  discountAmount
  discountNote
  shippingCost
  shippingFee
  grandTotal
  dpRequiredAmount
  remainingBalance
  productionStatus
  designStatus
  designReviewNotes
  estimatedFinishDate
  courierCode
  shippingCourier
  shippingService
  shippingEtd
  trackingReceiptNumber
  courierInfo {
    code
    name
    trackingUrl
    supportsDeepLink
  }
  trackingUrl
  shippedAt
  receivedAt
  receivedByRole
  deliveryProofUrl
  deliveryNote
  canConfirmReceived
  autoCompleteAt
  paymentDueAt
  paymentDeadlineAt
  estimatedLeadTime {
    minWorkdays
    maxWorkdays
    estimatedCompletionMinAt
    estimatedCompletionMaxAt
  }
  canResubmitDesign
  cancelledReason
  cancelledAt
  completedAt
  cancelRequest {
    status
    reason
    refundInfo
    refundRequired
    refundAmount
    refundStatus
    refundBankName
    refundAccountNumber
    refundAccountHolder
    hasRefundProof
    refundProofUrl
    refundReference
    refundedAt
    requestedAt
    resolvedAt
    adminNote
  }
  cancellationEligibility
  cancellationInfo {
    mode
    canCancel
    requiresRefundDetails
    estimatedRefundAmount
  }
  createdAt
  updatedAt
  items {
    modelName
    fabricName
    isCustomColor
    colorName
    colorHex
    needsDesignHelp
    productionNotes
    lockedBasePrice
    lockedFabricPrice
    itemQty
    lineSubtotal
    sizes {
      sizeCode
      qty
      lockedExtraCharge
    }
    prints {
      printSizeCode
      printPosition
      designFileName
      hasDesignFile
      lockedSpotPrice
    }
  }
  payments {
    paymentUuid
    paymentStage
    paymentStageLabel
    paymentMethod
    paymentAccountId
    amount
    status
    hasProof
    proofImageUrl
    rejectionReason
    proofUploadedAt
    verifiedAt
    createdAt
  }
  paymentAccounts {
    id
    method
    providerName
    accountNumber
    accountHolder
    qrImageUrl
    instructions
  }
  qcPhotos {
    photoUrl
    createdAt
  }
  statusHistory {
    fromStatus
    toStatus
    notes
    createdAt
  }
  reviews {
    uuid
    garmentModelId
    modelSlug
    modelName
    rating
    comment
    photoUrl
    isHidden
    createdAt
  }
  reviewableModels {
    modelId
    modelSlug
    modelName
    modelImageUrl
    alreadyReviewed
  }
`;

const CREATE_ORDER_MUTATION = `
  mutation CreateOrder($input: CreateOrderInput!) {
    createOrder(input: $input) {
      ${ORDER_DETAIL_FIELDS}
    }
  }
`;

const MY_ORDERS_QUERY = `
  query MyOrders($page: Int, $limit: Int) {
    myOrders(page: $page, limit: $limit) {
      items {
        transactionUuid
        orderCode
        fulfillmentType
        shippingMethod
        courierCode
        shippingService
        shippingEtd
        totalWeightGram
        shippingFee
        totalQty
        primaryItemName
        primaryItemImageUrl
        itemCount
        paymentScheme
        dpPercentSnapshot
        grandTotal
        dpRequiredAmount
        remainingBalance
        productionStatus
        designStatus
        initialPaymentStatus
        initialPaymentHasProof
        cancelRequestStatus
        cancelRequest {
          status
          reason
          refundInfo
          refundRequired
          refundAmount
          refundStatus
          hasRefundProof
          requestedAt
          resolvedAt
          adminNote
        }
        cancellationEligibility
        shippedAt
        receivedAt
        receivedByRole
        canConfirmReceived
        autoCompleteAt
        paymentDueAt
        createdAt
      }
      meta {
        page
        limit
        total
        totalPages
      }
    }
  }
`;

const MY_ORDER_DETAIL_QUERY = `
  query MyOrder($uuid: String!) {
    myOrder(uuid: $uuid) {
      ${ORDER_DETAIL_FIELDS}
    }
  }
`;

const CANCEL_ORDER_MUTATION = `
  mutation CancelOrder($uuid: String!, $input: CancelOrderInput!) {
    cancelOrder(uuid: $uuid, input: $input) {
      action
      order {
        ${ORDER_DETAIL_FIELDS}
      }
    }
  }
`;

const CONFIRM_ORDER_RECEIVED_MUTATION = `
  mutation ConfirmOrderReceived($uuid: String!, $input: ConfirmOrderReceivedInput) {
    confirmOrderReceived(uuid: $uuid, input: $input) {
      ${ORDER_DETAIL_FIELDS}
    }
  }
`;

const RESUBMIT_ORDER_ITEM_DESIGN_MUTATION = `
  mutation ResubmitOrderItemDesign($uuid: String!, $input: ResubmitOrderItemDesignInput!) {
    resubmitOrderItemDesign(uuid: $uuid, input: $input) {
      ${ORDER_DETAIL_FIELDS}
    }
  }
`;

/**
 * Menyimpan daftar UUID item keranjang yang dipilih untuk checkout di `sessionStorage`.
 */
export function saveCheckoutSelection(cartItemUuids: readonly string[]): void {
  try {
    sessionStorage.setItem(CHECKOUT_SELECTION_STORAGE_KEY, JSON.stringify([...cartItemUuids]));
  } catch {
    // Abaikan kegagalan storage (mis. mode privat ketat)
  }
}

/**
 * Membaca daftar UUID item keranjang yang sebelumnya dipilih untuk checkout.
 */
export function readCheckoutSelection(): string[] {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_SELECTION_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string' && item.length > 0);
  } catch {
    return [];
  }
}

/**
 * Menghapus daftar pilihan checkout sementara setelah order berhasil dibuat.
 */
export function clearCheckoutSelection(): void {
  try {
    sessionStorage.removeItem(CHECKOUT_SELECTION_STORAGE_KEY);
  } catch {
    // Abaikan kegagalan storage
  }
}

/**
 * Memformat stempel waktu ISO menjadi tampilan tanggal & jam WIB (`Asia/Jakarta`).
 */
export function formatWibDateTime(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date) + ' WIB'
  );
}

/**
 * Memformat stempel waktu ISO menjadi tanggal singkat Indonesia.
 */
export function formatWibDate(isoString: string | null | undefined): string {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

/**
 * Memformat tampilan ongkos kirim pada detail pesanan pelanggan & Live Tracker.
 */
export function formatOrderShippingCostLabel(input: {
  fulfillmentType: FulfillmentType;
  shippingCost: Rupiah | null | undefined;
  productionStatus: ProductionStatus;
}): string {
  if (input.fulfillmentType === FULFILLMENT_TYPE.PICKUP) {
    return 'Gratis (Ambil di Workshop)';
  }
  const cost = Number(input.shippingCost ?? 0);
  if (cost > 0) {
    return formatRupiah(cost);
  }
  if (
    input.productionStatus === PRODUCTION_STATUS.NEW_ORDER ||
    input.productionStatus === PRODUCTION_STATUS.PRINT_QUEUE ||
    input.productionStatus === PRODUCTION_STATUS.PRESSING_QC
  ) {
    return 'Menunggu QC';
  }
  return formatRupiah(0);
}

/**
 * Membuat pesanan baru dari item keranjang tercentang (`mutation createOrder`).
 */
export async function createOrder(
  payload: CreateOrderRequestDto,
  idempotencyKey: string
): Promise<OrderDetailDto> {
  const data = await graphqlRequest<
    { createOrder: OrderDetailDto },
    { input: CreateOrderRequestDto }
  >({
    operationName: 'CreateOrder',
    query: CREATE_ORDER_MUTATION,
    variables: {
      input: {
        ...payload,
        idempotencyKey,
      },
    },
  });
  return data.createOrder;
}

/**
 * Mengambil daftar pesanan milik pengguna yang sedang login (`query myOrders`).
 */
export async function listMyOrders(
  page = 1,
  limit = 10
): Promise<{ items: OrderSummaryDto[]; meta: PaginationMeta }> {
  const data = await graphqlRequest<
    { myOrders: { items: OrderSummaryDto[]; meta: PaginationMeta } },
    { page: number; limit: number }
  >({
    operationName: 'MyOrders',
    query: MY_ORDERS_QUERY,
    variables: { page, limit },
  });
  return data.myOrders;
}

/**
 * Mengambil detail lengkap satu pesanan milik pengguna (`query myOrder`).
 */
export async function getMyOrderDetail(transactionUuid: string): Promise<OrderDetailDto> {
  const data = await graphqlRequest<{ myOrder: OrderDetailDto }, { uuid: string }>({
    operationName: 'MyOrder',
    query: MY_ORDER_DETAIL_QUERY,
    variables: { uuid: transactionUuid },
  });
  return data.myOrder;
}

/**
 * Mengunggah bukti pembayaran ke `POST /api/orders/:uuid/payments/:paymentUuid/proof`.
 * Tetap menggunakan REST multipart sesuai standar Apollo Server untuk unggahan biner.
 */
export async function uploadPaymentProof(input: {
  transactionUuid: string;
  paymentUuid: string;
  paymentMethod: PaymentMethod;
  paymentAccountId: number | null;
  file: File;
}): Promise<UploadPaymentProofResultDto> {
  const formData = new FormData();
  formData.append('file', input.file);
  formData.append('paymentMethod', input.paymentMethod);
  if (input.paymentAccountId !== null) {
    formData.append('paymentAccountId', String(input.paymentAccountId));
  }

  const response = await api.post<ApiSuccessResponse<UploadPaymentProofResultDto>>(
    `/orders/${encodeURIComponent(input.transactionUuid)}/payments/${encodeURIComponent(input.paymentUuid)}/proof`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return response.data.data;
}

/**
 * Membatalkan atau mengajukan pembatalan pesanan dari sisi pelanggan (`mutation cancelOrder`).
 */
export async function cancelMyOrder(
  transactionUuid: string,
  payload: CustomerCancelOrderRequestDto
): Promise<CustomerCancelOrderResponseDto> {
  const data = await graphqlRequest<
    { cancelOrder: CustomerCancelOrderResponseDto },
    { uuid: string; input: CustomerCancelOrderRequestDto }
  >({
    operationName: 'CancelOrder',
    query: CANCEL_ORDER_MUTATION,
    variables: { uuid: transactionUuid, input: payload },
  });
  return data.cancelOrder;
}

/**
 * Mengunggah foto bukti paket/barang diterima oleh pelanggan (opsional, endpoint biner).
 */
export async function uploadOrderDeliveryProof(
  transactionUuid: string,
  file: File
): Promise<UploadDeliveryProofResultDto> {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post<ApiSuccessResponse<UploadDeliveryProofResultDto>>(
    `/orders/${encodeURIComponent(transactionUuid)}/delivery-proof`,
    formData,
    {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    }
  );
  return response.data.data;
}

/**
 * Mengonfirmasi bahwa pesanan telah diterima pelanggan (`SHIPPING` -> `COMPLETED`).
 */
export async function confirmOrderReceived(
  transactionUuid: string,
  input?: ConfirmOrderReceivedInput
): Promise<OrderDetailDto> {
  const data = await graphqlRequest<
    { confirmOrderReceived: OrderDetailDto },
    { uuid: string; input?: ConfirmOrderReceivedInput }
  >({
    operationName: 'ConfirmOrderReceived',
    query: CONFIRM_ORDER_RECEIVED_MUTATION,
    variables: { uuid: transactionUuid, input },
  });
  return data.confirmOrderReceived;
}

/**
 * Mengirim ulang file desain item pesanan saat status review desain adalah `NEED_REVISION`.
 */
export async function resubmitOrderItemDesign(
  transactionUuid: string,
  input: ResubmitOrderItemDesignInput
): Promise<OrderDetailDto> {
  const data = await graphqlRequest<
    { resubmitOrderItemDesign: OrderDetailDto },
    { uuid: string; input: ResubmitOrderItemDesignInput }
  >({
    operationName: 'ResubmitOrderItemDesign',
    query: RESUBMIT_ORDER_ITEM_DESIGN_MUTATION,
    variables: { uuid: transactionUuid, input },
  });
  return data.resubmitOrderItemDesign;
}
