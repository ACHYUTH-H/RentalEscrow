import { jest } from "@jest/globals";
import {
  prismaMock,
  resetPrismaMock,
} from "./mocks/prismaMock.js";

const refundMock = jest.fn(async () => ({ id: "rfnd_test123" }));

jest.unstable_mockModule("../lib/prisma.js", () => ({
  prisma: prismaMock,
}));

jest.unstable_mockModule("../lib/razorpay.js", () => ({
  razorpay: {
    payments: {
      refund: refundMock,
    },
  },
}));

const { initiateDamageClaim, resolveDamageClaim } =
  await import("../services/damage-claim.service.js");

const ITEM_ID = "item-1";
const OWNER_ID = "owner-1";
const RENTER_ID = "renter-1";
const RENTAL_ID = "rental-1";
const CLAIM_ID = "claim-1";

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

function baseClaim(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: CLAIM_ID,
    rentalId: RENTAL_ID,
    status: "OPEN",
    rental: {
      ...baseRental(),
      payments: [
        {
          id: "payment-1",
          type: "RENTAL",
          status: "CAPTURED",
          amount: 500,
          providerPaymentId: "pay_test123",
        },
      ],
    },
    ...overrides,
  };
}

beforeEach(() => {
  resetPrismaMock();
  refundMock.mockClear();
});

describe("initiateDamageClaim", () => {
  it("rejects a non-owner", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );

    await expect(
      initiateDamageClaim({
        rentalId: RENTAL_ID,
        ownerId: "someone-else",
      }),
    ).rejects.toThrow("NOT_RENTAL_OWNER");
  });

  it("creates a new claim when none is active", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.damageClaim.findFirst.mockResolvedValue(null);
    prismaMock.damageClaim.create.mockResolvedValue(
      baseClaim({ status: "UNDER_REVIEW" }) as never,
    );

    const claim = await initiateDamageClaim({
      rentalId: RENTAL_ID,
      ownerId: OWNER_ID,
      estimatedCost: 200,
      severity: 60,
      description: "Scratched body",
    });

    expect(claim.status).toBe("UNDER_REVIEW");
    expect(prismaMock.damageClaim.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        rentalId: RENTAL_ID,
        estimatedCost: 200,
        severity: 60,
      }),
    });
  });

  it("enriches an existing active claim instead of duplicating it", async () => {
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.damageClaim.findFirst.mockResolvedValue(
      baseClaim() as never,
    );
    prismaMock.damageClaim.update.mockResolvedValue(
      baseClaim({ status: "UNDER_REVIEW", estimatedCost: 300 }) as never,
    );

    await initiateDamageClaim({
      rentalId: RENTAL_ID,
      ownerId: OWNER_ID,
      estimatedCost: 300,
    });

    expect(prismaMock.damageClaim.create).not.toHaveBeenCalled();
    expect(prismaMock.damageClaim.update).toHaveBeenCalledWith({
      where: { id: CLAIM_ID },
      data: expect.objectContaining({ estimatedCost: 300 }),
    });
  });
});

