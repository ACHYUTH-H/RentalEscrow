import type {
  DamageClaim,
  DamageClaimResolutionType,
  Inspection,
  Item,
  ItemImage,
  Payment,
  Rental,
  RentalStatusHistoryEntry,
  User,
  UserRole,
} from "./types";

export const API_URL =
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5000";

export class ApiError extends Error {
  status: number;
  fieldErrors?: Array<{ field: string; message: string }>;

  constructor(
    message: string,
    status: number,
    fieldErrors?: Array<{ field: string; message: string }>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string | null;
  isFormData?: boolean;
}

async function request<T>(
  path: string,
  { method = "GET", body, token, isFormData }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = {};

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let payload: BodyInit | undefined;

  if (body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  } else if (isFormData) {
    payload = body as FormData;
  }

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers,
    body: payload,
  });

  const contentType = response.headers.get("content-type") ?? "";
  const data = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : undefined;

  if (!response.ok) {
    throw new ApiError(
      data?.message ?? `Request failed with status ${response.status}`,
      response.status,
      data?.errors,
    );
  }

  return data as T;
}

// ---- Auth ----

export function signup(input: {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: UserRole;
}) {
  return request<{ user: User }>("/auth/signup", {
    method: "POST",
    body: input,
  });
}

export function login(input: { email: string; password: string }) {
  return request<{
    user: User;
    session: { access_token: string; refresh_token: string };
  }>("/auth/login", { method: "POST", body: input });
}

export function getCurrentUser(token: string) {
  return request<{ user: User }>("/auth/me", { token });
}

// ---- Items ----

export function listItems() {
  return request<{ items: Item[] }>("/items");
}

export function getItem(id: string) {
  return request<{ item: Item }>(`/items/${id}`);
}

export function createItem(
  input: {
    title: string;
    description: string;
    category: string;
    brand?: string;
    model?: string;
    pricePerDay: number;
    depositAmount: number;
    location?: string;
  },
  token: string,
) {
  return request<{ item: Item }>("/items", {
    method: "POST",
    body: input,
    token,
  });
}

export function listMyItemImages(itemId: string) {
  return request<{
    images: Array<{
      id: string;
      itemId: string;
      sortOrder: number;
      createdAt: string;
      url: string;
    }>;
  }>(`/items/${itemId}/images`);
}

export function uploadItemImage(
  itemId: string,
  file: File,
  token: string,
) {
  const formData = new FormData();
  formData.append("file", file);

  return request<{ image: ItemImage }>(`/items/${itemId}/images`, {
    method: "POST",
    body: formData,
    token,
    isFormData: true,
  });
}

export function uploadInitialInspection(
  itemId: string,
  file: File,
  token: string,
) {
  const formData = new FormData();
  formData.append("video", file);

  return request<{ inspection: Inspection }>(
    `/items/${itemId}/inspection`,
    { method: "POST", body: formData, token, isFormData: true },
  );
}

export function analyzeInspection(inspectionId: string, token: string) {
  return request<{
    inspection: Inspection;
    decision: { decision: "PASS" | "REVIEW"; reasons: string[] };
  }>(`/inspections/${inspectionId}/analyze`, { method: "POST", token });
}

// ---- Rentals ----

export function listRentals(token: string) {
  return request<{ asRenter: Rental[]; asOwner: Rental[] }>(
    "/rentals",
    { token },
  );
}

export function getRental(id: string, token: string) {
  return request<{
    rental: Rental & {
      payments: Payment[];
      statusHistory: RentalStatusHistoryEntry[];
    };
  }>(`/rentals/${id}`, { token });
}

export function createRental(
  input: { itemId: string; startDate: string; endDate: string },
  token: string,
) {
  return request<{ rental: Rental }>("/rentals", {
    method: "POST",
    body: input,
    token,
  });
}

export function acceptRental(id: string, token: string) {
  return request<{ rental: Rental }>(`/rentals/${id}/accept`, {
    method: "PATCH",
    token,
  });
}

export function pickupRental(id: string, token: string) {
  return request<{ rental: Rental }>(`/rentals/${id}/pickup`, {
    method: "PATCH",
    token,
  });
}

export function returnRental(id: string, token: string) {
  return request<{ rental: Rental }>(`/rentals/${id}/return`, {
    method: "PATCH",
    token,
  });
}

export function cancelRental(id: string, token: string) {
  return request<{ rental: Rental; payment: Payment | null }>(
    `/rentals/${id}/cancel`,
    { method: "POST", token },
  );
}

export function createPaymentOrder(rentalId: string, token: string) {
  return request<{
    payment: Payment;
    orderId: string;
    amount: number;
    currency: string;
  }>(`/payments/rentals/${rentalId}/order`, { method: "POST", token });
}

export function verifyPayment(
  rentalId: string,
  input: {
    razorpay_payment_id: string;
    razorpay_order_id: string;
    razorpay_signature: string;
  },
  token: string,
) {
  return request<{ payment: Payment }>(
    `/payments/rentals/${rentalId}/verify`,
    { method: "POST", body: input, token },
  );
}

export function listRentalInspections(rentalId: string, token: string) {
  return request<{ inspections: Inspection[] }>(
    `/rentals/${rentalId}/inspections`,
    { token },
  );
}

export function submitReturnInspection(
  rentalId: string,
  input: {
    conditionScore: number;
    damageDetected: boolean;
    evidenceUrls: string[];
    notes?: string;
  },
  token: string,
) {
  return request<{
    inspection: Inspection;
    rental: Rental | null;
    payment: Payment | null;
    damageClaim: DamageClaim | null;
  }>(`/rentals/${rentalId}/inspections/return`, {
    method: "POST",
    body: input,
    token,
  });
}

export function listDamageClaims(rentalId: string, token: string) {
  return request<{ damageClaims: DamageClaim[] }>(
    `/rentals/${rentalId}/damage-claims`,
    { token },
  );
}

export function resolveDamageClaim(
  claimId: string,
  input: {
    resolutionType: DamageClaimResolutionType;
    withheldAmount?: number;
    notes?: string;
  },
  token: string,
) {
  return request<{
    damageClaim: DamageClaim;
    rental: Rental;
    settlement: {
      ownerPayoutAmount: number;
      renterRefundAmount: number;
      platformFeeAmount: number;
    };
  }>(`/damage-claims/${claimId}/resolve`, {
    method: "PATCH",
    body: input,
    token,
  });
}

export function evaluateDamageWithAi(rentalId: string, token: string) {
  return request<{
    evaluation: {
      damageDetected: boolean;
      severityScore: number;
      anomalies: Array<{
        description: string;
        severity: string;
        location: string;
        presentAtPickup: boolean;
      }>;
      summary: string;
      confidence: number;
      recommendedWithholdPercent: number;
    };
    recommendedWithholdAmount: number | null;
  }>(`/rentals/${rentalId}/ai/evaluate-damage`, {
    method: "POST",
    token,
  });
}

export { type RentalStatusHistoryEntry };
