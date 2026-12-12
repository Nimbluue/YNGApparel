import type {
  AdminCancelOrderRequestDto,
  AdminCompleteOrderRefundRequestDto,
  AdminCreateManualOrderRequestDto,
  AdminKanbanBoardDto,
  AdminOrderCardDto,
  AdminOrderDetailDto,
  AdminOrderQcPhotoDto,
  AdminPaymentListItemDto,
  AdminRejectCancelRequestDto,
  AdminRejectPaymentRequestDto,
  AdminReviewDesignRequestDto,
  AdminTransitionStatusRequestDto,
  AdminUpdateAddressRequestDto,
  AdminUpdateDiscountRequestDto,
  AdminUpdateNotesRequestDto,
  AdminUpdateShipmentRequestDto,
  AdminUpdateShippingCostRequestDto,
  AdminVerifyPaymentRequestDto,
  ApiSuccessResponse,
  CancelRequestStatus,
  FulfillmentType,
  PaginationMeta,
  PaymentStatus,
  ProductionStatus,
} from '@yng/shared';
import api, { ApiClientError } from './api';
import { graphqlRequest } from './graphqlClient';

export interface AdminOrdersQueryParams {
  status?: ProductionStatus;
  paymentStatus?: PaymentStatus;
  fulfillmentType?: FulfillmentType;
  cancelRequest?: CancelRequestStatus;
  search?: string;
  page?: number;
  limit?: number;
}

export interface AdminPaymentsQueryParams {
  status?: PaymentStatus;
  hasProof?: boolean;
  page?: number;
  limit?: number;
}

export const adminOrderQueryKeys = {
  all: ['admin-orders'] as const,
  kanban: ['admin-orders', 'kanban'] as const,
  list: (filters: AdminOrdersQueryParams) => ['admin-orders', 'list', filters] as const,
  detail: (uuid: string) => ['admin-orders', 'detail', uuid] as const,
  paymentsAll: ['admin-payments'] as const,
  payments: (filters: AdminPaymentsQueryParams) => ['admin-payments', 'list', filters] as const,
};

const ADMIN_ORDER_CARD_FIELDS = /* GraphQL */ `
  fragment AdminOrderCardFields on AdminOrderCard {
    id
    transactionUuid
    orderCode
    source
    customerName
    customerWhatsapp
    fulfillmentType
    shippingMethod
    totalQty
    totalWeightGram
    paymentScheme
    dpPercentSnapshot
    shippingFee
    grandTotal
    remainingBalance
    productionStatus
    designStatus
    initialPaymentStatus
    initialPaymentHasProof
    hasPendingProof
    readyToProcess
    addressIncomplete
    hasCustomColor
    qcPhotoCount
    courierCode
    shippingCourier
    shippingService
    shippingEtd
    trackingReceiptNumber
    paymentDueAt
    estimatedFinishDate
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
    createdAt
  }
`;

const ADMIN_ORDER_DETAIL_FIELDS = /* GraphQL */ `
  fragment AdminOrderDetailFields on AdminOrderDetail {
    id
    transactionUuid
    orderCode
    userId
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
    refundedAmount
    productionStatus
    designStatus
    designReviewNotes
    adminNotes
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
    cancelledReason
    cancelledAt
    completedAt
    readyToProcess
    addressIncomplete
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
      id
      modelId
      fabricId
      fabricColorId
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
        id
        printSizeCode
        printPosition
        designFileName
        hasDesignFile
        lockedSpotPrice
        designFileUrl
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
    qcPhotos {
      id
      photoUrl
      createdAt
    }
    statusHistory {
      fromStatus
      toStatus
      notes
      createdAt
    }
  }
`;

const ADMIN_PAYMENT_LIST_ITEM_FIELDS = /* GraphQL */ `
  fragment AdminPaymentListItemFields on AdminPaymentListItem {
    paymentUuid
    orderTransactionUuid
    orderCode
    customerName
    customerWhatsapp
    productionStatus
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
`;

