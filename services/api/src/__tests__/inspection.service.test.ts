import { jest } from "@jest/globals";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

const { createReturnInspection, listInspectionsForRental } =
  await import("../services/inspection.service.js");

const ITEM_ID = "item-1";
const OWNER_ID = "owner-1";
const RENTER_ID = "renter-1";
const RENTAL_ID = "rental-1";

function baseRental(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: RENTAL_ID,
    itemId: ITEM_ID,
    ownerId: OWNER_ID,
    renterId: RENTER_ID,
    status: "RETURNED",
    ...overrides,
  };
}

beforeEach(() => {
  resetPrismaMock();
});

describe("createReturnInspection", () => {
  it("rejects a non-owner", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );

    await expect(
      createReturnInspection({
        rentalId: RENTAL_ID,
        ownerId: "someone-else",
        conditionScore: 90,
        damageDetected: false,
        evidenceUrls: [],
      }),
    ).rejects.toThrow("NOT_RENTAL_OWNER");
  });

  it("rejects a rental that has not been returned yet", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental({ status: "PICKED_UP" }) as never,
    );

    await expect(
      createReturnInspection({
        rentalId: RENTAL_ID,
        ownerId: OWNER_ID,
        conditionScore: 90,
        damageDetected: false,
        evidenceUrls: [],
      }),
    ).rejects.toThrow("RENTAL_NOT_RETURNED");
  });

  it("rejects a second return inspection for the same rental", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.inspection.findFirst.mockResolvedValue({
      id: "existing-inspection",
    } as never);

    await expect(
      createReturnInspection({
        rentalId: RENTAL_ID,
        ownerId: OWNER_ID,
        conditionScore: 90,
        damageDetected: false,
        evidenceUrls: [],
      }),
    ).rejects.toThrow("RETURN_INSPECTION_ALREADY_EXISTS");
  });

  it("completes the rental and releases escrow when no damage is detected", async () => {
    prismaMock.rental.findUnique
      .mockResolvedValueOnce(baseRental() as never) // pre-check
      .mockResolvedValueOnce(baseRental() as never); // inside finalizeRentalCompletion
    prismaMock.inspection.findFirst.mockResolvedValue(null);
    prismaMock.inspection.create.mockResolvedValue({
      id: "inspection-1",
      damageDetected: false,
    } as never);
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "COMPLETED" }) as never,
    );
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      status: "CAPTURED",
    } as never);
    prismaMock.payment.update.mockResolvedValue({
      id: "payment-1",
      status: "RELEASED",
    } as never);

    const result = await createReturnInspection({
      rentalId: RENTAL_ID,
      ownerId: OWNER_ID,
      conditionScore: 95,
      damageDetected: false,
      evidenceUrls: ["https://example.com/photo.jpg"],
    });

    expect(result.damageClaim).toBeNull();
    expect(result.rental?.status).toBe("COMPLETED");
    expect(result.payment?.status).toBe("RELEASED");
    expect(prismaMock.item.update).toHaveBeenCalledWith({
      where: { id: ITEM_ID },
      data: { status: "AVAILABLE" },
    });
    expect(prismaMock.damageClaim.create).not.toHaveBeenCalled();
  });

  it("opens a damage claim and leaves the rental RETURNED when damage is detected", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.inspection.findFirst.mockResolvedValue(null);
    prismaMock.inspection.create.mockResolvedValue({
      id: "inspection-1",
      damageDetected: true,
    } as never);
    prismaMock.damageClaim.create.mockResolvedValue({
      id: "claim-1",
      rentalId: RENTAL_ID,
      status: "OPEN",
    } as never);

    const result = await createReturnInspection({
      rentalId: RENTAL_ID,
      ownerId: OWNER_ID,
      conditionScore: 40,
      damageDetected: true,
      evidenceUrls: ["https://example.com/damage.jpg"],
      notes: "Cracked lens",
    });

    expect(result.damageClaim?.status).toBe("OPEN");
    expect(result.payment).toBeNull();
    expect(prismaMock.rental.update).not.toHaveBeenCalled();
    expect(prismaMock.item.update).not.toHaveBeenCalled();
    expect(prismaMock.damageClaim.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        rentalId: RENTAL_ID,
        inspectionId: "inspection-1",
        status: "OPEN",
        description: "Cracked lens",
      }),
    });
  });
});

describe("listInspectionsForRental", () => {
  it("rejects a user who is not a participant", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );

    await expect(
      listInspectionsForRental(RENTAL_ID, "stranger"),
    ).rejects.toThrow("NOT_RENTAL_PARTICIPANT");
  });

  it("returns inspections for a participant", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.inspection.findMany.mockResolvedValue([
      { id: "inspection-1" },
    ] as never);

    const inspections = await listInspectionsForRental(
      RENTAL_ID,
      RENTER_ID,
    );

    expect(inspections).toHaveLength(1);
  });
});
