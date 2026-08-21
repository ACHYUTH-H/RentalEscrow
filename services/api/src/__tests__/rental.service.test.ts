import { jest } from "@jest/globals";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

const {
  createRental,
  acceptRental,
  pickupRental,
  markRentalReturned,
  finalizeRentalCompletion,
  assertRentalCancellable,
  listRentalsForUser,
  getRentalById,
} = await import("../services/rental.service.js");

const ITEM_ID = "item-1";
const OWNER_ID = "owner-1";
const RENTER_ID = "renter-1";
const RENTAL_ID = "rental-1";

function baseItem(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: ITEM_ID,
    ownerId: OWNER_ID,
    status: "AVAILABLE",
    pricePerDay: 100,
    ...overrides,
  };
}

function baseRental(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: RENTAL_ID,
    itemId: ITEM_ID,
    ownerId: OWNER_ID,
    renterId: RENTER_ID,
    status: "REQUESTED",
    startDate: new Date("2026-01-01"),
    endDate: new Date("2026-01-05"),
    ...overrides,
  };
}

beforeEach(() => {
  resetPrismaMock();
});

describe("createRental", () => {
  it("rejects an inverted date range before touching the database", async () => {
    await expect(
      createRental({
        itemId: ITEM_ID,
        renterId: RENTER_ID,
        startDate: new Date("2026-01-05"),
        endDate: new Date("2026-01-01"),
      }),
    ).rejects.toThrow("INVALID_DATE_RANGE");

    expect(prismaMock.item.findUnique).not.toHaveBeenCalled();
  });

  it("rejects when the item does not exist", async () => {
    prismaMock.item.findUnique.mockResolvedValue(null);

    await expect(
      createRental({
        itemId: ITEM_ID,
        renterId: RENTER_ID,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-01-05"),
      }),
    ).rejects.toThrow("ITEM_NOT_FOUND");
  });

  it("rejects when the item is not available", async () => {
    prismaMock.item.findUnique.mockResolvedValue(
      baseItem({ status: "RENTED" }) as never,
    );

    await expect(
      createRental({
        itemId: ITEM_ID,
        renterId: RENTER_ID,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-01-05"),
      }),
    ).rejects.toThrow("ITEM_NOT_AVAILABLE");
  });

  it("rejects an owner renting their own item", async () => {
    prismaMock.item.findUnique.mockResolvedValue(baseItem() as never);

    await expect(
      createRental({
        itemId: ITEM_ID,
        renterId: OWNER_ID,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-01-05"),
      }),
    ).rejects.toThrow("OWNER_CANNOT_RENT_OWN_ITEM");
  });

  it("rejects overlapping bookings", async () => {
    prismaMock.item.findUnique.mockResolvedValue(baseItem() as never);
    prismaMock.rental.findFirst.mockResolvedValue(baseRental() as never);

    await expect(
      createRental({
        itemId: ITEM_ID,
        renterId: RENTER_ID,
        startDate: new Date("2026-01-01"),
        endDate: new Date("2026-01-05"),
      }),
    ).rejects.toThrow("ITEM_ALREADY_BOOKED");
  });

  it("creates the rental and writes an initial REQUESTED history row", async () => {
    prismaMock.item.findUnique.mockResolvedValue(baseItem() as never);
    prismaMock.rental.findFirst.mockResolvedValue(null);
    prismaMock.rental.create.mockResolvedValue(baseRental() as never);

    const rental = await createRental({
      itemId: ITEM_ID,
      renterId: RENTER_ID,
      startDate: new Date("2026-01-01"),
      endDate: new Date("2026-01-05"),
    });

    expect(rental.status).toBe("REQUESTED");
    expect(prismaMock.rentalStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        rentalId: RENTAL_ID,
        status: "REQUESTED",
      }),
    });
  });
});

describe("acceptRental", () => {
  it("rejects when the rental does not exist", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(null);

    await expect(
      acceptRental(RENTAL_ID, OWNER_ID),
    ).rejects.toThrow("RENTAL_NOT_FOUND");
  });

  it("rejects a non-owner", async () => {
    prismaMock.rental.findUnique.mockResolvedValue({
      ...baseRental(),
      item: baseItem(),
    } as never);

    await expect(
      acceptRental(RENTAL_ID, "someone-else"),
    ).rejects.toThrow("NOT_RENTAL_OWNER");
  });

  it("rejects a rental that is not REQUESTED", async () => {
    prismaMock.rental.findUnique.mockResolvedValue({
      ...baseRental({ status: "ACCEPTED" }),
      item: baseItem(),
    } as never);

    await expect(
      acceptRental(RENTAL_ID, OWNER_ID),
    ).rejects.toThrow("RENTAL_NOT_REQUESTED");
  });

  it("moves REQUESTED -> ACCEPTED and records history", async () => {
    prismaMock.rental.findUnique.mockResolvedValue({
      ...baseRental(),
      item: baseItem(),
    } as never);
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "ACCEPTED" }) as never,
    );

    const rental = await acceptRental(RENTAL_ID, OWNER_ID);

    expect(rental.status).toBe("ACCEPTED");
    expect(prismaMock.rentalStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "ACCEPTED" }),
    });
  });
});

