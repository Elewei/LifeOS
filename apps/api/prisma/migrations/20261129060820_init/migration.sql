-- CreateTable
CREATE TABLE "Task" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "notes" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'normal',
    "tag" TEXT,
    "dueDay" TEXT,
    "doneAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Habit" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "emoji" TEXT NOT NULL DEFAULT '🌱',
    "accent" TEXT NOT NULL DEFAULT '#10b981',
    "cadence" TEXT NOT NULL DEFAULT 'daily',
    "weeklyGoal" INTEGER,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "HabitCheck" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "habitId" INTEGER NOT NULL,
    "day" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "HabitCheck_habitId_fkey" FOREIGN KEY ("habitId") REFERENCES "Habit" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "LedgerEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "kind" TEXT NOT NULL,
    "cents" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "memo" TEXT,
    "spentOn" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "DiaryEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "day" TEXT NOT NULL,
    "mood" TEXT,
    "heading" TEXT,
    "body" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Goal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "title" TEXT NOT NULL,
    "why" TEXT,
    "targetValue" INTEGER NOT NULL DEFAULT 100,
    "progressValue" INTEGER NOT NULL DEFAULT 0,
    "unit" TEXT,
    "deadline" TEXT,
    "stage" TEXT NOT NULL DEFAULT 'active',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "doneAt" DATETIME
);

-- CreateIndex
CREATE INDEX "Task_doneAt_createdAt_idx" ON "Task"("doneAt", "createdAt");

-- CreateIndex
CREATE INDEX "Task_dueDay_idx" ON "Task"("dueDay");

-- CreateIndex
CREATE UNIQUE INDEX "HabitCheck_habitId_day_key" ON "HabitCheck"("habitId", "day");

-- CreateIndex
CREATE INDEX "LedgerEntry_spentOn_idx" ON "LedgerEntry"("spentOn");

-- CreateIndex
CREATE INDEX "DiaryEntry_day_idx" ON "DiaryEntry"("day");
