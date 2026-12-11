export const USER_ROLE = {
  SUPERADMIN: 'SUPERADMIN',
  ADMIN: 'ADMIN',
  USER: 'USER',
} as const;
export type UserRole = (typeof USER_ROLE)[keyof typeof USER_ROLE];

export const STAFF_ROLES: readonly UserRole[] = [USER_ROLE.ADMIN, USER_ROLE.SUPERADMIN];

export function isSuperadminRole(role?: UserRole | null): boolean {
  return role === USER_ROLE.SUPERADMIN;
}

export function isStaffRole(role?: UserRole | null): boolean {
  return role === USER_ROLE.ADMIN || role === USER_ROLE.SUPERADMIN;
}

export const TEAM_MEMBER_STATUS = {
  ACTIVE: 'ACTIVE',
  PENDING_ACTIVATION: 'PENDING_ACTIVATION',
  INACTIVE: 'INACTIVE',
} as const;
export type TeamMemberStatus = (typeof TEAM_MEMBER_STATUS)[keyof typeof TEAM_MEMBER_STATUS];

export const ADMIN_AUDIT_ACTION = {
  TEAM_STAFF_INVITED: 'TEAM_STAFF_INVITED',
  TEAM_INVITE_RESENT: 'TEAM_INVITE_RESENT',
  TEAM_STAFF_DEACTIVATED: 'TEAM_STAFF_DEACTIVATED',
  TEAM_STAFF_REACTIVATED: 'TEAM_STAFF_REACTIVATED',
  TEAM_ROLE_CHANGED: 'TEAM_ROLE_CHANGED',
  PAYMENT_ACCOUNT_CREATED: 'PAYMENT_ACCOUNT_CREATED',
  PAYMENT_ACCOUNT_UPDATED: 'PAYMENT_ACCOUNT_UPDATED',
  PAYMENT_ACCOUNT_DEACTIVATED: 'PAYMENT_ACCOUNT_DEACTIVATED',
  SETTINGS_UPDATED: 'SETTINGS_UPDATED',
} as const;
export type AdminAuditAction = (typeof ADMIN_AUDIT_ACTION)[keyof typeof ADMIN_AUDIT_ACTION];

export const PAYMENT_METHOD = {
  QRIS: 'QRIS',
  BANK_TRANSFER: 'BANK_TRANSFER',
} as const;
export type PaymentMethod = (typeof PAYMENT_METHOD)[keyof typeof PAYMENT_METHOD];

export const ORDER_SOURCE = {
  WEBSITE: 'WEBSITE',
  WHATSAPP: 'WHATSAPP',
  INSTAGRAM: 'INSTAGRAM',
  MANUAL: 'MANUAL',
} as const;
export type OrderSource = (typeof ORDER_SOURCE)[keyof typeof ORDER_SOURCE];

export const FULFILLMENT_TYPE = {
  SHIP: 'SHIP',
  PICKUP: 'PICKUP',
} as const;
export type FulfillmentType = (typeof FULFILLMENT_TYPE)[keyof typeof FULFILLMENT_TYPE];

export const SHIPPING_METHOD = {
  COURIER: 'COURIER',
  PICKUP: 'PICKUP',
} as const;
export type ShippingMethod = (typeof SHIPPING_METHOD)[keyof typeof SHIPPING_METHOD];

export const SHIPPING_RATE_SOURCE = {
  API: 'API',
  ZONE_TABLE: 'ZONE_TABLE',
  PICKUP: 'PICKUP',
} as const;
export type ShippingRateSource = (typeof SHIPPING_RATE_SOURCE)[keyof typeof SHIPPING_RATE_SOURCE];

export const PAYMENT_SCHEME = {
  FULL: 'FULL',
  DP: 'DP',
} as const;
export type PaymentScheme = (typeof PAYMENT_SCHEME)[keyof typeof PAYMENT_SCHEME];

export const PAYMENT_STAGE = {
  DP: 'DP',
  SETTLEMENT: 'SETTLEMENT',
  FULL: 'FULL',
  SHIPPING_FEE: 'SHIPPING_FEE',
} as const;
export type PaymentStage = (typeof PAYMENT_STAGE)[keyof typeof PAYMENT_STAGE];

export const PAYMENT_STATUS = {
  PENDING: 'PENDING',
  VERIFIED: 'VERIFIED',
  REJECTED: 'REJECTED',
} as const;
export type PaymentStatus = (typeof PAYMENT_STATUS)[keyof typeof PAYMENT_STATUS];

export const PRODUCTION_STATUS = {
  NEW_ORDER: 'NEW_ORDER',
  PRINT_QUEUE: 'PRINT_QUEUE',
  PRESSING_QC: 'PRESSING_QC',
  AWAITING_SETTLEMENT: 'AWAITING_SETTLEMENT',
  SHIPPING: 'SHIPPING',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
} as const;
export type ProductionStatus = (typeof PRODUCTION_STATUS)[keyof typeof PRODUCTION_STATUS];

