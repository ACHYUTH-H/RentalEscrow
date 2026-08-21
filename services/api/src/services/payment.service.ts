import {
  PaymentProvider,
  PaymentStatus,
  PaymentType,
  RentalStatus,
} from "@prisma/client";

import { prisma } from "../lib/prisma.js";
import { razorpay } from "../lib/razorpay.js";
import { applyTransferWebhookEvent } from "./payout.service.js";
import crypto from "node:crypto";




export async function processRazorpayWebhook(
  rawBody: Buffer,
  signature: string,
  eventId: string,
) {
  const webhookSecret =
    process.env.RAZORPAY_WEBHOOK_SECRET;

  if (!webhookSecret) {
    throw new Error(
      "RAZORPAY_WEBHOOK_SECRET is not configured",
    );
  }

  const expectedSignature =
    crypto
      .createHmac(
        "sha256",
        webhookSecret,
      )
      .update(rawBody)
      .digest("hex");

  const expectedBuffer =
    Buffer.from(expectedSignature);

  const receivedBuffer =
    Buffer.from(signature);

  if (
    expectedBuffer.length !==
      receivedBuffer.length ||
    !crypto.timingSafeEqual(
      expectedBuffer,
      receivedBuffer,
    )
  ) {
    throw new Error(
      "INVALID_WEBHOOK_SIGNATURE",
    );
  }

  let payload: any;

  try {
    payload = JSON.parse(
      rawBody.toString("utf8"),
    );
  } catch {
    throw new Error(
      "INVALID_WEBHOOK_PAYLOAD",
    );
  }

  const eventType = payload.event;

  if (!eventType) {
    throw new Error(
      "INVALID_WEBHOOK_PAYLOAD",
    );
  }

  /*
   * Idempotency:
   *
   * Razorpay can deliver the same webhook more
   * than once. The event ID lets us recognize
   * that exact delivery.
   */

  const existingEvent =
    await prisma.paymentEvent.findFirst({
      where: {
        eventType: `razorpay:${eventId}`,
      },
    });

  if (existingEvent) {
    return {
      alreadyProcessed: true,
    };
  }

  /*
   * Route transfer confirmations (Phase 5 payouts). These arrive on
   * the same webhook URL as payment/order events, keyed by the
   * transfer ID we recorded when the transfer was submitted, not by
   * a payment ID — so they're handled before the payment-entity
   * fallback below rather than falling into it.
   */

  if (
    eventType === "transfer.processed" ||
    eventType === "transfer.failed" ||
    eventType === "transfer.reversed"
  ) {
    const transferEntity = payload.payload?.transfer?.entity;
    const providerTransferId = transferEntity?.id;

    if (!providerTransferId) {
      throw new Error("INVALID_WEBHOOK_PAYLOAD");
    }

    const webhookStatus = eventType.split(".")[1] as
      | "processed"
      | "failed"
      | "reversed";

    const failureReason =
      webhookStatus === "failed"
        ? (transferEntity?.error?.description ?? undefined)
        : undefined;

    const updatedTransfer = await applyTransferWebhookEvent(
      providerTransferId,
      webhookStatus,
      failureReason,
    );

    await prisma.paymentEvent.create({
      data: {
        paymentId: updatedTransfer.paymentId,
        eventType: `razorpay:${eventId}`,
        payload,
      },
    });

    return {
      alreadyProcessed: false,
      transfer: updatedTransfer,
    };
  }

  /*
   * We currently care about payment.captured.
   * Other Razorpay events can be recorded without
   * changing escrow state — but only when we can resolve them to a
   * real Payment row, since PaymentEvent.paymentId is a foreign key;
   * an event we can't tie to a payment is logged and dropped rather
   * than inserted with a fabricated ID.
   */

  if (
    eventType !== "payment.captured"
  ) {
    const relatedPaymentId =
      payload.payload?.payment?.entity?.id;

    if (!relatedPaymentId) {
      console.warn(
        `Razorpay webhook ${eventType} (${eventId}) has no resolvable payment — not persisted`,
      );

      return { alreadyProcessed: false, recorded: false };
    }

    const relatedPayment = await prisma.payment.findFirst({
      where: {
        provider: PaymentProvider.RAZORPAY,
        providerPaymentId: relatedPaymentId,
      },
    });

    if (!relatedPayment) {
      console.warn(
        `Razorpay webhook ${eventType} (${eventId}) references unknown payment ${relatedPaymentId} — not persisted`,
      );

      return { alreadyProcessed: false, recorded: false };
    }

    return prisma.paymentEvent.create({
      data: {
        paymentId: relatedPayment.id,
        eventType:
          `razorpay:${eventId}`,
        payload,
      },
    });
  }

  const paymentEntity =
    payload.payload?.payment?.entity;

  if (!paymentEntity) {
    throw new Error(
      "INVALID_WEBHOOK_PAYLOAD",
    );
  }

  const razorpayOrderId =
    paymentEntity.order_id;

  const razorpayPaymentId =
    paymentEntity.id;

  if (
    !razorpayOrderId ||
    !razorpayPaymentId
  ) {
    throw new Error(
      "INVALID_WEBHOOK_PAYLOAD",
    );
  }

  const payment =
    await prisma.payment.findFirst({
      where: {
        provider:
          PaymentProvider.RAZORPAY,
        providerOrderId:
          razorpayOrderId,
      },
    });

  if (!payment) {
    throw new Error(
      "PAYMENT_NOT_FOUND",
    );
  }

  return prisma.$transaction(
    async (tx) => {
      const alreadyRecorded =
        await tx.paymentEvent.findFirst({
          where: {
            eventType:
              `razorpay:${eventId}`,
          },
        });

      if (alreadyRecorded) {
        return {
          alreadyProcessed: true,
        };
      }

      const updatedPayment =
        await tx.payment.update({
          where: {
            id: payment.id,
          },
          data: {
            providerPaymentId:
              razorpayPaymentId,
            status:
              PaymentStatus.CAPTURED,
          },
        });

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType:
            `razorpay:${eventId}`,
          payload,
        },
      });

      await tx.rental.update({
        where: {
          id: payment.rentalId,
        },
        data: {
          status:
            RentalStatus.PAYMENT_HELD,
        },
      });

      await tx.rentalStatusHistory.create({
        data: {
          rentalId:
            payment.rentalId,
          status:
            RentalStatus.PAYMENT_HELD,
          note:
            "Rental payment captured by Razorpay",
        },
      });

      return {
        alreadyProcessed: false,
        payment: updatedPayment,
      };
    },
  );
}







