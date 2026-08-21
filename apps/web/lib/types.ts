export type UserRole = "RENTER" | "OWNER" | "ADMIN";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: UserRole;
  verified: boolean;
  razorpayLinkedAccountId?: string | null;
}

export type ItemStatus =
  | "DRAFT"
  | "PENDING_INSPECTION"
  | "AVAILABLE"
  | "RENTED"
  | "UNAVAILABLE";

export interface ItemImage {
  id: string;
  storagePath: string;
  sortOrder: number;
  signedUrl?: string;
}

export interface Item {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: string;
  brand: string | null;
  model: string | null;
  pricePerDay: string | number;
  depositAmount: string | number;
  status: ItemStatus;
  location: string | null;
  createdAt: string;
  images?: ItemImage[];
}

export type RentalStatus =
  | "REQUESTED"
  | "ACCEPTED"
  | "PAYMENT_HELD"
  | "PICKED_UP"
  | "IN_TRANSIT"
  | "DELIVERED"
  | "RETURNED"
  | "COMPLETED"
  | "CANCELLED";

export interface Rental {
  id: string;
  itemId: string;
  ownerId: string;
  renterId: string;
  startDate: string;
  endDate: string;
  status: RentalStatus;
  createdAt: string;
  updatedAt: string;
  item?: Item;
  owner?: Pick<User, "id" | "name" | "email">;
  renter?: Pick<User, "id" | "name" | "email">;
}

export type PaymentStatus =
  | "CREATED"
  | "AUTHORIZED"
  | "CAPTURED"
  | "RELEASED"
  | "REFUNDED"
  | "FAILED";

export interface Payment {
  id: string;
  rentalId: string;
  amount: string | number;
  currency: string;
  status: PaymentStatus;
  providerOrderId?: string | null;
}

export interface RentalStatusHistoryEntry {
  id: string;
  rentalId: string;
  status: RentalStatus;
  note: string | null;
  createdAt: string;
}

export type InspectionType = "INITIAL" | "RETURN";

export interface Inspection {
  id: string;
  itemId: string;
  rentalId: string | null;
  type: InspectionType;
  conditionScore: string | number | null;
  damageScore: string | number | null;
  damageDetected: boolean;
  evidenceUrls: string[];
  notes: string | null;
  createdAt: string;
}

export type DamageClaimStatus =
  | "OPEN"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "RESOLVED";

export type DamageClaimResolutionType =
  | "RELEASE_FULL"
  | "WITHHOLD_PARTIAL"
  | "WITHHOLD_FULL"
  | "REFUND_RENTER";

export interface DamageClaim {
  id: string;
  rentalId: string;
  inspectionId: string | null;
  damageDetected: boolean;
  severity: string | number | null;
  estimatedCost: string | number | null;
  status: DamageClaimStatus;
  description: string | null;
  resolutionType: DamageClaimResolutionType | null;
  ownerPayoutAmount: string | number | null;
  renterRefundAmount: string | number | null;
  platformFeeAmount: string | number | null;
  aiAssessment?: Record<string, unknown> | null;
  createdAt: string;
}