describe("pickupRental", () => {
  it("rejects a renter who is not on the rental", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PAYMENT_HELD" }) as never,
    );

    await expect(
      pickupRental(RENTAL_ID, "someone-else"),
    ).rejects.toThrow("NOT_RENTAL_RENTER");
  });

  it("rejects pickup before payment is held", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "ACCEPTED" }) as never,
    );

    await expect(
      pickupRental(RENTAL_ID, RENTER_ID),
    ).rejects.toThrow("RENTAL_NOT_PAYMENT_HELD");
  });

  it("moves PAYMENT_HELD -> PICKED_UP and records history", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PAYMENT_HELD" }) as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "PICKED_UP" }) as never,
    );

    const rental = await pickupRental(RENTAL_ID, RENTER_ID);

    expect(rental.status).toBe("PICKED_UP");
    expect(prismaMock.rentalStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "PICKED_UP" }),
    });
  });
});

describe("markRentalReturned", () => {
  it("rejects returning a rental that was never picked up", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PAYMENT_HELD" }) as never,
    );

    await expect(
      markRentalReturned(RENTAL_ID, RENTER_ID),
    ).rejects.toThrow("RENTAL_NOT_PICKED_UP");
  });

  it("moves PICKED_UP -> RETURNED and records history", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PICKED_UP" }) as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "RETURNED" }) as never,
    );

    const rental = await markRentalReturned(RENTAL_ID, RENTER_ID);

    expect(rental.status).toBe("RETURNED");
    expect(prismaMock.rentalStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "RETURNED" }),
    });
  });
});

describe("finalizeRentalCompletion", () => {
  it("refuses to complete a rental that is not RETURNED", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PICKED_UP" }) as never,
    );

    await expect(
      finalizeRentalCompletion(
        prismaMock,
        RENTAL_ID,
        "no damage reported",
      ),
    ).rejects.toThrow("RENTAL_NOT_RETURNED");
  });

  it("moves RETURNED -> COMPLETED, frees the item and records history", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "RETURNED" }) as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "COMPLETED" }) as never,
    );

    const rental = await finalizeRentalCompletion(
      prismaMock,
      RENTAL_ID,
      "no damage reported",
    );

    expect(rental.status).toBe("COMPLETED");
    expect(prismaMock.item.update).toHaveBeenCalledWith({
      where: { id: ITEM_ID },
      data: { status: "AVAILABLE" },
    });
    expect(prismaMock.rentalStatusHistory.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: "COMPLETED",
        note: "no damage reported",
      }),
    });
  });
});

describe("assertRentalCancellable", () => {
  it("rejects someone who is neither renter nor owner", async () => {
    prismaMock.rental.findUnique.mockResolvedValue({
      ...baseRental(),
      item: baseItem(),
    } as never);

    await expect(
      assertRentalCancellable(RENTAL_ID, "stranger"),
    ).rejects.toThrow("NOT_RENTAL_PARTICIPANT");
  });

  it("rejects a PICKED_UP rental — cancellation window has closed", async () => {
    prismaMock.rental.findUnique.mockResolvedValue({
      ...baseRental({ status: "PICKED_UP" }),
      item: baseItem(),
    } as never);

    await expect(
      assertRentalCancellable(RENTAL_ID, RENTER_ID),
    ).rejects.toThrow("RENTAL_NOT_CANCELLABLE");
  });

  it("allows REQUESTED, ACCEPTED and PAYMENT_HELD rentals", async () => {
    for (const status of [
      "REQUESTED",
      "ACCEPTED",
      "PAYMENT_HELD",
    ] as const) {
      prismaMock.rental.findUnique.mockResolvedValue({
        ...baseRental({ status }),
        item: baseItem(),
      } as never);

      await expect(
        assertRentalCancellable(RENTAL_ID, RENTER_ID),
      ).resolves.toMatchObject({ status });
    }
  });
});

describe("listRentalsForUser", () => {
  it("splits results into rentals as renter and rentals as owner", async () => {
    prismaMock.rental.findMany
      .mockResolvedValueOnce([baseRental({ renterId: RENTER_ID })] as never)
      .mockResolvedValueOnce([baseRental({ ownerId: RENTER_ID })] as never);

    const result = await listRentalsForUser(RENTER_ID);

    expect(result.asRenter).toHaveLength(1);
    expect(result.asOwner).toHaveLength(1);
  });
});

describe("getRentalById", () => {
  it("rejects when the rental does not exist", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(null);

    await expect(
      getRentalById(RENTAL_ID, RENTER_ID),
    ).rejects.toThrow("RENTAL_NOT_FOUND");
  });

  it("rejects a user who is not a participant", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );

    await expect(
      getRentalById(RENTAL_ID, "stranger"),
    ).rejects.toThrow("NOT_RENTAL_PARTICIPANT");
  });

  it("returns the rental for a participant", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );

    const rental = await getRentalById(RENTAL_ID, RENTER_ID);

    expect(rental.id).toBe(RENTAL_ID);
  });
});