describe("resolveDamageClaim", () => {
  it("rejects resolving an already-resolved claim", async () => {
    prismaMock.damageClaim.findUnique.mockResolvedValue(
      baseClaim({ status: "RESOLVED" }) as never,
    );

    await expect(
      resolveDamageClaim({
        claimId: CLAIM_ID,
        resolverId: OWNER_ID,
        resolverRole: "OWNER",
        resolutionType: "RELEASE_FULL",
      }),
    ).rejects.toThrow("DAMAGE_CLAIM_NOT_ACTIVE");
  });

  it("rejects an owner resolving someone else's rental", async () => {
    prismaMock.damageClaim.findUnique.mockResolvedValue(
      baseClaim() as never,
    );

    await expect(
      resolveDamageClaim({
        claimId: CLAIM_ID,
        resolverId: "someone-else",
        resolverRole: "OWNER",
        resolutionType: "RELEASE_FULL",
      }),
    ).rejects.toThrow("NOT_RENTAL_OWNER");
  });

  it("WITHHOLD_PARTIAL issues a real partial Razorpay refund and completes the rental", async () => {
    prismaMock.damageClaim.findUnique.mockResolvedValue(
      baseClaim() as never,
    );
    prismaMock.damageClaim.update.mockResolvedValue(
      baseClaim({
        status: "RESOLVED",
        resolutionType: "WITHHOLD_PARTIAL",
        ownerPayoutAmount: 200,
        renterRefundAmount: 300,
        platformFeeAmount: 0,
      }) as never,
    );
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      providerPaymentId: "pay_test123",
      status: "CAPTURED",
    } as never);
    prismaMock.payment.update.mockResolvedValue({
      id: "payment-1",
      status: "RELEASED",
    } as never);
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "COMPLETED" }) as never,
    );

    const result = await resolveDamageClaim({
      claimId: CLAIM_ID,
      resolverId: OWNER_ID,
      resolverRole: "OWNER",
      resolutionType: "WITHHOLD_PARTIAL",
      withheldAmount: 200,
    });

    expect(refundMock).toHaveBeenCalledWith(
      "pay_test123",
      expect.objectContaining({ amount: 30000 }), // 300.00 in paise
    );
    expect(result.settlement).toEqual({
      ownerPayoutAmount: 200,
      renterRefundAmount: 300,
      platformFeeAmount: 0,
    });
    expect(result.rental.status).toBe("COMPLETED");
    expect(prismaMock.item.update).toHaveBeenCalledWith({
      where: { id: ITEM_ID },
      data: { status: "AVAILABLE" },
    });
  });

  it("REFUND_RENTER issues a full refund and never calls the owner-release path", async () => {
    prismaMock.damageClaim.findUnique.mockResolvedValue(
      baseClaim() as never,
    );
    prismaMock.damageClaim.update.mockResolvedValue(
      baseClaim({ status: "RESOLVED" }) as never,
    );
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      providerPaymentId: "pay_test123",
      status: "CAPTURED",
    } as never);
    prismaMock.payment.update.mockResolvedValue({
      id: "payment-1",
      status: "REFUNDED",
    } as never);
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "COMPLETED" }) as never,
    );

    await resolveDamageClaim({
      claimId: CLAIM_ID,
      resolverId: OWNER_ID,
      resolverRole: "OWNER",
      resolutionType: "REFUND_RENTER",
    });

    expect(refundMock).toHaveBeenCalledWith(
      "pay_test123",
      expect.objectContaining({ amount: 50000 }), // full 500.00 in paise
    );
    expect(prismaMock.payment.update).toHaveBeenCalledWith({
      where: { id: "payment-1" },
      data: { status: "REFUNDED" },
    });
  });

  it("RELEASE_FULL never touches Razorpay refunds", async () => {
    prismaMock.damageClaim.findUnique.mockResolvedValue(
      baseClaim() as never,
    );
    prismaMock.damageClaim.update.mockResolvedValue(
      baseClaim({ status: "RESOLVED" }) as never,
    );
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      providerPaymentId: "pay_test123",
      status: "CAPTURED",
    } as never);
    prismaMock.payment.update.mockResolvedValue({
      id: "payment-1",
      status: "RELEASED",
    } as never);
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "COMPLETED" }) as never,
    );

    await resolveDamageClaim({
      claimId: CLAIM_ID,
      resolverId: OWNER_ID,
      resolverRole: "OWNER",
      resolutionType: "RELEASE_FULL",
    });

    expect(refundMock).not.toHaveBeenCalled();
    expect(prismaMock.payment.update).toHaveBeenCalledWith({
      where: { id: "payment-1" },
      data: { status: "RELEASED" },
    });
  });

  it("allows an ADMIN to resolve a claim on a rental they don't own", async () => {
    prismaMock.damageClaim.findUnique.mockResolvedValue(
      baseClaim() as never,
    );
    prismaMock.damageClaim.update.mockResolvedValue(
      baseClaim({ status: "RESOLVED" }) as never,
    );
    prismaMock.payment.findFirst.mockResolvedValue({
      id: "payment-1",
      providerPaymentId: "pay_test123",
      status: "CAPTURED",
    } as never);
    prismaMock.payment.update.mockResolvedValue({
      id: "payment-1",
      status: "RELEASED",
    } as never);
    prismaMock.rental.findUnique.mockResolvedValue(
      baseRental() as never,
    );
    prismaMock.rental.update.mockResolvedValue(
      baseRental({ status: "COMPLETED" }) as never,
    );

    const result = await resolveDamageClaim({
      claimId: CLAIM_ID,
      resolverId: "admin-1",
      resolverRole: "ADMIN",
      resolutionType: "RELEASE_FULL",
    });

    expect(result.damageClaim.status).toBe("RESOLVED");
  });
});
