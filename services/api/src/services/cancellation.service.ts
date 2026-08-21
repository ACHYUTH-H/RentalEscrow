import { RentalStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import {
  assertRentalCancellable,
  cancelRentalWithinTransaction,
  CANCELLABLE_RENTAL_STATUSES,
} from "./rental.service.js";
import { refundRentalPaymentWithinTransaction } from "./payment.service.js";

/**
 * Single entry point for POST /rentals/:id/cancel. Renter or owner
 * can cancel before pickup (REQUESTED/ACCEPTED/PAYMENT_HELD). A
 * PAYMENT_HELD rental gets a real Razorpay refund issued in the same
 * transaction as the status change, so a rental can never end up
 * CANCELLED with money still sitting captured.
 *
 * The rental's current status is re-checked inside the transaction
 * (not just in the outer pre-check) so two concurrent cancel requests
 * — or a retried request after a dropped response — can't both pass
 * the cancellability check and double-refund.
 */
export async function cancelRentalWithRefundIfNeeded(
  rentalId: string,
  userId: string,
) {
  const rental = await assertRentalCancellable(
    rentalId,
    userId,
  );

  const note =
    userId === rental.renterId
      ? "Rental cancelled by renter"
      : "Rental cancelled by owner";

  return prisma.$transaction(async (tx) => {
    const freshRental = await tx.rental.findUnique({
      where: {
        id: rentalId,
      },
    });

    if (!freshRental) {
      throw new Error("RENTAL_NOT_FOUND");
    }

    if (
      !CANCELLABLE_RENTAL_STATUSES.includes(
        freshRental.status,
      )
    ) {
      throw new Error("RENTAL_NOT_CANCELLABLE");
    }

    let payment = null;
    let alreadyRefunded = false;

    if (freshRental.status === RentalStatus.PAYMENT_HELD) {
      const refundResult =
        await refundRentalPaymentWithinTransaction(
          tx,
          rentalId,
          note,
        );

      payment = refundResult.payment;
      alreadyRefunded = refundResult.alreadyRefunded;
    }

    const updatedRental = await cancelRentalWithinTransaction(
      tx,
      rentalId,
      note,
    );

    return {
      rental: updatedRental,
      payment,
      alreadyRefunded,
    };
  });
}
