-- CreateTable
CREATE TABLE "BackupSetting" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dir" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "keepCount" INTEGER NOT NULL DEFAULT 14,
    "lastRunAt" DATETIME,
    "lastError" TEXT,
    "lastFilePath" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);
