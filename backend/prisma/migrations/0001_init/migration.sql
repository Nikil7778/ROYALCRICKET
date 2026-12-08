-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatarSeed" TEXT NOT NULL,
    "sessionToken" TEXT NOT NULL,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Room" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "adminUserId" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'LOBBY',
    "currentCategory" TEXT,
    "currentTurnIndex" INTEGER NOT NULL DEFAULT 0,
    "turnStartedAt" TIMESTAMP(3),
    "configLocked" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Room_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomSettings" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "maxUsers" INTEGER NOT NULL DEFAULT 4,
    "passLimit" INTEGER NOT NULL DEFAULT 3,
    "draftTimerSeconds" INTEGER NOT NULL DEFAULT 30,
    "timerTimeoutPolicy" TEXT NOT NULL DEFAULT 'AUTO_PASS',
    "squadSize" INTEGER NOT NULL DEFAULT 11,
    "allowDuplicateOwnership" BOOLEAN NOT NULL DEFAULT false,
    "playerPoolCountries" TEXT NOT NULL DEFAULT 'ALL',
    "playerPoolEras" TEXT NOT NULL DEFAULT 'ALL',
    "playerPoolActiveStatus" TEXT NOT NULL DEFAULT 'ALL',
    "compositionRules" TEXT NOT NULL DEFAULT '{"minBatters":3,"minAllRounders":1,"minBowlers":3,"minWicketkeepers":1}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoomSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoomParticipant" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "displayName" TEXT NOT NULL,
    "avatarSeed" TEXT NOT NULL,
    "isAdmin" BOOLEAN NOT NULL DEFAULT false,
    "isReady" BOOLEAN NOT NULL DEFAULT false,
    "isConnected" BOOLEAN NOT NULL DEFAULT true,
    "draftOrder" INTEGER NOT NULL,
    "joinedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RoomParticipant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Player" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "country" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "countryFlag" TEXT NOT NULL,
    "primaryCategory" TEXT NOT NULL,
    "secondaryRole" TEXT,
    "battingStyle" TEXT,
    "bowlingStyle" TEXT,
    "activeStatus" TEXT NOT NULL,
    "cricketEra" TEXT NOT NULL,
    "dateOfBirth" TEXT,
    "internationalDebut" TEXT,
    "rarity" TEXT NOT NULL DEFAULT 'RARE',
    "specialTag" TEXT,
    "isActiveInPool" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Player_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerImage" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "imageUrl" TEXT,
    "localAssetPath" TEXT,
    "imageSource" TEXT,
    "imageAttribution" TEXT,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayerImage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayerStats" (
    "id" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "overallRating" INTEGER NOT NULL,
    "battingRating" INTEGER NOT NULL,
    "bowlingRating" INTEGER NOT NULL,
    "fieldingRating" INTEGER NOT NULL,
    "strikeRate" DOUBLE PRECISION,
    "economyRate" DOUBLE PRECISION,
    "testMatches" INTEGER,
    "testRuns" INTEGER,
    "testBatAvg" DOUBLE PRECISION,
    "testWickets" INTEGER,
    "testBowlAvg" DOUBLE PRECISION,
    "odiMatches" INTEGER,
    "odiRuns" INTEGER,
    "odiBatAvg" DOUBLE PRECISION,
    "odiWickets" INTEGER,
    "odiBowlAvg" DOUBLE PRECISION,
    "t20iMatches" INTEGER,
    "t20iRuns" INTEGER,
    "t20iBatAvg" DOUBLE PRECISION,
    "t20iWickets" INTEGER,
    "t20iBowlAvg" DOUBLE PRECISION,
    "statsSource" TEXT,

    CONSTRAINT "PlayerStats_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftCategoryState" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "stageOrder" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'LOCKED',
    "totalCards" INTEGER NOT NULL,
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "DraftCategoryState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftCardStack" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "stackOrder" INTEGER NOT NULL,
    "isPicked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "DraftCardStack_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftCardOwnership" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "cardId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "pickNumber" INTEGER NOT NULL,
    "pickedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DraftCardOwnership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DraftTurn" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "turnNumber" INTEGER NOT NULL,
    "action" TEXT NOT NULL,
    "cardId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DraftTurn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PassUsage" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "passesUsed" INTEGER NOT NULL DEFAULT 0,
    "passLimit" INTEGER NOT NULL,

    CONSTRAINT "PassUsage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NextSetApproval" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "approvedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NextSetApproval_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserSquad" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "totalDrafted" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "UserSquad_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayingXI" (
    "id" TEXT NOT NULL,
    "roomId" TEXT NOT NULL,
    "participantId" TEXT NOT NULL,
    "teamName" TEXT NOT NULL,
    "captainPlayerId" TEXT NOT NULL,
    "viceCaptainPlayerId" TEXT NOT NULL,
    "wicketkeeperPlayerId" TEXT NOT NULL,
    "formationTheme" TEXT NOT NULL DEFAULT 'ROYAL_CLASSIC',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlayingXI_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlayingXISlot" (
    "id" TEXT NOT NULL,
    "playingXIId" TEXT NOT NULL,
    "playerId" TEXT NOT NULL,
    "battingOrder" INTEGER NOT NULL,
    "fieldZone" TEXT NOT NULL,
    "posX" DOUBLE PRECISION NOT NULL,
    "posY" DOUBLE PRECISION NOT NULL,

    CONSTRAINT "PlayingXISlot_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_sessionToken_key" ON "User"("sessionToken");

-- CreateIndex
CREATE UNIQUE INDEX "Room_code_key" ON "Room"("code");

-- CreateIndex
CREATE UNIQUE INDEX "RoomSettings_roomId_key" ON "RoomSettings"("roomId");

-- CreateIndex
CREATE UNIQUE INDEX "RoomParticipant_roomId_userId_key" ON "RoomParticipant"("roomId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Player_slug_key" ON "Player"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerImage_playerId_key" ON "PlayerImage"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayerStats_playerId_key" ON "PlayerStats"("playerId");

-- CreateIndex
CREATE UNIQUE INDEX "DraftCategoryState_roomId_category_key" ON "DraftCategoryState"("roomId", "category");

-- CreateIndex
CREATE INDEX "DraftCardStack_roomId_category_isPicked_idx" ON "DraftCardStack"("roomId", "category", "isPicked");

-- CreateIndex
CREATE UNIQUE INDEX "DraftCardStack_roomId_playerId_key" ON "DraftCardStack"("roomId", "playerId");

-- CreateIndex
CREATE UNIQUE INDEX "DraftCardOwnership_cardId_key" ON "DraftCardOwnership"("cardId");

-- CreateIndex
CREATE UNIQUE INDEX "DraftCardOwnership_roomId_playerId_key" ON "DraftCardOwnership"("roomId", "playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PassUsage_roomId_participantId_category_key" ON "PassUsage"("roomId", "participantId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "NextSetApproval_roomId_participantId_category_key" ON "NextSetApproval"("roomId", "participantId", "category");

-- CreateIndex
CREATE UNIQUE INDEX "UserSquad_participantId_key" ON "UserSquad"("participantId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayingXI_participantId_key" ON "PlayingXI"("participantId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayingXISlot_playingXIId_playerId_key" ON "PlayingXISlot"("playingXIId", "playerId");

-- CreateIndex
CREATE UNIQUE INDEX "PlayingXISlot_playingXIId_battingOrder_key" ON "PlayingXISlot"("playingXIId", "battingOrder");

-- AddForeignKey
ALTER TABLE "Room" ADD CONSTRAINT "Room_adminUserId_fkey" FOREIGN KEY ("adminUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomSettings" ADD CONSTRAINT "RoomSettings_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomParticipant" ADD CONSTRAINT "RoomParticipant_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoomParticipant" ADD CONSTRAINT "RoomParticipant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerImage" ADD CONSTRAINT "PlayerImage_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayerStats" ADD CONSTRAINT "PlayerStats_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftCategoryState" ADD CONSTRAINT "DraftCategoryState_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftCardStack" ADD CONSTRAINT "DraftCardStack_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftCardStack" ADD CONSTRAINT "DraftCardStack_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftCardOwnership" ADD CONSTRAINT "DraftCardOwnership_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftCardOwnership" ADD CONSTRAINT "DraftCardOwnership_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "RoomParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftCardOwnership" ADD CONSTRAINT "DraftCardOwnership_cardId_fkey" FOREIGN KEY ("cardId") REFERENCES "DraftCardStack"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftCardOwnership" ADD CONSTRAINT "DraftCardOwnership_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftTurn" ADD CONSTRAINT "DraftTurn_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DraftTurn" ADD CONSTRAINT "DraftTurn_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "RoomParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassUsage" ADD CONSTRAINT "PassUsage_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PassUsage" ADD CONSTRAINT "PassUsage_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "RoomParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextSetApproval" ADD CONSTRAINT "NextSetApproval_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextSetApproval" ADD CONSTRAINT "NextSetApproval_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "RoomParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSquad" ADD CONSTRAINT "UserSquad_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserSquad" ADD CONSTRAINT "UserSquad_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "RoomParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayingXI" ADD CONSTRAINT "PlayingXI_roomId_fkey" FOREIGN KEY ("roomId") REFERENCES "Room"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayingXI" ADD CONSTRAINT "PlayingXI_participantId_fkey" FOREIGN KEY ("participantId") REFERENCES "RoomParticipant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayingXISlot" ADD CONSTRAINT "PlayingXISlot_playingXIId_fkey" FOREIGN KEY ("playingXIId") REFERENCES "PlayingXI"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlayingXISlot" ADD CONSTRAINT "PlayingXISlot_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "Player"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