export const DESIGN_STATUS = {
  PENDING: 'PENDING',
  NEED_REVISION: 'NEED_REVISION',
  APPROVED: 'APPROVED',
} as const;
export type DesignStatus = (typeof DESIGN_STATUS)[keyof typeof DESIGN_STATUS];

export const PRINT_POSITION = {
  FRONT_CHEST: 'FRONT_CHEST',
  FRONT_CENTER: 'FRONT_CENTER',
  BACK_CENTER: 'BACK_CENTER',
  BACK_UPPER: 'BACK_UPPER',
  LEFT_SLEEVE: 'LEFT_SLEEVE',
  RIGHT_SLEEVE: 'RIGHT_SLEEVE',
  COLLAR: 'COLLAR',
  OTHER: 'OTHER',
} as const;
export type PrintPosition = (typeof PRINT_POSITION)[keyof typeof PRINT_POSITION];

export const DPI_STATUS = {
  OK: 'OK',
  WARNING: 'WARNING',
  LOW: 'LOW',
  UNKNOWN: 'UNKNOWN',
} as const;
export type DpiStatus = (typeof DPI_STATUS)[keyof typeof DPI_STATUS];

export const COLLECTIVE_STATUS = {
  OPEN: 'OPEN',
  CLOSED: 'CLOSED',
  CHECKED_OUT: 'CHECKED_OUT',
  EXPIRED: 'EXPIRED',
} as const;
export type CollectiveStatus = (typeof COLLECTIVE_STATUS)[keyof typeof COLLECTIVE_STATUS];

export const COLLECTION_STATUS = {
  ACTIVE: 'ACTIVE',
  SOLD_OUT: 'SOLD_OUT',
  ARCHIVED: 'ARCHIVED',
} as const;
export type CollectionStatus = (typeof COLLECTION_STATUS)[keyof typeof COLLECTION_STATUS];

export const CANCEL_REQUEST_STATUS = {
  NONE: 'NONE',
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
} as const;
export type CancelRequestStatus =
  (typeof CANCEL_REQUEST_STATUS)[keyof typeof CANCEL_REQUEST_STATUS];

export const CANCELLATION_ELIGIBILITY = {
  INSTANT: 'INSTANT',
  REQUEST: 'REQUEST',
  LOCKED: 'LOCKED',
} as const;
export type CancellationEligibility =
  (typeof CANCELLATION_ELIGIBILITY)[keyof typeof CANCELLATION_ELIGIBILITY];

export const REFUND_STATUS = {
  NOT_REQUIRED: 'NOT_REQUIRED',
  PENDING_TRANSFER: 'PENDING_TRANSFER',
  REFUNDED: 'REFUNDED',
} as const;
export type RefundStatus = (typeof REFUND_STATUS)[keyof typeof REFUND_STATUS];

export const RECEIVED_BY_ROLE = {
  USER: 'USER',
  ADMIN: 'ADMIN',
  SYSTEM: 'SYSTEM',
} as const;
export type ReceivedByRole = (typeof RECEIVED_BY_ROLE)[keyof typeof RECEIVED_BY_ROLE];

export const MODEL_COLOR_MODE = {
  FIXED: 'FIXED',
  VARIANTS: 'VARIANTS',
  FABRIC_PRESET: 'FABRIC_PRESET',
} as const;
export type ModelColorMode = (typeof MODEL_COLOR_MODE)[keyof typeof MODEL_COLOR_MODE];

export const NOTIFICATION_TYPE = {
  ORDER_CREATED: 'ORDER_CREATED',
  PAYMENT_UPLOADED: 'PAYMENT_UPLOADED',
  PAYMENT_VERIFIED: 'PAYMENT_VERIFIED',
  PAYMENT_REJECTED: 'PAYMENT_REJECTED',
  DESIGN_APPROVED: 'DESIGN_APPROVED',
  DESIGN_REVISION: 'DESIGN_REVISION',
  DESIGN_RESUBMITTED: 'DESIGN_RESUBMITTED',
  QC_UPLOADED: 'QC_UPLOADED',
  STATUS_UPDATED: 'STATUS_UPDATED',
  CANCEL_REQUESTED: 'CANCEL_REQUESTED',
  CANCEL_REJECTED: 'CANCEL_REJECTED',
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  REFUND_COMPLETED: 'REFUND_COMPLETED',
  ORDER_RECEIVED: 'ORDER_RECEIVED',
  REVIEW_CREATED: 'REVIEW_CREATED',
} as const;
export type NotificationType = (typeof NOTIFICATION_TYPE)[keyof typeof NOTIFICATION_TYPE];
