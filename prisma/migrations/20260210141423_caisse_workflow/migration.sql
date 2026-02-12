-- CreateTable
CREATE TABLE "caisse_days" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "day" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "openingBalance" REAL NOT NULL DEFAULT 0,
    "closingBalance" REAL,
    "printedAt" DATETIME,
    "submittedAt" DATETIME,
    "validatedAt" DATETIME,
    "correctionReason" TEXT,
    "createdById" TEXT NOT NULL,
    "submittedById" TEXT,
    "validatedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "caisse_days_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "caisse_days_submittedById_fkey" FOREIGN KEY ("submittedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "caisse_days_validatedById_fkey" FOREIGN KEY ("validatedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "caisse_movements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "category" TEXT NOT NULL,
    "responsable" TEXT NOT NULL,
    "recuPar" TEXT NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "description" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "caisseDayId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "caisse_movements_caisseDayId_fkey" FOREIGN KEY ("caisseDayId") REFERENCES "caisse_days" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "caisse_movements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_transactions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "category" TEXT NOT NULL,
    "responsable" TEXT NOT NULL,
    "recuPar" TEXT NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "description" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECORDED',
    "balancePeriodId" TEXT,
    "requestId" TEXT,
    "sourceCaisseMovementId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "transactions_balancePeriodId_fkey" FOREIGN KEY ("balancePeriodId") REFERENCES "balance_periods" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "transactions_sourceCaisseMovementId_fkey" FOREIGN KEY ("sourceCaisseMovementId") REFERENCES "caisse_movements" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "transactions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_transactions" ("amount", "balancePeriodId", "category", "createdAt", "createdById", "date", "description", "id", "paymentMode", "recuPar", "requestId", "responsable", "section", "status", "type", "updatedAt") SELECT "amount", "balancePeriodId", "category", "createdAt", "createdById", "date", "description", "id", "paymentMode", "recuPar", "requestId", "responsable", "section", "status", "type", "updatedAt" FROM "transactions";
DROP TABLE "transactions";
ALTER TABLE "new_transactions" RENAME TO "transactions";
CREATE UNIQUE INDEX "transactions_requestId_key" ON "transactions"("requestId");
CREATE UNIQUE INDEX "transactions_sourceCaisseMovementId_key" ON "transactions"("sourceCaisseMovementId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "caisse_days_day_key" ON "caisse_days"("day");
