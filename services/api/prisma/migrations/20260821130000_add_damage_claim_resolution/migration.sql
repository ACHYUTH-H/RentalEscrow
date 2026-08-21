-- CreateEnum
CREATE TYPE "DamageClaimResolutionType" AS ENUM ('RELEASE_FULL', 'WITHHOLD_PARTIAL', 'WITHHOLD_FULL', 'REFUND_RENTER');

-- AlterTable
ALTER TABLE "DamageClaim" ADD COLUMN     "resolutionType" "DamageClaimResolutionType",
ADD COLUMN     "ownerPayoutAmount" DECIMAL(12,2),
ADD COLUMN     "renterRefundAmount" DECIMAL(12,2),
ADD COLUMN     "platformFeeAmount" DECIMAL(12,2),
ADD COLUMN     "resolvedBy" TEXT,
ADD COLUMN     "resolvedAt" TIMESTAMP(3);
