import { RentalStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";

const PARTICIPANT_SELECT = {
  id: true,
  name: true,
  email: true,
} as const;

/**
 * Powers the dashboard: every rental the user is a party to, split by
 * which side of it they're on (a user can be an owner for some
 * rentals and a renter for others).
 */
export async function listRentalsForUser(userId: string) {
  const [asRenter, asOwner] = await Promise.all([
    prisma.rental.findMany({
      where: {
        renterId: userId,
      },
      include: {
        item: { include: { images: true } },
        owner: { select: PARTICIPANT_SELECT },
        renter: { select: PARTICIPANT_SELECT },
      },
      orderBy: {
        createdAt: "desc",
      },
    }),
    prisma.rental.findMany({
      where: {
        ownerId: userId,
      },
      include: {
        item: { include: { images: true } },
        owner: { select: PARTICIPANT_SELECT },
        renter: { select: PARTICIPANT_SELECT },
      },
      orderBy: {
        createdAt: "desc",
      },
    }),
  ]);

  return { asRenter, asOwner };
}

export async function getRentalById(
  rentalId: string,
  userId: string,
) {
  const rental = await prisma.rental.findUnique({
    where: {
      id: rentalId,
    },
    include: {
      item: { include: { images: true } },
      owner: { select: PARTICIPANT_SELECT },
      renter: { select: PARTICIPANT_SELECT },
      payments: {
        orderBy: {
          createdAt: "asc",
        },
      },
      statusHistory: {
        orderBy: {
          createdAt: "asc",
        },
      },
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

  return rental;
}

interface CreateRentalInput {
  itemId: string;
  renterId: string;
  startDate: Date;
  endDate: Date;
}

export async function createRental(
  input: CreateRentalInput,
) {
  if (input.startDate >= input.endDate) {
    throw new Error("INVALID_DATE_RANGE");
  }

  const item = await prisma.item.findUnique({
    where: {
      id: input.itemId,
    },
  });

  if (!item) {
    throw new Error("ITEM_NOT_FOUND");
  }

  if (item.status !== "AVAILABLE") {
    throw new Error("ITEM_NOT_AVAILABLE");
  }

  if (item.ownerId === input.renterId) {
    throw new Error("OWNER_CANNOT_RENT_OWN_ITEM");
  }

  const conflictingRental =
    await prisma.rental.findFirst({
      where: {
        itemId: input.itemId,
        status: {
          in: [
            RentalStatus.REQUESTED,
            RentalStatus.ACCEPTED,
            RentalStatus.PAYMENT_HELD,
            RentalStatus.PICKED_UP,
            RentalStatus.IN_TRANSIT,
            RentalStatus.DELIVERED,
          ],
        },
        startDate: {
          lt: input.endDate,
        },
        endDate: {
          gt: input.startDate,
        },
      },
    });

  if (conflictingRental) {
    throw new Error("ITEM_ALREADY_BOOKED");
  }

  return prisma.$transaction(async (tx) => {
    const rental = await tx.rental.create({
      data: {
        itemId: item.id,
        ownerId: item.ownerId,
        renterId: input.renterId,
        startDate: input.startDate,
        endDate: input.endDate,
        status: RentalStatus.REQUESTED,
      },
    });

    await tx.rentalStatusHistory.create({
      data: {
        rentalId: rental.id,
        status: RentalStatus.REQUESTED,
        note: "Rental requested by renter",
      },
    });

    return rental;
  });
}

export async function acceptRental(
  rentalId: string,
  ownerId: string,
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

  if (rental.ownerId !== ownerId) {
    throw new Error("NOT_RENTAL_OWNER");
  }

  if (rental.status !== RentalStatus.REQUESTED) {
    throw new Error("RENTAL_NOT_REQUESTED");
  }

  return prisma.$transaction(async (tx) => {
    const updatedRental =
      await tx.rental.update({
        where: {
          id: rentalId,
        },
        data: {
          status: RentalStatus.ACCEPTED,
        },
      });

    await tx.rentalStatusHistory.create({
      data: {
        rentalId: rentalId,
        status: RentalStatus.ACCEPTED,
        note: "Rental request accepted by owner",
      },
    });

    return updatedRental;
  });
}

export async function pickupRental(
  rentalId: string,
  renterId: string,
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

  if (rental.status !== RentalStatus.PAYMENT_HELD) {
    throw new Error("RENTAL_NOT_PAYMENT_HELD");
  }

  return prisma.$transaction(async (tx) => {
    const updatedRental = await tx.rental.update({
      where: {
        id: rentalId,
      },
      data: {
        status: RentalStatus.PICKED_UP,
      },
    });

    await tx.rentalStatusHistory.create({
      data: {
        rentalId,
        status: RentalStatus.PICKED_UP,
        note: "Renter confirmed pickup",
      },
    });

    return updatedRental;
  });
}

export async function markRentalReturned(
  rentalId: string,
  renterId: string,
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

  if (rental.status !== RentalStatus.PICKED_UP) {
    throw new Error("RENTAL_NOT_PICKED_UP");
  }

  return prisma.$transaction(async (tx) => {
    const updatedRental = await tx.rental.update({
      where: {
        id: rentalId,
      },
      data: {
        status: RentalStatus.RETURNED,
      },
    });

    await tx.rentalStatusHistory.create({
      data: {
        rentalId,
        status: RentalStatus.RETURNED,
        note: "Renter marked item as returned",
      },
    });

    return updatedRental;
  });
}

/**
 * Shared by the return-inspection (no damage) and damage-claim
 * resolution flows. Must be called from within an already-open
 * transaction so item/payment/rental changes stay atomic with
 * whatever triggered completion.
 */
export async function finalizeRentalCompletion(
  tx: Parameters<
    Parameters<typeof prisma.$transaction>[0]
  >[0],
  rentalId: string,
  note: string,
) {
  const rental = await tx.rental.findUnique({
    where: {
      id: rentalId,
    },
  });

  if (!rental) {
    throw new Error("RENTAL_NOT_FOUND");
  }

  if (rental.status !== RentalStatus.RETURNED) {
    throw new Error("RENTAL_NOT_RETURNED");
  }

  const updatedRental = await tx.rental.update({
    where: {
      id: rentalId,
    },
    data: {
      status: RentalStatus.COMPLETED,
    },
  });

  await tx.rentalStatusHistory.create({
    data: {
      rentalId,
      status: RentalStatus.COMPLETED,
      note,
    },
  });

  await tx.item.update({
    where: {
      id: rental.itemId,
    },
    data: {
      status: "AVAILABLE",
    },
  });

  return updatedRental;
}

export const CANCELLABLE_RENTAL_STATUSES: RentalStatus[] = [
  RentalStatus.REQUESTED,
  RentalStatus.ACCEPTED,
  RentalStatus.PAYMENT_HELD,
];

/**
 * Validates that a rental can be cancelled by the given user and
 * returns the rental row. Does not mutate anything — callers decide
 * whether a refund is needed before opening the transaction that
 * actually cancels it (see cancelRentalWithinTransaction).
 */
export async function assertRentalCancellable(
  rentalId: string,
  userId: string,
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

  if (
    rental.renterId !== userId &&
    rental.ownerId !== userId
  ) {
    throw new Error("NOT_RENTAL_PARTICIPANT");
  }

  if (!CANCELLABLE_RENTAL_STATUSES.includes(rental.status)) {
    throw new Error("RENTAL_NOT_CANCELLABLE");
  }

  return rental;
}

export async function cancelRentalWithinTransaction(
  tx: Parameters<
    Parameters<typeof prisma.$transaction>[0]
  >[0],
  rentalId: string,
  note: string,
) {
  const updatedRental = await tx.rental.update({
    where: {
      id: rentalId,
    },
    data: {
      status: RentalStatus.CANCELLED,
    },
  });

  await tx.rentalStatusHistory.create({
    data: {
      rentalId,
      status: RentalStatus.CANCELLED,
      note,
    },
  });

  return updatedRental;
}

