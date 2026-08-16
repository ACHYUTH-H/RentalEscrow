/*
  Warnings:

  - You are about to drop the column `videoUrl` on the `Inspection` table. All the data in the column will be lost.
  - You are about to drop the column `publicUrl` on the `ItemImage` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Inspection" DROP COLUMN "videoUrl",
ADD COLUMN     "reportPath" TEXT,
ADD COLUMN     "videoPath" TEXT;

-- AlterTable
ALTER TABLE "ItemImage" DROP COLUMN "publicUrl";