export async function createRentalPaymentOrder(
  rentalId: string,
  renterId: string,
) {
  const rental = await prisma.rental.findUnique({
    where: {
      id: rentalId,
    },
    include: {
      item: true,
    },
  });

  if (!rental) {
    throw new Error("RENTAL_NOT_FOUND");
  }

  if (rental.renterId !== renterId) {
    throw new Error("NOT_RENTAL_RENTER");
  }

  if (rental.status !== RentalStatus.ACCEPTED) {
    throw new Error("RENTAL_NOT_ACCEPTED");
  }

  const existingPayment =
    await prisma.payment.findFirst({
      where: {
        rentalId,
        type: PaymentType.RENTAL,
        status: {
          in: [
            PaymentStatus.CREATED,
            PaymentStatus.AUTHORIZED,
            PaymentStatus.CAPTURED,
          ],
        },
      },
    });

  if (existingPayment) {
    return {
      payment: existingPayment,
      orderId: existingPayment.providerOrderId,
      alreadyExists: true,
    };
  }

  const start =
    rental.startDate.getTime();

  const end =
    rental.endDate.getTime();

  const days = Math.ceil(
    (end - start) /
      (1000 * 60 * 60 * 24),
  );

  if (days <= 0) {
    throw new Error("INVALID_RENTAL_DATES");
  }

  const rentalAmount =
    Number(rental.item.pricePerDay) * days;

  const amountInPaise = Math.round(
    rentalAmount * 100,
  );

  const order =
    await razorpay.orders.create({
      amount: amountInPaise,
      currency: "INR",
      receipt: rentalId,
      notes: {
        rentalId,
        paymentType: PaymentType.RENTAL,
      },
    });

  const payment =
    await prisma.payment.create({
      data: {
        rentalId,
        provider: PaymentProvider.RAZORPAY,
        type: PaymentType.RENTAL,
        providerOrderId: order.id,
        amount: rentalAmount,
        currency: "INR",
        status: PaymentStatus.CREATED,
      },
    });

  return {
    payment,
    orderId: order.id,
    amount: amountInPaise,
    currency: "INR",
    alreadyExists: false,
  };
}

