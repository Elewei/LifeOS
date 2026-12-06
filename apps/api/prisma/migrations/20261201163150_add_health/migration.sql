-- CreateTable
CREATE TABLE "HealthLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "day" TEXT NOT NULL,
    "weightGrams" INTEGER,
    "exerciseMinutes" INTEGER,
    "exerciseKind" TEXT,
    "sleepMinutes" INTEGER,
    "sleepWindow" TEXT,
    "deepSleepPct" INTEGER,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "HealthSource" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "url" TEXT,
    "weightPath" TEXT,
    "exercisePath" TEXT,
    "sleepPath" TEXT,
    "deepSleepPath" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "lastFetchedAt" DATETIME,
    "lastError" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "HealthLog_day_key" ON "HealthLog"("day");

-- CreateIndex
CREATE INDEX "HealthLog_day_idx" ON "HealthLog"("day");
