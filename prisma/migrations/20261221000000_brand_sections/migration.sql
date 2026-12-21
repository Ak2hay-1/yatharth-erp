-- AlterEnum
ALTER TYPE "ItemType" ADD VALUE 'TRADED';

-- CreateEnum
CREATE TYPE "BusinessDivision" AS ENUM ('MANUFACTURING', 'DISTRIBUTION');

-- AlterTable
ALTER TABLE "Item" ADD COLUMN "brandId" TEXT;

-- CreateTable
CREATE TABLE "Brand" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "division" "BusinessDivision" NOT NULL,
    "code" TEXT NOT NULL DEFAULT '',
    "principalId" TEXT,
    "notes" TEXT NOT NULL DEFAULT '',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Brand_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Brand_division_name_key" ON "Brand"("division", "name");

-- CreateIndex
CREATE INDEX "Item_brandId_idx" ON "Item"("brandId");

-- AddForeignKey
ALTER TABLE "Item" ADD CONSTRAINT "Item_brandId_fkey" FOREIGN KEY ("brandId") REFERENCES "Brand"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Brand" ADD CONSTRAINT "Brand_principalId_fkey" FOREIGN KEY ("principalId") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;
