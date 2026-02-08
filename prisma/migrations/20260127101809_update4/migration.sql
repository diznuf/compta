-- CreateTable
CREATE TABLE "balance_periods" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "openingBalance" REAL NOT NULL DEFAULT 0,
    "closingBalance" REAL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "autoCreateNext" BOOLEAN NOT NULL DEFAULT false,
    "closedAt" DATETIME,
    "closedById" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "balance_periods_closedById_fkey" FOREIGN KEY ("closedById") REFERENCES "users" ("id") ON DELETE SET NULL ON UPDATE CASCADE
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
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "transactions_balancePeriodId_fkey" FOREIGN KEY ("balancePeriodId") REFERENCES "balance_periods" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "transactions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
INSERT INTO "new_transactions" ("amount", "category", "createdAt", "createdById", "date", "description", "id", "paymentMode", "recuPar", "requestId", "responsable", "section", "status", "type", "updatedAt") SELECT "amount", "category", "createdAt", "createdById", "date", "description", "id", "paymentMode", "recuPar", "requestId", "responsable", "section", "status", "type", "updatedAt" FROM "transactions";
DROP TABLE "transactions";
ALTER TABLE "new_transactions" RENAME TO "transactions";
CREATE UNIQUE INDEX "transactions_requestId_key" ON "transactions"("requestId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE UNIQUE INDEX "balance_periods_month_year_key" ON "balance_periods"("month", "year");
