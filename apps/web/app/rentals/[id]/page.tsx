"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import { fadeInUp } from "@/lib/motion";
import * as api from "@/lib/api";
import { ApiError } from "@/lib/api";
import type { DamageClaim, Inspection, Rental } from "@/lib/types";
import { useAuth } from "@/lib/auth-context";
import { useToast } from "@/lib/toast-context";
import { useRentalSocket } from "@/lib/use-rental-socket";
import { openRazorpayCheckout } from "@/lib/razorpay";
import {
  DAMAGE_CLAIM_STATUS_TONE,
  PAYMENT_STATUS_TONE,
  RENTAL_STATUS_LABEL,
  RENTAL_STATUS_TONE,
  daysBetween,
  formatCurrency,
  formatDate,
} from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Card, CardBody } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { Input, Select, Textarea } from "@/components/ui/Input";
import { PageSpinner } from "@/components/ui/Spinner";
import { StatusTimeline } from "@/components/StatusTimeline";

type RentalDetail = Awaited<ReturnType<typeof api.getRental>>["rental"];

const ACTIVE_CLAIM_STATUSES = ["OPEN", "UNDER_REVIEW", "APPROVED"];

export default function RentalDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user, token, loading: authLoading } = useAuth();
  const { push } = useToast();

  const [rental, setRental] = useState<RentalDetail | null>(null);
  const [inspections, setInspections] = useState<Inspection[]>([]);
  const [damageClaims, setDamageClaims] = useState<DamageClaim[]>([]);
  const [notFound, setNotFound] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const load = useCallback(() => {
    if (!token) return;

    Promise.all([
      api.getRental(params.id, token),
      api.listRentalInspections(params.id, token),
      api.listDamageClaims(params.id, token),
    ])
      .then(([rentalRes, inspectionsRes, claimsRes]) => {
        setRental(rentalRes.rental);
        setInspections(inspectionsRes.inspections);
        setDamageClaims(claimsRes.damageClaims);
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
        }
      });
  }, [params.id, token]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.push("/login");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    load();
  }, [load]);

  useRentalSocket(rental?.id, token, load);

  if (notFound) {
    return (
      <div className="mx-auto max-w-lg px-4 py-20 text-center text-muted">
        Rental not found, or you don&apos;t have access to it.
      </div>
    );
  }

  if (authLoading || !rental || !user || !token) {
    return <PageSpinner />;
  }

  const isOwner = user.id === rental.ownerId;
  const isRenter = user.id === rental.renterId;
  const rentalPayment = rental.payments.find((p) => p.status !== "REFUNDED") ??
    rental.payments[0];
  const activeClaim = damageClaims.find((c) =>
    ACTIVE_CLAIM_STATUSES.includes(c.status),
  );
  const returnInspection = inspections.find((i) => i.type === "RETURN");

  async function runAction<T>(
    key: string,
    action: () => Promise<T>,
    successMessage: string,
  ) {
    setActionLoading(key);
    try {
      await action();
      push(successMessage, "success");
      load();
    } catch (err) {
      push(
        err instanceof ApiError ? err.message : "Something went wrong",
        "error",
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleAccept() {
    await runAction(
      "accept",
      () => api.acceptRental(rental!.id, token!),
      "Request accepted.",
    );
  }

  async function handlePickup() {
    await runAction(
      "pickup",
      () => api.pickupRental(rental!.id, token!),
      "Pickup confirmed.",
    );
  }

  async function handleReturnItem() {
    await runAction(
      "return",
      () => api.returnRental(rental!.id, token!),
      "Marked as returned.",
    );
  }

  async function handleCancel() {
    await runAction(
      "cancel",
      () => api.cancelRental(rental!.id, token!),
      "Rental cancelled.",
    );
  }

  async function handlePay() {
    if (!user) return;
    setActionLoading("pay");
    try {
      const order = await api.createPaymentOrder(rental!.id, token!);
      const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;

      if (!keyId) {
        push(
          "NEXT_PUBLIC_RAZORPAY_KEY_ID is not configured on the frontend.",
          "error",
        );
        return;
      }

      const response = await openRazorpayCheckout({
        keyId,
        orderId: order.orderId,
        amount: order.amount,
        currency: order.currency,
        itemTitle: rental!.item?.title ?? "Rental",
        renterName: user.name,
        renterEmail: user.email,
      });

      await api.verifyPayment(rental!.id, response, token!);
      push(
        "Payment verified. Waiting for the payment provider to confirm — this updates automatically.",
        "success",
      );
      load();
    } catch (err) {
      push(
        err instanceof ApiError ? err.message : "Payment did not complete",
        "error",
      );
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <motion.div
      initial="hidden"
      animate="show"
      variants={fadeInUp}
      className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6"
    >
      <Link
        href="/dashboard"
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted hover:text-foreground"
      >
        ← Back to dashboard
      </Link>

      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-2 flex items-center gap-2">
            <Badge tone={RENTAL_STATUS_TONE[rental.status]} pulse>
              {RENTAL_STATUS_LABEL[rental.status]}
            </Badge>
            {activeClaim ? (
              <Badge tone={DAMAGE_CLAIM_STATUS_TONE[activeClaim.status]}>
                Damage claim {activeClaim.status.toLowerCase()}
              </Badge>
            ) : null}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {rental.item?.title ?? "Rental"}
          </h1>
          <p className="mt-1 text-sm text-muted">
            {formatDate(rental.startDate)} – {formatDate(rental.endDate)}
            {" · "}
            {isOwner ? `Renter: ${rental.renter?.name}` : `Owner: ${rental.owner?.name}`}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-5">
        <div className="flex flex-col gap-6 lg:col-span-3">
          <ActionCard
            rental={rental}
            isOwner={isOwner}
            isRenter={isRenter}
            actionLoading={actionLoading}
            onAccept={handleAccept}
            onPay={handlePay}
            onPickup={handlePickup}
            onReturn={handleReturnItem}
            onCancel={handleCancel}
          />

          {isOwner && rental.status === "RETURNED" && !returnInspection ? (
            <ReturnInspectionCard
              rentalId={rental.id}
              itemId={rental.item!.id}
              token={token}
              onSubmitted={load}
            />
          ) : null}

          {damageClaims.length > 0 ? (
            <DamageClaimCard
              rentalId={rental.id}
              claims={damageClaims}
              isOwner={isOwner}
              token={token}
              onUpdated={load}
            />
          ) : null}

          {inspections.length > 0 ? (
            <Card>
              <CardBody>
                <h2 className="text-sm font-semibold">Inspections</h2>
                <div className="mt-4 flex flex-col gap-3">
                  {inspections.map((inspection) => (
                    <div
                      key={inspection.id}
                      className="rounded-xl bg-surface-muted p-3 text-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-medium">
                          {inspection.type === "INITIAL"
                            ? "Pickup condition"
                            : "Return condition"}
                        </span>
                        {inspection.conditionScore !== null ? (
                          <span className="text-xs text-muted">
                            Condition score:{" "}
                            {Number(inspection.conditionScore).toFixed(0)}
                            /100
                          </span>
                        ) : null}
                      </div>
                      {inspection.notes ? (
                        <p className="mt-1 text-xs text-muted">
                          {inspection.notes}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </CardBody>
            </Card>
          ) : null}
        </div>

        <div className="flex flex-col gap-6 lg:col-span-2">
          <Card>
            <CardBody>
              <h2 className="text-sm font-semibold">Timeline</h2>
              <div className="mt-4">
                <StatusTimeline entries={rental.statusHistory} />
              </div>
            </CardBody>
          </Card>

          {rentalPayment ? (
            <Card>
              <CardBody>
                <h2 className="text-sm font-semibold">Payment</h2>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="text-muted">Amount</span>
                  <span className="font-medium">
                    {formatCurrency(rentalPayment.amount)}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between text-sm">
                  <span className="text-muted">Status</span>
                  <Badge tone={PAYMENT_STATUS_TONE[rentalPayment.status]}>
                    {rentalPayment.status}
                  </Badge>
                </div>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
}

function ActionCard({
  rental,
  isOwner,
  isRenter,
  actionLoading,
  onAccept,
  onPay,
  onPickup,
  onReturn,
  onCancel,
}: {
  rental: RentalDetail;
  isOwner: boolean;
  isRenter: boolean;
  actionLoading: string | null;
  onAccept: () => void;
  onPay: () => void;
  onPickup: () => void;
  onReturn: () => void;
  onCancel: () => void;
}) {
  const cancellable = ["REQUESTED", "ACCEPTED", "PAYMENT_HELD"].includes(
    rental.status,
  );

  // No Payment row exists until the renter's first "Pay" click
  // actually creates the order — until then, show the amount they'll
  // be charged rather than falling back to 0.
  const rentalAmount =
    rental.payments[0]?.amount ??
    (rental.item
      ? daysBetween(rental.startDate, rental.endDate) *
        Number(rental.item.pricePerDay)
      : 0);

  let primary: React.ReactNode = null;

  if (isOwner && rental.status === "REQUESTED") {
    primary = (
      <Button loading={actionLoading === "accept"} onClick={onAccept}>
        Accept request
      </Button>
    );
  } else if (isRenter && rental.status === "ACCEPTED") {
    primary = (
      <Button loading={actionLoading === "pay"} onClick={onPay}>
        Pay {formatCurrency(rentalAmount)}
      </Button>
    );
  } else if (isRenter && rental.status === "PAYMENT_HELD") {
    primary = (
      <Button loading={actionLoading === "pickup"} onClick={onPickup}>
        I&apos;ve picked up this item
      </Button>
    );
  } else if (isRenter && rental.status === "PICKED_UP") {
    primary = (
      <Button loading={actionLoading === "return"} onClick={onReturn}>
        I&apos;ve returned this item
      </Button>
    );
  } else if (rental.status === "RETURNED" && isOwner) {
    primary = (
      <p className="text-sm text-muted">
        Submit the return inspection below to release escrow.
      </p>
    );
  } else if (rental.status === "COMPLETED") {
    primary = (
      <p className="text-sm text-success">
        This rental is complete. Escrow has been released.
      </p>
    );
  } else if (rental.status === "CANCELLED") {
    primary = <p className="text-sm text-muted">This rental was cancelled.</p>;
  } else {
    primary = (
      <p className="text-sm text-muted">
        Waiting on the other party — nothing to do right now.
      </p>
    );
  }

  return (
    <Card>
      <CardBody className="flex flex-wrap items-center justify-between gap-3">
        <div>{primary}</div>
        {cancellable ? (
          <Button
            variant="outline"
            size="sm"
            loading={actionLoading === "cancel"}
            onClick={onCancel}
          >
            Cancel rental
          </Button>
        ) : null}
      </CardBody>
    </Card>
  );
}

function ReturnInspectionCard({
  rentalId,
  itemId,
  token,
  onSubmitted,
}: {
  rentalId: string;
  itemId: string;
  token: string;
  onSubmitted: () => void;
}) {
  const { push } = useToast();
  const [conditionScore, setConditionScore] = useState("90");
  const [damageDetected, setDamageDetected] = useState(false);
  const [notes, setNotes] = useState("");
  const [evidenceUrls, setEvidenceUrls] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  async function handleUploadEvidence(file: File) {
    setUploading(true);
    try {
      const { image } = await api.uploadItemImage(itemId, file, token);
      const { images } = await api.listMyItemImages(itemId);
      const match = images.find((i) => i.id === image.id);

      if (match) {
        setEvidenceUrls((prev) => [...prev, match.url]);
        push("Evidence photo added.", "success");
      }
    } catch (err) {
      push(
        err instanceof ApiError ? err.message : "Unable to upload photo",
        "error",
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setSubmitting(true);

    try {
      await api.submitReturnInspection(
        rentalId,
        {
          conditionScore: Number(conditionScore),
          damageDetected,
          evidenceUrls,
          notes: notes || undefined,
        },
        token,
      );
      push(
        damageDetected
          ? "Return inspection recorded — a damage claim was opened."
          : "Return inspection recorded — rental completed.",
        "success",
      );
      onSubmitted();
    } catch (err) {
      push(
        err instanceof ApiError
          ? err.message
          : "Unable to submit inspection",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardBody>
        <h2 className="text-sm font-semibold">Return inspection</h2>
        <p className="mt-1 text-xs text-muted">
          Compare the item against its pickup condition and record what you
          find.
        </p>
        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <Input
            label="Condition score (0-100)"
            type="number"
            min={0}
            max={100}
            value={conditionScore}
            onChange={(e) => setConditionScore(e.target.value)}
          />

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={damageDetected}
              onChange={(e) => setDamageDetected(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-[var(--accent)]"
            />
            Damage was found during this inspection
          </label>

          <div>
            <label className="text-sm font-medium">Evidence photos</label>
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadEvidence(file);
                e.target.value = "";
              }}
              className="mt-1.5 text-sm"
            />
            {evidenceUrls.length > 0 ? (
              <div className="mt-2 flex gap-2">
                {evidenceUrls.map((url) => (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={url}
                    src={url}
                    alt=""
                    className="h-14 w-14 rounded-lg object-cover"
                  />
                ))}
              </div>
            ) : null}
          </div>

          <Textarea
            label="Notes (optional)"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Describe the condition, any damage, etc."
          />

          <Button type="submit" loading={submitting}>
            Submit inspection
          </Button>
        </form>
      </CardBody>
    </Card>
  );
}

function DamageClaimCard({
  rentalId,
  claims,
  isOwner,
  token,
  onUpdated,
}: {
  rentalId: string;
  claims: DamageClaim[];
  isOwner: boolean;
  token: string;
  onUpdated: () => void;
}) {
  const { push } = useToast();
  const activeClaim = claims.find((c) =>
    ACTIVE_CLAIM_STATUSES.includes(c.status),
  );

  const [resolutionType, setResolutionType] = useState<
    "RELEASE_FULL" | "WITHHOLD_PARTIAL" | "WITHHOLD_FULL" | "REFUND_RENTER"
  >("WITHHOLD_PARTIAL");
  const [withheldAmount, setWithheldAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [aiResult, setAiResult] = useState<Awaited<
    ReturnType<typeof api.evaluateDamageWithAi>
  > | null>(null);

  async function handleEvaluate() {
    setEvaluating(true);
    try {
      const result = await api.evaluateDamageWithAi(rentalId, token);
      setAiResult(result);
      if (result.recommendedWithholdAmount !== null) {
        setWithheldAmount(String(result.recommendedWithholdAmount));
      }
      push("AI damage evaluation complete.", "success");
    } catch (err) {
      push(
        err instanceof ApiError
          ? err.message
          : "Unable to run AI evaluation",
        "error",
      );
    } finally {
      setEvaluating(false);
    }
  }

  async function handleResolve(event: React.FormEvent) {
    event.preventDefault();
    if (!activeClaim) return;
    setSubmitting(true);

    try {
      await api.resolveDamageClaim(
        activeClaim.id,
        {
          resolutionType,
          withheldAmount:
            resolutionType === "WITHHOLD_PARTIAL"
              ? Number(withheldAmount)
              : undefined,
          notes: notes || undefined,
        },
        token,
      );
      push("Damage claim resolved.", "success");
      onUpdated();
    } catch (err) {
      push(
        err instanceof ApiError ? err.message : "Unable to resolve claim",
        "error",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardBody>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Damage claim</h2>
          {activeClaim ? (
            <Badge tone={DAMAGE_CLAIM_STATUS_TONE[activeClaim.status]}>
              {activeClaim.status.replace("_", " ").toLowerCase()}
            </Badge>
          ) : null}
        </div>

        {claims
          .filter((c) => c.status === "RESOLVED")
          .map((claim) => (
            <div
              key={claim.id}
              className="mt-3 rounded-xl bg-success-soft p-3 text-sm text-success"
            >
              Resolved as {claim.resolutionType?.replace(/_/g, " ")} — owner
              received {formatCurrency(claim.ownerPayoutAmount ?? 0)}, renter
              refunded {formatCurrency(claim.renterRefundAmount ?? 0)}.
            </div>
          ))}

        {activeClaim ? (
          <>
            {activeClaim.description ? (
              <p className="mt-2 text-sm text-muted">
                {activeClaim.description}
              </p>
            ) : null}

            {isOwner ? (
              <div className="mt-4 flex flex-col gap-4">
                <Button
                  variant="outline"
                  size="sm"
                  loading={evaluating}
                  onClick={handleEvaluate}
                  className="self-start"
                >
                  Run AI damage evaluation
                </Button>

                {aiResult ? (
                  <div className="rounded-xl bg-surface-muted p-3 text-xs text-muted">
                    <p className="font-medium text-foreground">
                      {aiResult.evaluation.summary}
                    </p>
                    <p className="mt-1">
                      Severity {aiResult.evaluation.severityScore}/100 ·
                      Suggests withholding{" "}
                      {aiResult.evaluation.recommendedWithholdPercent}%
                      {aiResult.recommendedWithholdAmount !== null
                        ? ` (${formatCurrency(aiResult.recommendedWithholdAmount)})`
                        : ""}
                    </p>
                  </div>
                ) : null}

                <form
                  onSubmit={handleResolve}
                  className="flex flex-col gap-3 border-t border-border pt-4"
                >
                  <Select
                    label="Resolution"
                    value={resolutionType}
                    onChange={(e) =>
                      setResolutionType(
                        e.target.value as typeof resolutionType,
                      )
                    }
                  >
                    <option value="RELEASE_FULL">
                      Release full amount to owner
                    </option>
                    <option value="WITHHOLD_PARTIAL">
                      Withhold part, refund the rest
                    </option>
                    <option value="WITHHOLD_FULL">
                      Withhold full amount (severe damage)
                    </option>
                    <option value="REFUND_RENTER">
                      Refund renter in full
                    </option>
                  </Select>

                  {resolutionType === "WITHHOLD_PARTIAL" ? (
                    <Input
                      label="Amount to withhold (INR)"
                      type="number"
                      min={0.01}
                      step="0.01"
                      required
                      value={withheldAmount}
                      onChange={(e) => setWithheldAmount(e.target.value)}
                    />
                  ) : null}

                  <Textarea
                    label="Notes (optional)"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />

                  <Button type="submit" loading={submitting}>
                    Resolve claim
                  </Button>
                </form>
              </div>
            ) : (
              <p className="mt-3 text-sm text-muted">
                The owner is reviewing this claim.
              </p>
            )}
          </>
        ) : null}
      </CardBody>
    </Card>
  );
}
