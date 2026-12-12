-- AlterTable
ALTER TABLE "LedgerEntry" ADD COLUMN "externalId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "LedgerEntry_externalId_key" ON "LedgerEntry"("externalId");
