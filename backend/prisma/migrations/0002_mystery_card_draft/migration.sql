-- Non-destructive migration for Mystery Player Card Draft System
ALTER TABLE "Room" ADD COLUMN "currentRevealedCardId" TEXT;
ALTER TABLE "Room" ADD COLUMN "currentRevealedParticipantId" TEXT;

ALTER TABLE "DraftCardStack" ADD COLUMN "isDiscarded" BOOLEAN NOT NULL DEFAULT false;

DROP INDEX IF EXISTS "DraftCardStack_roomId_category_isPicked_idx";
CREATE INDEX "DraftCardStack_roomId_category_isPicked_isDiscarded_idx" ON "DraftCardStack"("roomId", "category", "isPicked", "isDiscarded");
