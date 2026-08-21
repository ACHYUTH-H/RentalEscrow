import { calculateSettlement } from "../services/settlement.service.js";

const ORIGINAL_ENV = process.env.PLATFORM_FEE_PERCENT;

afterEach(() => {
  if (ORIGINAL_ENV === undefined) {
    delete process.env.PLATFORM_FEE_PERCENT;
  } else {
    process.env.PLATFORM_FEE_PERCENT = ORIGINAL_ENV;
  }
});

describe("calculateSettlement", () => {
  it("rejects a non-positive escrow amount", () => {
    expect(() =>
      calculateSettlement(0, "RELEASE_FULL"),
    ).toThrow("INVALID_ESCROW_AMOUNT");
  });

  it("RELEASE_FULL sends everything to the owner with no fee configured", () => {
    delete process.env.PLATFORM_FEE_PERCENT;

    const settlement = calculateSettlement(500, "RELEASE_FULL");

    expect(settlement).toEqual({
      ownerPayoutAmount: 500,
      renterRefundAmount: 0,
      platformFeeAmount: 0,
    });
  });

  it("WITHHOLD_FULL behaves the same as RELEASE_FULL for the money split", () => {
    const settlement = calculateSettlement(500, "WITHHOLD_FULL");

    expect(settlement.ownerPayoutAmount).toBe(500);
    expect(settlement.renterRefundAmount).toBe(0);
  });

  it("REFUND_RENTER sends everything back to the renter", () => {
    const settlement = calculateSettlement(500, "REFUND_RENTER");

    expect(settlement).toEqual({
      ownerPayoutAmount: 0,
      renterRefundAmount: 500,
      platformFeeAmount: 0,
    });
  });

  it("WITHHOLD_PARTIAL splits owner compensation from the renter refund", () => {
    const settlement = calculateSettlement(
      500,
      "WITHHOLD_PARTIAL",
      150,
    );

    expect(settlement).toEqual({
      ownerPayoutAmount: 150,
      renterRefundAmount: 350,
      platformFeeAmount: 0,
    });
  });

  it("rejects a WITHHOLD_PARTIAL request with no withheldAmount", () => {
    expect(() =>
      calculateSettlement(500, "WITHHOLD_PARTIAL"),
    ).toThrow("INVALID_WITHHELD_AMOUNT");
  });

  it("rejects a withheldAmount that is not strictly between 0 and the total", () => {
    expect(() =>
      calculateSettlement(500, "WITHHOLD_PARTIAL", 0),
    ).toThrow("INVALID_WITHHELD_AMOUNT");

    expect(() =>
      calculateSettlement(500, "WITHHOLD_PARTIAL", 500),
    ).toThrow("INVALID_WITHHELD_AMOUNT");

    expect(() =>
      calculateSettlement(500, "WITHHOLD_PARTIAL", 600),
    ).toThrow("INVALID_WITHHELD_AMOUNT");
  });

  it("takes the platform fee out of the owner's share, never the renter's refund", () => {
    process.env.PLATFORM_FEE_PERCENT = "10";

    const fullRelease = calculateSettlement(1000, "RELEASE_FULL");
    expect(fullRelease.ownerPayoutAmount).toBe(900);
    expect(fullRelease.platformFeeAmount).toBe(100);
    expect(fullRelease.renterRefundAmount).toBe(0);

    const partial = calculateSettlement(
      1000,
      "WITHHOLD_PARTIAL",
      400,
    );
    expect(partial.ownerPayoutAmount).toBe(360);
    expect(partial.platformFeeAmount).toBe(40);
    expect(partial.renterRefundAmount).toBe(600);

    const refund = calculateSettlement(1000, "REFUND_RENTER");
    expect(refund.ownerPayoutAmount).toBe(0);
    expect(refund.platformFeeAmount).toBe(0);
    expect(refund.renterRefundAmount).toBe(1000);
  });

  it("always satisfies total = ownerPayout + renterRefund + platformFee", () => {
    process.env.PLATFORM_FEE_PERCENT = "7.5";

    for (const [type, withheld] of [
      ["RELEASE_FULL", undefined],
      ["WITHHOLD_FULL", undefined],
      ["REFUND_RENTER", undefined],
      ["WITHHOLD_PARTIAL", 333.33],
    ] as const) {
      const total = 1234.56;
      const settlement = calculateSettlement(
        total,
        type,
        withheld,
      );

      const sum =
        settlement.ownerPayoutAmount +
        settlement.renterRefundAmount +
        settlement.platformFeeAmount;

      expect(sum).toBeCloseTo(total, 2);
    }
  });
});
