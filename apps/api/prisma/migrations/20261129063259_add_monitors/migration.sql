-- CreateTable
CREATE TABLE "MonitorItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '👁',
    "unit" TEXT,
    "rule" TEXT NOT NULL DEFAULT 'below',
    "targetValue" REAL,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "fetchUrl" TEXT,
    "fetchPath" TEXT,
    "fetchHeaders" TEXT,
    "intervalMin" INTEGER NOT NULL DEFAULT 60,
    "status" TEXT NOT NULL DEFAULT 'active',
    "lastFetchedAt" DATETIME,
    "lastError" TEXT,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "MonitorSample" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "itemId" INTEGER NOT NULL,
    "value" REAL NOT NULL,
    "takenAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" TEXT NOT NULL DEFAULT 'manual',
    "memo" TEXT,
    CONSTRAINT "MonitorSample_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "MonitorItem" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX "MonitorItem_status_source_idx" ON "MonitorItem"("status", "source");

-- CreateIndex
CREATE INDEX "MonitorSample_itemId_takenAt_idx" ON "MonitorSample"("itemId", "takenAt");