/**
 * Records escrow release intent for the rental's captured payment.
 * Must run inside an already-open transaction so it stays atomic with
 * whatever triggered it (a clean return inspection, a damage-claim
 * resolution). This is intentionally NOT a real payout — see Phase 5
 * (Payout/Transfer + RazorpayX) for actually moving money to the
 * owner. Until that lands, RELEASED means "the platform has decided
 * this amount is owed to the owner", nothing more.
 */
export async function releaseRentalPaymentWithinTransaction(
  tx: Parameters<
    Parameters<typeof prisma.$transaction>[0]
  >[0],
  rentalId: string,
  note: string,
) {
  const payment = await tx.payment.findFirst({
    where: {
      rentalId,
      type: PaymentType.RENTAL,
      status: PaymentStatus.CAPTURED,
    },
  });

  if (!payment) {
    throw new Error("PAYMENT_NOT_CAPTURED");
  }

  const updatedPayment = await tx.payment.update({
    where: {
      id: payment.id,
    },
    data: {
      status: PaymentStatus.RELEASED,
    },
  });

  await tx.paymentEvent.create({
    data: {
      paymentId: payment.id,
      eventType: "payment.release_recorded_test",
      payload: { note },
    },
  });

  return updatedPayment;
}

/**
 * Issues a Razorpay refund for the rental's captured payment and
 * records it, within an already-open transaction so it stays atomic
 * with the rental cancellation that triggered it. Idempotent against
 * a payment that was already refunded (returns it unchanged) so a
 * retried cancellation request can't double-refund.
 */
export async function refundRentalPaymentWithinTransaction(
  tx: Parameters<
    Parameters<typeof prisma.$transaction>[0]
  >[0],
  rentalId: string,
  note: string,
) {
  const payment = await tx.payment.findFirst({
    where: {
      rentalId,
      type: PaymentType.RENTAL,
      status: {
        in: [PaymentStatus.CAPTURED, PaymentStatus.REFUNDED],
      },
    },
  });

  if (!payment) {
    throw new Error("PAYMENT_NOT_CAPTURED");
  }

  if (payment.status === PaymentStatus.REFUNDED) {
    return { payment, alreadyRefunded: true };
  }

  if (!payment.providerPaymentId) {
    throw new Error("PAYMENT_NOT_CHARGED");
  }

  const refund = await razorpay.payments.refund(
    payment.providerPaymentId,
    {
      amount: Math.round(Number(payment.amount) * 100),
      notes: { rentalId, reason: note },
    },
  );

  const updatedPayment = await tx.payment.update({
    where: {
      id: payment.id,
    },
    data: {
      status: PaymentStatus.REFUNDED,
    },
  });

  await tx.paymentEvent.create({
    data: {
      paymentId: payment.id,
      eventType: "payment.refund_issued",
      payload: {
        note,
        razorpayRefundId: refund.id,
      },
    },
  });

  return { payment: updatedPayment, alreadyRefunded: false };
}

/**
 * Executes a damage-claim settlement against the rental's captured
 * payment, within an already-open transaction so it stays atomic
 * with resolving the claim and completing the rental. A partial or
 * full renter refund is issued for real through Razorpay's refund
 * API (it supports refunding less than the full captured amount).
 * The owner's share is recorded as release intent only — an actual
 * bank transfer requires Phase 5's payout infrastructure — but the
 * dollar breakdown of who gets what lives on the DamageClaim record
 * itself, since a single Payment.status enum can't represent a split
 * disbursement.
 */