function sanitizeOrderFilter(params: AdminOrdersQueryParams): AdminOrdersQueryParams {
  const filter: AdminOrdersQueryParams = {
    page: typeof params.page === 'number' && params.page >= 1 ? params.page : 1,
    limit: typeof params.limit === 'number' && params.limit >= 1 ? params.limit : 20,
  };
  if (params.status) filter.status = params.status;
  if (params.paymentStatus) filter.paymentStatus = params.paymentStatus;
  if (params.fulfillmentType) filter.fulfillmentType = params.fulfillmentType;
  if (params.cancelRequest) filter.cancelRequest = params.cancelRequest;
  if (params.search && params.search.trim().length > 0) filter.search = params.search.trim();
  return filter;
}

function sanitizePaymentFilter(params: AdminPaymentsQueryParams): AdminPaymentsQueryParams {
  const filter: AdminPaymentsQueryParams = {
    page: typeof params.page === 'number' && params.page >= 1 ? params.page : 1,
    limit: typeof params.limit === 'number' && params.limit >= 1 ? params.limit : 20,
  };
  if (params.status) filter.status = params.status;
  if (typeof params.hasProof === 'boolean') filter.hasProof = params.hasProof;
  return filter;
}

/**
 * Mengambil daftar pesanan admin beserta paginasi melalui GraphQL.
 */
export async function listAdminOrders(
  params: AdminOrdersQueryParams = {}
): Promise<{ items: AdminOrderCardDto[]; meta: PaginationMeta }> {
  const filter = sanitizeOrderFilter(params);
  const data = await graphqlRequest<
    { adminOrders: { items: AdminOrderCardDto[]; meta: PaginationMeta } },
    { filter: AdminOrdersQueryParams }
  >({
    operationName: 'AdminOrders',
    query: `
      query AdminOrders($filter: AdminOrderListFilterInput) {
        adminOrders(filter: $filter) {
          items {
            ...AdminOrderCardFields
          }
          meta {
            page
            limit
            total
            totalPages
          }
        }
      }
      ${ADMIN_ORDER_CARD_FIELDS}
    `,
    variables: { filter },
  });
  return data.adminOrders;
}

/**
 * Mengambil data board Kanban produksi aktif melalui GraphQL.
 */
export async function getAdminKanbanBoard(): Promise<AdminKanbanBoardDto> {
  const data = await graphqlRequest<{ adminKanbanBoard: AdminKanbanBoardDto }>({
    operationName: 'AdminKanbanBoard',
    query: `
      query AdminKanbanBoard {
        adminKanbanBoard {
          columns {
            status
            label
            count
            orders {
              ...AdminOrderCardFields
            }
          }
          archivedCounts {
            completed
            cancelled
          }
        }
      }
      ${ADMIN_ORDER_CARD_FIELDS}
    `,
  });
  return data.adminKanbanBoard;
}

/**
 * Mengambil detail lengkap pesanan admin melalui GraphQL.
 */
