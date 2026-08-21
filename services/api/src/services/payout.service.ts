import { TransferStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { razorpay } from "../lib/razorpay.js";

/**
 * Real payouts require the platform's Razorpay Route account to be
 * live (a partner-onboarding product, distinct from basic Checkout)
 * and each owner to already hold a Razorpay linked account. Until
 * that infrastructure is switched on, settlement keeps using the
 * existing test-only RELEASED marker with no Transfer created — set
 * RAZORPAY_PAYOUTS_ENABLED=true once it is.
 */
export function payoutsEnabled() {
  return process.env.RAZORPAY_PAYOUTS_ENABLED === "true";
}

interface CreatePendingTransferInput {
  rentalId: string;
  paymentId: string;
  recipientId: string;
  amount: number;
}

/**
 * Records payout intent as its own row rather than overloading
 * Payment.status, so a rental's disbursement can be tracked, retried
 * and audited independently of the payment it was funded from. Must
 * run inside the same transaction as the release/settlement that
 * decided the owner is owed this amount.
 */
export async function createPendingTransferWithinTransaction(
  tx: Parameters<
    Parameters<typeof prisma.$transaction>[0]
  >[0],
  input: CreatePendingTransferInput,
) {
  if (input.amount <= 0) {
    return null;
  }

  return tx.transfer.create({
    data: {
      rentalId: input.rentalId,
      paymentId: input.paymentId,
      recipientId: input.recipientId,
      amount: input.amount,
      status: TransferStatus.PENDING,
    },
  });
}

/**
 * Executes a PENDING transfer through Razorpay Route (a transfer
 * created against the already-captured source payment, split out to
 * the owner's linked account). This only moves the transfer to
 * PROCESSING — PROCESSED/FAILED/REVERSED are provider-confirmed facts
 * that only the transfer.processed/transfer.failed webhook can set,
 * per the "webhooks are the sole source of truth" invariant. Failure
 * to even submit the transfer (no linked account, network/API error)
 * is recorded as FAILED directly with a reason, so it surfaces for
 * retry rather than silently stalling in PENDING.
 */
export async function initiateTransfer(transferId: string) {
  const transfer = await prisma.transfer.findUnique({
    where: {
      id: transferId,
    },
    include: {
      recipient: true,
      payment: true,
    },
  });

  if (!transfer) {
    throw new Error("TRANSFER_NOT_FOUND");
  }

  if (transfer.status !== TransferStatus.PENDING) {
    throw new Error("TRANSFER_NOT_PENDING");
  }

  if (!transfer.recipient.razorpayLinkedAccountId) {
    return prisma.transfer.update({
      where: {
        id: transfer.id,
      },
      data: {
        status: TransferStatus.FAILED,
        failureReason:
          "Owner has no linked Razorpay Route account configured",
      },
    });
  }

  if (!transfer.payment.providerPaymentId) {
    return prisma.transfer.update({
      where: {
        id: transfer.id,
      },
      data: {
        status: TransferStatus.FAILED,
        failureReason:
          "Source payment has no provider payment ID to transfer from",
      },
    });
  }

  try {
    const result = await razorpay.payments.transfer(
      transfer.payment.providerPaymentId,
      {
        transfers: [
          {
            account: transfer.recipient.razorpayLinkedAccountId,
            amount: Math.round(Number(transfer.amount) * 100),
            currency: "INR",
            notes: {
              rentalId: transfer.rentalId,
              transferId: transfer.id,
            },
          },
        ],
      },
    );

    const createdTransfer = result.items[0];

    return prisma.transfer.update({
      where: {
        id: transfer.id,
      },
      data: {
        status: TransferStatus.PROCESSING,
        providerTransferId: createdTransfer?.id ?? null,
      },
    });
  } catch (error) {
    return prisma.transfer.update({
      where: {
        id: transfer.id,
      },
      data: {
        status: TransferStatus.FAILED,
        failureReason:
          error instanceof Error
            ? error.message
            : "Unknown transfer error",
      },
    });
  }
}

const WEBHOOK_STATUS_MAP: Record<
  "processed" | "failed" | "reversed",
  TransferStatus
> = {
  processed: TransferStatus.PROCESSED,
  failed: TransferStatus.FAILED,
  reversed: TransferStatus.REVERSED,
};

/**
 * Applies a transfer.processed / transfer.failed / transfer.reversed
 * webhook event to the matching Transfer row. Looked up by the
 * provider transfer ID recorded when initiateTransfer submitted it.
 */
export async function applyTransferWebhookEvent(
  providerTransferId: string,
  webhookStatus: "processed" | "failed" | "reversed",
  failureReason?: string,
) {
  const transfer = await prisma.transfer.findFirst({
    where: {
      providerTransferId,
    },
  });

  if (!transfer) {
    throw new Error("TRANSFER_NOT_FOUND");
  }

  const status = WEBHOOK_STATUS_MAP[webhookStatus];

  return prisma.transfer.update({
    where: {
      id: transfer.id,
    },
    data: {
      status,
      failureReason: failureReason ?? null,
    },
  });
}

/**
 * Stores an owner's already-provisioned Razorpay Route linked account
 * ID. Provisioning that account (the sub-merchant KYC/onboarding
 * flow) happens through Razorpay's own Partner onboarding APIs or
 * dashboard, outside this service — this endpoint just records the
 * result so initiateTransfer has somewhere to send money.
 */
export async function linkPayoutAccount(
  userId: string,
  razorpayLinkedAccountId: string,
) {
  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
  });

  if (!user) {
    throw new Error("USER_NOT_FOUND");
  }

  if (user.role !== "OWNER") {
    throw new Error("NOT_AN_OWNER");
  }

  return prisma.user.update({
    where: {
      id: userId,
    },
    data: {
      razorpayLinkedAccountId,
    },
  });
}

export async function listTransfersForRental(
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

  return prisma.transfer.findMany({
    where: {
      rentalId,
    },
    orderBy: {
      createdAt: "asc",
    },
  });
}
