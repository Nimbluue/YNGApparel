import type {
  ApiSuccessResponse,
  PaymentMethod,
  TrackOrderLookupRequestDto,
  TrackerCancelOrderRequestDto,
  TrackerCancelOrderResponseDto,
  TrackerOrderDto,
  UploadPaymentProofResultDto,
} from '@yng/shared';
import api from './api';
import { graphqlRequest } from './graphqlClient';

export const trackerQueryKeys = {
  all: ['tracker'] as const,
  detail: (transactionUuid: string) => ['tracker', 'detail', transactionUuid] as const,
};

const TRACKER_ORDER_FIELDS = `
  transactionUuid
  orderCode
  source
  customerNameMasked
  customerWhatsappMasked
  fulfillmentType
  shippingMethod
  cityName
  provinceName
  addressSummaryMasked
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
  paymentDueAt
  paymentDeadlineAt
  estimatedLeadTime {
    minWorkdays
    maxWorkdays
    estimatedCompletionMinAt
    estimatedCompletionMaxAt
  }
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
  stages {
    step
    key
    label
    state
  }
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
`;

const TRACK_ORDER_LOOKUP_QUERY = `
  query TrackOrderLookup($input: TrackOrderLookupInput!) {
    trackOrderLookup(input: $input) {
      ${TRACKER_ORDER_FIELDS}
    }
  }
`;

const TRACK_ORDER_QUERY = `
  query TrackOrder($uuid: String!) {
    trackOrder(uuid: $uuid) {
      ${TRACKER_ORDER_FIELDS}
    }
  }
`;

const CANCEL_TRACKED_ORDER_MUTATION = `
  mutation CancelTrackedOrder($identifier: String!, $input: TrackedCancelOrderInput!) {
    cancelTrackedOrder(identifier: $identifier, input: $input) {
      action
      order {
        ${TRACKER_ORDER_FIELDS}
      }
    }
  }
`;

/**
 * Mencari status pesanan publik dengan kode pesanan (6 karakter / `YNG-XXXXXX`)
 * dan 4 digit terakhir nomor WhatsApp (`query trackOrderLookup`).
 */
export async function lookupTrackOrder(
  payload: TrackOrderLookupRequestDto
): Promise<TrackerOrderDto> {
  const data = await graphqlRequest<
    { trackOrderLookup: TrackerOrderDto },
    { input: TrackOrderLookupRequestDto }
  >({
    operationName: 'TrackOrderLookup',
    query: TRACK_ORDER_LOOKUP_QUERY,
    variables: { input: payload },
  });
  return data.trackOrderLookup;
}

/**
 * Mengambil detail Live Tracker publik melalui Magic Link (`query trackOrder`).
 */
export async function getTrackOrderByUuid(transactionUuid: string): Promise<TrackerOrderDto> {
  const data = await graphqlRequest<{ trackOrder: TrackerOrderDto }, { uuid: string }>({
    operationName: 'TrackOrder',
    query: TRACK_ORDER_QUERY,
    variables: { uuid: transactionUuid },
  });
  return data.trackOrder;
}

/**
 * Mengunggah bukti pembayaran tagihan lanjutan melalui halaman tracker
 * (`POST /api/track/:uuid/payments/:paymentUuid/proof`).
 * Tetap menggunakan REST multipart sesuai standar Apollo Server untuk unggahan biner.
 */
export async function uploadTrackerPaymentProof(input: {
  transactionUuid: string;
  paymentUuid: string;
  paymentMethod: PaymentMethod;
  paymentAccountId: number | null;
  file: File;
  code?: string | null;
  whatsappLast4?: string | null;
}): Promise<UploadPaymentProofResultDto> {
  const formData = new FormData();
  formData.append('file', input.file);
  formData.append('paymentMethod', input.paymentMethod);
  if (input.paymentAccountId !== null) {
    formData.append('paymentAccountId', String(input.paymentAccountId));
  }
  if (input.code && input.whatsappLast4) {
    formData.append('code', input.code);
    formData.append('whatsappLast4', input.whatsappLast4);
  }

  const response = await api.post<ApiSuccessResponse<UploadPaymentProofResultDto>>(
    `/track/${encodeURIComponent(input.transactionUuid)}/payments/${encodeURIComponent(input.paymentUuid)}/proof`,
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
 * Membatalkan atau mengajukan pembatalan pesanan melalui tracker publik (`mutation cancelTrackedOrder`).
 */
export async function cancelTrackerOrder(
  identifier: string,
  payload: TrackerCancelOrderRequestDto
): Promise<TrackerCancelOrderResponseDto> {
  const data = await graphqlRequest<
    { cancelTrackedOrder: TrackerCancelOrderResponseDto },
    { identifier: string; input: TrackerCancelOrderRequestDto }
  >({
    operationName: 'CancelTrackedOrder',
    query: CANCEL_TRACKED_ORDER_MUTATION,
    variables: { identifier, input: payload },
  });
  return data.cancelTrackedOrder;
}
