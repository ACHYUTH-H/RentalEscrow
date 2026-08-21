import {
  DamageClaimStatus,
  type DamageClaimResolutionType,
  PaymentType,
  PaymentStatus,
  RentalStatus,
} from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { finalizeRentalCompletion } from "./rental.service.js";
import { settleRentalPaymentWithinTransaction } from "./payment.service.js";
import { calculateSettlement } from "./settlement.service.js";
import {
  createPendingTransferWithinTransaction,
  payoutsEnabled,
} from "./payout.service.js";

const ACTIVE_CLAIM_STATUSES: DamageClaimStatus[] = [
  DamageClaimStatus.OPEN,
  DamageClaimStatus.UNDER_REVIEW,
  DamageClaimStatus.APPROVED,
];

interface InitiateDamageClaimInput {
  rentalId: string;
  ownerId: string;
  severity?: number | undefined;
  estimatedCost?: number | undefined;
  description?: string | undefined;
}

/**
 * Files (or enriches) a damage claim with a cost estimate. If the
 * return-inspection step already opened a claim for this rental, this
 * fills in the estimate on that same claim rather than creating a
 * duplicate — a rental has at most one active claim at a time.
 */
export async function initiateDamageClaim(
  input: InitiateDamageClaimInput,
) {
  const rental = await prisma.rental.findUnique({
    where: {
      id: input.rentalId,
    },
  });

  if (!rental) {
    throw new Error("RENTAL_NOT_FOUND");
  }

  if (rental.ownerId !== input.ownerId) {
    throw new Error("NOT_RENTAL_OWNER");
  }

  if (rental.status !== RentalStatus.RETURNED) {
    throw new Error("RENTAL_NOT_RETURNED");
  }

  return prisma.$transaction(async (tx) => {
    const existingClaim = await tx.damageClaim.findFirst({
      where: {
        rentalId: input.rentalId,
        status: { in: ACTIVE_CLAIM_STATUSES },
      },
    });

    if (existingClaim) {
      return tx.damageClaim.update({
        where: {
          id: existingClaim.id,
        },
        data: {
          severity: input.severity ?? existingClaim.severity,
          estimatedCost:
            input.estimatedCost ?? existingClaim.estimatedCost,
          description:
            input.description ?? existingClaim.description,
          status: DamageClaimStatus.UNDER_REVIEW,
        },
      });
    }

    return tx.damageClaim.create({
      data: {
        rentalId: input.rentalId,
        damageDetected: true,
        severity: input.severity ?? null,
        estimatedCost: input.estimatedCost ?? null,
        description: input.description ?? null,
        status: DamageClaimStatus.UNDER_REVIEW,
      },
    });
  });
}

interface ResolveDamageClaimInput {
  claimId: string;
  resolverId: string;
  resolverRole: "OWNER" | "ADMIN";
  resolutionType: DamageClaimResolutionType;
  withheldAmount?: number | undefined;
  notes?: string | undefined;
}

/**
 * Resolves an open damage claim: computes the server-side settlement
 * split, executes the renter's refund (if any) through Razorpay,
 * records the owner's payout intent, and completes the rental —
 * escrow release/refund and rental completion happen atomically so a
 * resolved claim can never leave the rental stuck in RETURNED or a
 * payment half-settled.
 */
export async function resolveDamageClaim(
  input: ResolveDamageClaimInput,
) {
  const claim = await prisma.damageClaim.findUnique({
    where: {
      id: input.claimId,
    },
    include: {
      rental: {
        include: {
          payments: true,
        },
      },
    },
  });

  if (!claim) {
    throw new Error("DAMAGE_CLAIM_NOT_FOUND");
  }

  if (!ACTIVE_CLAIM_STATUSES.includes(claim.status)) {
    throw new Error("DAMAGE_CLAIM_NOT_ACTIVE");
  }

  if (
    input.resolverRole === "OWNER" &&
    claim.rental.ownerId !== input.resolverId
  ) {
    throw new Error("NOT_RENTAL_OWNER");
  }

  if (claim.rental.status !== RentalStatus.RETURNED) {
    throw new Error("RENTAL_NOT_RETURNED");
  }

  const rentalPayment = claim.rental.payments.find(
    (payment) =>
      payment.type === PaymentType.RENTAL &&
      payment.status === PaymentStatus.CAPTURED,
  );

  if (!rentalPayment) {
    throw new Error("PAYMENT_NOT_CAPTURED");
  }

  const settlement = calculateSettlement(
    Number(rentalPayment.amount),
    input.resolutionType,
    input.withheldAmount,
  );

  const note =
    input.notes ??
    `Damage claim ${claim.id} resolved as ${input.resolutionType}`;

  return prisma.$transaction(async (tx) => {
    const updatedClaim = await tx.damageClaim.update({
      where: {
        id: claim.id,
      },
      data: {
        status: DamageClaimStatus.RESOLVED,
        resolutionType: input.resolutionType,
        ownerPayoutAmount: settlement.ownerPayoutAmount,
        renterRefundAmount: settlement.renterRefundAmount,
        platformFeeAmount: settlement.platformFeeAmount,
        resolvedBy: input.resolverId,
        resolvedAt: new Date(),
      },
    });

    const payment = await settleRentalPaymentWithinTransaction(
      tx,
      claim.rentalId,
      settlement,
      note,
    );

    const completedRental = await finalizeRentalCompletion(
      tx,
      claim.rentalId,
      note,
    );

    const transfer =
      payoutsEnabled() && settlement.ownerPayoutAmount > 0
        ? await createPendingTransferWithinTransaction(tx, {
            rentalId: claim.rentalId,
            paymentId: payment.id,
            recipientId: claim.rental.ownerId,
            amount: settlement.ownerPayoutAmount,
          })
        : null;

    return {
      damageClaim: updatedClaim,
      payment,
      rental: completedRental,
      settlement,
      transfer,
    };
  });
}

export async function getDamageClaimById(
  claimId: string,
  userId: string,
) {
  const claim = await prisma.damageClaim.findUnique({
    where: {
      id: claimId,
    },
    include: {
      rental: true,
      inspection: true,
    },
  });

  if (!claim) {
    throw new Error("DAMAGE_CLAIM_NOT_FOUND");
  }

  if (
    claim.rental.ownerId !== userId &&
    claim.rental.renterId !== userId
  ) {
    throw new Error("NOT_RENTAL_PARTICIPANT");
  }

  return claim;
}

export async function listDamageClaimsForRental(
  rentalId: string,
  userId: string,
) {
  const rental = await prisma.rental.findUnique({
    where: {
      id: rentalId,
    },
  });

  if (!rental) {
    throw new Error("RENTAL_NOT_FOUND");
  }

  if (
    rental.ownerId !== userId &&
    rental.renterId !== userId
  ) {
    throw new Error("NOT_RENTAL_PARTICIPANT");
  }

  return prisma.damageClaim.findMany({
    where: {
      rentalId,
    },
    orderBy: {
      createdAt: "asc",
    },
  });
}
