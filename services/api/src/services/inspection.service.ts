import { DamageClaimStatus, InspectionType, RentalStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { finalizeRentalCompletion } from "./rental.service.js";
import { releaseRentalPaymentWithinTransaction } from "./payment.service.js";
import {
  createPendingTransferWithinTransaction,
  payoutsEnabled,
} from "./payout.service.js";

interface CreateInspectionInput {
  itemId: string;
  type: InspectionType;
  videoPath: string;
}

export async function createInspection(
  input: CreateInspectionInput,
) {
  return prisma.$transaction(async (tx) => {
    const item = await tx.item.findUnique({
      where: {
        id: input.itemId,
      },
    });

    if (!item) {
      throw new Error("Item not found");
    }

    if (item.status !== "DRAFT") {
      throw new Error(
        "Initial inspection can only be created for draft items",
      );
    }

    const inspection = await tx.inspection.create({
      data: {
        itemId: input.itemId,
        type: input.type,
        videoPath: input.videoPath,
      },
    });

    await tx.item.update({
      where: {
        id: input.itemId,
      },
      data: {
        status: "PENDING_INSPECTION",
      },
    });

    return inspection;
  });
}

export async function getInspectionById(
  inspectionId: string,
) {
  return prisma.inspection.findUnique({
    where: {
      id: inspectionId,
    },
    include: {
      item: true,
      rental: true,
    },
  });
}

interface CreateReturnInspectionInput {
  rentalId: string;
  ownerId: string;
  conditionScore: number;
  damageDetected: boolean;
  evidenceUrls: string[];
  notes?: string | undefined;
}

/**
 * Gates RETURNED -> COMPLETED behind a mandatory owner return
 * inspection (Phase 2). A clean inspection (no damage) completes the
 * rental and records escrow release in the same transaction. A
 * damaged inspection opens a DamageClaim and leaves the rental in
 * RETURNED — escrow stays held until the claim is resolved (Phase 3).
 */
export async function createReturnInspection(
  input: CreateReturnInspectionInput,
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
    const existingReturnInspection = await tx.inspection.findFirst({
      where: {
        rentalId: input.rentalId,
        type: InspectionType.RETURN,
      },
    });

    if (existingReturnInspection) {
      throw new Error("RETURN_INSPECTION_ALREADY_EXISTS");
    }

    const inspection = await tx.inspection.create({
      data: {
        itemId: rental.itemId,
        rentalId: rental.id,
        type: InspectionType.RETURN,
        conditionScore: input.conditionScore,
        damageDetected: input.damageDetected,
        evidenceUrls: input.evidenceUrls,
        notes: input.notes ?? null,
      },
    });

    if (!input.damageDetected) {
      const completedRental = await finalizeRentalCompletion(
        tx,
        input.rentalId,
        "Return inspection passed with no damage detected",
      );

      const payment = await releaseRentalPaymentWithinTransaction(
        tx,
        input.rentalId,
        "Escrow released after a clean return inspection (test-only, no real payout)",
      );

      const transfer = payoutsEnabled()
        ? await createPendingTransferWithinTransaction(tx, {
            rentalId: input.rentalId,
            paymentId: payment.id,
            recipientId: rental.ownerId,
            amount: Number(payment.amount),
          })
        : null;

      return {
        inspection,
        rental: completedRental,
        payment,
        damageClaim: null,
        transfer,
      };
    }

    const damageClaim = await tx.damageClaim.create({
      data: {
        rentalId: input.rentalId,
        inspectionId: inspection.id,
        damageDetected: true,
        status: DamageClaimStatus.OPEN,
        description: input.notes ?? null,
      },
    });

    return {
      inspection,
      rental,
      payment: null,
      damageClaim,
      transfer: null,
    };
  });
}

export async function listInspectionsForRental(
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

  return prisma.inspection.findMany({
    where: {
      rentalId,
    },
    orderBy: {
      createdAt: "asc",
    },
  });
}