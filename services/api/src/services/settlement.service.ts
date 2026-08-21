import type { DamageClaimResolutionType } from "@prisma/client";

export interface SettlementBreakdown {
  ownerPayoutAmount: number;
  renterRefundAmount: number;
  platformFeeAmount: number;
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * Total Escrow = Owner Payout + Renter Refund + Platform Fee.
 *
 * The platform fee is taken out of whatever portion the owner would
 * otherwise receive (a standard marketplace-fee model) — it never
 * reduces the renter's refund. PLATFORM_FEE_PERCENT defaults to 0 so
 * the invariant degenerates to ownerPayout + renterRefund = total
 * when no fee is configured.
 */
export function calculateSettlement(
  totalEscrow: number,
  resolutionType: DamageClaimResolutionType,
  withheldAmount?: number,
): SettlementBreakdown {
  if (!Number.isFinite(totalEscrow) || totalEscrow <= 0) {
    throw new Error("INVALID_ESCROW_AMOUNT");
  }

  let ownerGross: number;
  let renterRefundAmount: number;

  switch (resolutionType) {
    case "RELEASE_FULL":
    case "WITHHOLD_FULL": {
      ownerGross = totalEscrow;
      renterRefundAmount = 0;
      break;
    }

    case "REFUND_RENTER": {
      ownerGross = 0;
      renterRefundAmount = totalEscrow;
      break;
    }

    case "WITHHOLD_PARTIAL": {
      if (
        withheldAmount === undefined ||
        !Number.isFinite(withheldAmount) ||
        withheldAmount <= 0 ||
        withheldAmount >= totalEscrow
      ) {
        throw new Error("INVALID_WITHHELD_AMOUNT");
      }

      ownerGross = withheldAmount;
      renterRefundAmount = totalEscrow - withheldAmount;
      break;
    }

    default: {
      throw new Error("INVALID_RESOLUTION_TYPE");
    }
  }

  const platformFeePercent = Number(
    process.env.PLATFORM_FEE_PERCENT ?? "0",
  );

  const platformFeeAmount = round2(
    ownerGross * (platformFeePercent / 100),
  );

  const ownerPayoutAmount = round2(
    ownerGross - platformFeeAmount,
  );

  return {
    ownerPayoutAmount,
    renterRefundAmount: round2(renterRefundAmount),
    platformFeeAmount,
  };
}