export async function settleRentalPaymentWithinTransaction(
  tx: Parameters<
    Parameters<typeof prisma.$transaction>[0]
  >[0],
  rentalId: string,
  settlement: {
    ownerPayoutAmount: number;
    renterRefundAmount: number;
    platformFeeAmount: number;
  },
  note: string,
) {
  const payment = await tx.payment.findFirst({
    where: {
      rentalId,
      type: PaymentType.RENTAL,
      status: PaymentStatus.CAPTURED,
    },
  });

  if (!payment) {
    throw new Error("PAYMENT_NOT_CAPTURED");
  }

  if (settlement.renterRefundAmount > 0) {
    if (!payment.providerPaymentId) {
      throw new Error("PAYMENT_NOT_CHARGED");
    }

    const refund = await razorpay.payments.refund(
      payment.providerPaymentId,
      {
        amount: Math.round(
          settlement.renterRefundAmount * 100,
        ),
        notes: { rentalId, reason: note },
      },
    );

    await tx.paymentEvent.create({
      data: {
        paymentId: payment.id,
        eventType: "payment.refund_issued",
        payload: {
          note,
          razorpayRefundId: refund.id,
          amount: settlement.renterRefundAmount,
        },
      },
    });
  }

  const finalStatus =
    settlement.ownerPayoutAmount > 0
      ? PaymentStatus.RELEASED
      : PaymentStatus.REFUNDED;

  const updatedPayment = await tx.payment.update({
    where: {
      id: payment.id,
    },
    data: {
      status: finalStatus,
    },
  });

  await tx.paymentEvent.create({
    data: {
      paymentId: payment.id,
      eventType:
        finalStatus === PaymentStatus.RELEASED
          ? "payment.release_recorded_test"
          : "payment.refund_completed",
      payload: {
        note,
        ownerPayoutAmount: settlement.ownerPayoutAmount,
        renterRefundAmount: settlement.renterRefundAmount,
        platformFeeAmount: settlement.platformFeeAmount,
      },
    },
  });

  return updatedPayment;
}

export async function verifyRentalPayment(
  rentalId: string,
  renterId: string,
  razorpayPaymentId: string,
  razorpayOrderId: string,
  razorpaySignature: string,
) {
  const rental = await prisma.rental.findUnique({
    where: {
      id: rentalId,
    },
  });

  if (!rental) {
    throw new Error("RENTAL_NOT_FOUND");
  }

  if (rental.renterId !== renterId) {
    throw new Error("NOT_RENTAL_RENTER");
  }

  if (rental.status !== RentalStatus.ACCEPTED) {
    throw new Error("RENTAL_NOT_ACCEPTED");
  }

  const payment = await prisma.payment.findFirst({
    where: {
      rentalId,
      type: PaymentType.RENTAL,
      provider: PaymentProvider.RAZORPAY,
    },
  });

  if (!payment) {
    throw new Error("PAYMENT_NOT_FOUND");
  }

  if (!payment.providerOrderId) {
    throw new Error("PAYMENT_ORDER_NOT_FOUND");
  }

  // IMPORTANT:
  // Use the order ID stored in our database.
  // Do not trust the order ID supplied by the client.
  if (payment.providerOrderId !== razorpayOrderId) {
    throw new Error("PAYMENT_ORDER_MISMATCH");
  }

  const keySecret =
    process.env.RAZORPAY_KEY_SECRET;

  if (!keySecret) {
    throw new Error(
      "RAZORPAY_KEY_SECRET is not configured",
    );
  }

 const generatedSignature =
  crypto
    .createHmac("sha256", keySecret)
    .update(
      `${payment.providerOrderId}|${razorpayPaymentId}`,
    )
    .digest("hex");

const signaturesMatch =
  crypto.timingSafeEqual(
    Buffer.from(generatedSignature),
    Buffer.from(razorpaySignature),
  );

if (!signaturesMatch) {
  throw new Error(
    "INVALID_PAYMENT_SIGNATURE",
  );
}

  const result = await prisma.$transaction(
    async (tx) => {
      const updatedPayment =
        await tx.payment.update({
          where: {
            id: payment.id,
          },
          data: {
            providerPaymentId:
              razorpayPaymentId,
            status: PaymentStatus.AUTHORIZED,
          },
        });

      await tx.paymentEvent.create({
        data: {
          paymentId: payment.id,
          eventType:
            "payment.signature_verified",
          payload: {
            razorpayPaymentId,
            razorpayOrderId:
              payment.providerOrderId,
          },
        },
      });

      return updatedPayment;
    },
  );

  return result;
}