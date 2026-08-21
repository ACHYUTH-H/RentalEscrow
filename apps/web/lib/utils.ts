import type { RentalStatus, DamageClaimStatus, PaymentStatus } from "./types";

export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function formatCurrency(value: string | number) {
  const amount = typeof value === "string" ? Number(value) : value;

  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDate(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string | Date) {
  const date = typeof value === "string" ? new Date(value) : value;

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function daysBetween(start: string | Date, end: string | Date) {
  const startDate = typeof start === "string" ? new Date(start) : start;
  const endDate = typeof end === "string" ? new Date(end) : end;

  return Math.max(
    1,
    Math.ceil(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
    ),
  );
}

export const RENTAL_STATUS_LABEL: Record<RentalStatus, string> = {
  REQUESTED: "Requested",
  ACCEPTED: "Accepted",
  PAYMENT_HELD: "Payment held",
  PICKED_UP: "Picked up",
  IN_TRANSIT: "In transit",
  DELIVERED: "Delivered",
  RETURNED: "Returned",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

export type StatusTone =
  | "neutral"
  | "info"
  | "warning"
  | "success"
  | "danger";

export const RENTAL_STATUS_TONE: Record<RentalStatus, StatusTone> = {
  REQUESTED: "neutral",
  ACCEPTED: "info",
  PAYMENT_HELD: "info",
  PICKED_UP: "warning",
  IN_TRANSIT: "warning",
  DELIVERED: "warning",
  RETURNED: "warning",
  COMPLETED: "success",
  CANCELLED: "danger",
};

export const DAMAGE_CLAIM_STATUS_TONE: Record<
  DamageClaimStatus,
  StatusTone
> = {
  OPEN: "danger",
  UNDER_REVIEW: "warning",
  APPROVED: "info",
  REJECTED: "neutral",
  RESOLVED: "success",
};

export const PAYMENT_STATUS_TONE: Record<PaymentStatus, StatusTone> = {
  CREATED: "neutral",
  AUTHORIZED: "info",
  CAPTURED: "success",
  RELEASED: "success",
  REFUNDED: "warning",
  FAILED: "danger",
};

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
