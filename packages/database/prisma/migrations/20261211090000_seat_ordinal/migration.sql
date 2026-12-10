-- AlterTable
ALTER TABLE "Seat" ADD COLUMN     "ordinal" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "StadiumLayout" ADD COLUMN     "sport" "Sport";

-- CreateIndex
CREATE UNIQUE INDEX "Seat_layoutId_ordinal_key" ON "Seat"("layoutId", "ordinal");

