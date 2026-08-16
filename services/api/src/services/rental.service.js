import { RentalStatus } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
export async function createRental(input) {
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
    const conflictingRental = await prisma.rental.findFirst({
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
    return prisma.rental.create({
        data: {
            itemId: item.id,
            ownerId: item.ownerId,
            renterId: input.renterId,
            startDate: input.startDate,
            endDate: input.endDate,
            status: RentalStatus.REQUESTED,
        },
    });
}
export async function acceptRental(rentalId, ownerId) {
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
        const updatedRental = await tx.rental.update({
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
//# sourceMappingURL=rental.service.js.map