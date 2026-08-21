-- AlterTable
ALTER TABLE "Inspection" ADD COLUMN     "damageDetected" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "evidenceUrls" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "notes" TEXT;