export async function getAdminOrderDetail(uuid: string): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<{ adminOrder: AdminOrderDetailDto }, { uuid: string }>({
    operationName: 'AdminOrderDetail',
    query: `
      query AdminOrderDetail($uuid: String!) {
        adminOrder(uuid: $uuid) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid },
  });
  return data.adminOrder;
}

/**
 * Membuat pesanan manual baru dari saluran WhatsApp / Instagram / Manual melalui GraphQL.
 */
export async function createAdminManualOrder(
  payload: AdminCreateManualOrderRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { createAdminManualOrder: AdminOrderDetailDto },
    { input: AdminCreateManualOrderRequestDto }
  >({
    operationName: 'CreateAdminManualOrder',
    query: `
      mutation CreateAdminManualOrder($input: AdminCreateManualOrderInput!) {
        createAdminManualOrder(input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { input: payload },
  });
  return data.createAdminManualOrder;
}

/**
 * Mengubah status produksi pesanan melalui state machine via GraphQL.
 */
export async function transitionAdminOrderStatus(
  uuid: string,
  payload: AdminTransitionStatusRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { updateAdminOrderStatus: AdminOrderDetailDto },
    { uuid: string; input: AdminTransitionStatusRequestDto }
  >({
    operationName: 'UpdateAdminOrderStatus',
    query: `
      mutation UpdateAdminOrderStatus($uuid: String!, $input: AdminTransitionStatusInput!) {
        updateAdminOrderStatus(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.updateAdminOrderStatus;
}

/**
 * Menyimpan hasil review desain pesanan via GraphQL.
 */
export async function reviewAdminOrderDesign(
  uuid: string,
  payload: AdminReviewDesignRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { reviewAdminOrderDesign: AdminOrderDetailDto },
    { uuid: string; input: AdminReviewDesignRequestDto }
  >({
    operationName: 'ReviewAdminOrderDesign',
    query: `
      mutation ReviewAdminOrderDesign($uuid: String!, $input: AdminReviewDesignInput!) {
        reviewAdminOrderDesign(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.reviewAdminOrderDesign;
}

/**
 * Membatalkan pesanan beserta pencatatan refund via GraphQL.
 */
export async function cancelAdminOrder(
  uuid: string,
  payload: AdminCancelOrderRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { cancelAdminOrder: AdminOrderDetailDto },
    { uuid: string; input: AdminCancelOrderRequestDto }
  >({
    operationName: 'CancelAdminOrder',
    query: `
      mutation CancelAdminOrder($uuid: String!, $input: AdminCancelOrderInput!) {
        cancelAdminOrder(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.cancelAdminOrder;
}

/**
 * Menolak pengajuan pembatalan pelanggan via GraphQL.
 */
export async function rejectAdminOrderCancelRequest(
  uuid: string,
  payload: AdminRejectCancelRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { rejectAdminOrderCancelRequest: AdminOrderDetailDto },
    { uuid: string; input: AdminRejectCancelRequestDto }
  >({
    operationName: 'RejectAdminOrderCancelRequest',
    query: `
      mutation RejectAdminOrderCancelRequest(
        $uuid: String!
        $input: AdminRejectCancelRequestInput!
      ) {
        rejectAdminOrderCancelRequest(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.rejectAdminOrderCancelRequest;
}

/**
 * Mengunggah bukti transfer refund pesanan oleh Admin (`POST /api/admin/orders/:uuid/refund-proof`).
 */
export async function uploadAdminOrderRefundProof(
  uuid: string,
  file: File
): Promise<AdminOrderDetailDto> {
  const formData = new FormData();
  formData.append('file', file);
  const response = await api.post<ApiSuccessResponse<AdminOrderDetailDto>>(
    `/admin/orders/${encodeURIComponent(uuid)}/refund-proof`,
    formData,
    {
      headers: {
        'Content-Type': undefined,
      },
      timeout: 60000,
    }
  );
  return response.data.data;
}

/**
 * Menyelesaikan pengajuan pembatalan + refund yang telah memiliki bukti transfer via GraphQL.
 */
export async function completeAdminOrderRefund(
  uuid: string,
  payload: AdminCompleteOrderRefundRequestDto = {}
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { completeAdminOrderRefund: AdminOrderDetailDto },
    { uuid: string; input: AdminCompleteOrderRefundRequestDto }
  >({
    operationName: 'CompleteAdminOrderRefund',
    query: `
      mutation CompleteAdminOrderRefund($uuid: String!, $input: CompleteOrderRefundInput) {
        completeAdminOrderRefund(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.completeAdminOrderRefund;
}

/**
 * Memperbarui nominal diskon pesanan via GraphQL.
 */
export async function updateAdminOrderDiscount(
  uuid: string,
  payload: AdminUpdateDiscountRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { updateAdminOrderDiscount: AdminOrderDetailDto },
    { uuid: string; input: AdminUpdateDiscountRequestDto }
  >({
    operationName: 'UpdateAdminOrderDiscount',
    query: `
      mutation UpdateAdminOrderDiscount($uuid: String!, $input: AdminUpdateDiscountInput!) {
        updateAdminOrderDiscount(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.updateAdminOrderDiscount;
}

/**
 * Memperbarui alamat atau data penerima pesanan via GraphQL.
 */
export async function updateAdminOrderAddress(
  uuid: string,
  payload: AdminUpdateAddressRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { updateAdminOrderAddress: AdminOrderDetailDto },
    { uuid: string; input: AdminUpdateAddressRequestDto }
  >({
    operationName: 'UpdateAdminOrderAddress',
    query: `
      mutation UpdateAdminOrderAddress($uuid: String!, $input: AdminUpdateAddressInput!) {
        updateAdminOrderAddress(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.updateAdminOrderAddress;
}

/**
 * Memperbarui catatan internal admin & estimasi selesai via GraphQL.
 */
export async function updateAdminOrderNotes(
  uuid: string,
  payload: AdminUpdateNotesRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { updateAdminOrderNotes: AdminOrderDetailDto },
    { uuid: string; input: AdminUpdateNotesRequestDto }
  >({
    operationName: 'UpdateAdminOrderNotes',
    query: `
      mutation UpdateAdminOrderNotes($uuid: String!, $input: AdminUpdateNotesInput!) {
        updateAdminOrderNotes(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.updateAdminOrderNotes;
}

/**
 * Menginput atau merevisi ongkos kirim pesanan secara atomik via GraphQL.
 */
export async function updateAdminOrderShippingCost(
  uuid: string,
  payload: AdminUpdateShippingCostRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { updateAdminOrderShippingFee: AdminOrderDetailDto },
    { uuid: string; input: AdminUpdateShippingCostRequestDto }
  >({
    operationName: 'UpdateAdminOrderShippingFee',
    query: `
      mutation UpdateAdminOrderShippingFee($uuid: String!, $input: AdminUpdateShippingCostInput!) {
        updateAdminOrderShippingFee(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.updateAdminOrderShippingFee;
}

/**
 * Menginput atau memperbarui kurir dan nomor resi resmi via GraphQL.
 */
export async function updateAdminOrderShipment(
  uuid: string,
  payload: AdminUpdateShipmentRequestDto
): Promise<AdminOrderDetailDto> {
  const data = await graphqlRequest<
    { updateAdminOrderTracking: AdminOrderDetailDto },
    { uuid: string; input: AdminUpdateShipmentRequestDto }
  >({
    operationName: 'UpdateAdminOrderTracking',
    query: `
      mutation UpdateAdminOrderTracking($uuid: String!, $input: AdminUpdateShipmentInput!) {
        updateAdminOrderTracking(uuid: $uuid, input: $input) {
          ...AdminOrderDetailFields
        }
      }
      ${ADMIN_ORDER_DETAIL_FIELDS}
    `,
    variables: { uuid, input: payload },
  });
  return data.updateAdminOrderTracking;
}

/**
 * Mengunggah satu atau beberapa foto QC pesanan (`POST /api/admin/orders/:uuid/qc-photos`).
 */
export async function uploadAdminOrderQcPhotos(
  uuid: string,
  files: File[]
): Promise<AdminOrderQcPhotoDto[]> {
  const formData = new FormData();
  for (const file of files) {
    formData.append('files', file);
  }
  const response = await api.post<ApiSuccessResponse<AdminOrderQcPhotoDto[]>>(
    `/admin/orders/${uuid}/qc-photos`,
    formData,
    {
      headers: {
        'Content-Type': undefined,
      },
      timeout: 60000,
    }
  );
  return response.data.data;
}

/**
 * Menghapus foto QC pesanan via GraphQL.
 */
export async function deleteAdminOrderQcPhoto(
  uuid: string,
  photoId: number
): Promise<{ deletedId: number }> {
  const data = await graphqlRequest<
    { deleteAdminOrderQcPhoto: { deletedId: number } },
    { uuid: string; photoId: number }
  >({
    operationName: 'DeleteAdminOrderQcPhoto',
    query: `
      mutation DeleteAdminOrderQcPhoto($uuid: String!, $photoId: SafeInt!) {
        deleteAdminOrderQcPhoto(uuid: $uuid, photoId: $photoId) {
          deletedId
        }
      }
    `,
    variables: { uuid, photoId },
  });
  return data.deleteAdminOrderQcPhoto;
}

/**
 * Mengunduh SPK PDF ukuran A4 tanpa harga (`GET /api/admin/orders/:uuid/spk`).
 */
export async function downloadAdminOrderSpkPdf(uuid: string, orderCode: string): Promise<void> {
  let rawBlob: Blob;
  try {
    const response = await api.get<Blob>(`/admin/orders/${uuid}/spk`, {
      responseType: 'blob',
      headers: {
        Accept: 'application/pdf',
        'Content-Type': undefined,
      },
      timeout: 30000,
    });
    rawBlob = response.data;
  } catch (err: unknown) {
    if (err instanceof ApiClientError && err.data instanceof Blob) {
      try {
        const text = await err.data.text();
        const parsed = JSON.parse(text) as { message?: string };
        if (parsed.message) {
          throw new ApiClientError(parsed.message, err.status, parsed);
        }
      } catch (innerErr: unknown) {
        if (innerErr instanceof ApiClientError) throw innerErr;
      }
    }
    throw err;
  }

  const headerBytes = new Uint8Array(await rawBlob.slice(0, 5).arrayBuffer());
  const header = String.fromCharCode(...headerBytes);
  if (header !== '%PDF-') {
    let serverMsg = 'Dokumen SPK PDF yang diterima tidak valid.';
    try {
      const bodyText = await rawBlob.text();
      const parsed = JSON.parse(bodyText) as { message?: string };
      if (parsed.message) serverMsg = parsed.message;
    } catch {
      // Gunakan pesan fallback jika bukan JSON
    }
    throw new Error(serverMsg);
  }

  const blob = new Blob([rawBlob], { type: 'application/pdf' });
  const objectUrl = window.URL.createObjectURL(blob);
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = `SPK-${orderCode}.pdf`;
    anchor.rel = 'noopener noreferrer';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    window.setTimeout(() => window.URL.revokeObjectURL(objectUrl), 10000);
  }
}

/**
 * Mengambil daftar antrean pembayaran admin melalui GraphQL.
 */
export async function listAdminPayments(
  params: AdminPaymentsQueryParams = {}
): Promise<{ items: AdminPaymentListItemDto[]; meta: PaginationMeta }> {
  const filter = sanitizePaymentFilter(params);
  const data = await graphqlRequest<
    { adminPayments: { items: AdminPaymentListItemDto[]; meta: PaginationMeta } },
    { filter: AdminPaymentsQueryParams }
  >({
    operationName: 'AdminPayments',
    query: `
      query AdminPayments($filter: AdminPaymentListFilterInput) {
        adminPayments(filter: $filter) {
          items {
            ...AdminPaymentListItemFields
          }
          meta {
            page
            limit
            total
            totalPages
          }
        }
      }
      ${ADMIN_PAYMENT_LIST_ITEM_FIELDS}
    `,
    variables: { filter },
  });
  return data.adminPayments;
}

/**
 * Memverifikasi atau menolak bukti pembayaran via GraphQL.
 */
export async function verifyAdminPayment(
  paymentUuid: string,
  payload: AdminVerifyPaymentRequestDto = { approve: true }
): Promise<AdminPaymentListItemDto> {
  const data = await graphqlRequest<
    { verifyAdminPayment: AdminPaymentListItemDto },
    { paymentUuid: string; input: AdminVerifyPaymentRequestDto }
  >({
    operationName: 'VerifyAdminPayment',
    query: `
      mutation VerifyAdminPayment($paymentUuid: String!, $input: AdminVerifyPaymentInput!) {
        verifyAdminPayment(paymentUuid: $paymentUuid, input: $input) {
          ...AdminPaymentListItemFields
        }
      }
      ${ADMIN_PAYMENT_LIST_ITEM_FIELDS}
    `,
    variables: { paymentUuid, input: payload },
  });
  return data.verifyAdminPayment;
}

/**
 * Menolak bukti pembayaran dengan alasan wajib via GraphQL.
 */
export async function rejectAdminPayment(
  paymentUuid: string,
  payload: AdminRejectPaymentRequestDto
): Promise<AdminPaymentListItemDto> {
  const data = await graphqlRequest<
    { rejectAdminPayment: AdminPaymentListItemDto },
    { paymentUuid: string; input: AdminRejectPaymentRequestDto }
  >({
    operationName: 'RejectAdminPayment',
    query: `
      mutation RejectAdminPayment($paymentUuid: String!, $input: AdminRejectPaymentInput!) {
        rejectAdminPayment(paymentUuid: $paymentUuid, input: $input) {
          ...AdminPaymentListItemFields
        }
      }
      ${ADMIN_PAYMENT_LIST_ITEM_FIELDS}
    `,
    variables: { paymentUuid, input: payload },
  });
  return data.rejectAdminPayment;
}
