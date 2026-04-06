-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_payment_modes" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "countsInCaisseBalance" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO "new_payment_modes" ("id", "name", "code", "countsInCaisseBalance", "createdAt")
SELECT
    "id",
    "name",
    CASE
        WHEN UPPER("name") = 'PRE FACTURE' THEN 'PRE_INVOICE'
        WHEN UPPER("name") = 'PRE_FACTURE' THEN 'PRE_INVOICE'
        WHEN "name" = 'Espèces' THEN 'CASH'
        WHEN "name" = 'EspÃ¨ces' THEN 'CASH'
        WHEN UPPER("name") = 'ESPECES' THEN 'CASH'
        WHEN UPPER("name") = 'VIREMENT' THEN 'BANK_TRANSFER'
        WHEN "name" = 'Chèque' THEN 'CHECK'
        WHEN "name" = 'ChÃ¨que' THEN 'CHECK'
        WHEN UPPER("name") = 'CHEQUE' THEN 'CHECK'
        WHEN UPPER("name") = 'CARTE BANCAIRE' THEN 'BANK_CARD'
        WHEN UPPER("name") = 'ATERME' THEN 'DEFERRED'
        WHEN UPPER("name") = 'CESSION' THEN 'CESSION'
        ELSE 'MODE_' || SUBSTR(REPLACE("id", '-', ''), 1, 8)
    END,
    CASE
        WHEN UPPER("name") IN ('PRE FACTURE', 'PRE_FACTURE') THEN 1
        WHEN "name" IN ('Espèces', 'EspÃ¨ces') THEN 1
        WHEN UPPER("name") = 'ESPECES' THEN 1
        ELSE 0
    END,
    "createdAt"
FROM "payment_modes";

DROP TABLE "payment_modes";
ALTER TABLE "new_payment_modes" RENAME TO "payment_modes";

CREATE UNIQUE INDEX "payment_modes_name_key" ON "payment_modes"("name");
CREATE UNIQUE INDEX "payment_modes_code_key" ON "payment_modes"("code");

CREATE TABLE "new_transactions" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "category" TEXT NOT NULL,
    "responsable" TEXT NOT NULL,
    "recuPar" TEXT NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "paymentModeId" TEXT,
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
    CONSTRAINT "transactions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "transactions_paymentModeId_fkey" FOREIGN KEY ("paymentModeId") REFERENCES "payment_modes" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "new_transactions" (
    "id",
    "date",
    "category",
    "responsable",
    "recuPar",
    "paymentMode",
    "paymentModeId",
    "section",
    "amount",
    "description",
    "type",
    "status",
    "balancePeriodId",
    "requestId",
    "sourceCaisseMovementId",
    "createdById",
    "createdAt",
    "updatedAt"
)
SELECT
    "id",
    "date",
    "category",
    "responsable",
    "recuPar",
    "paymentMode",
    (SELECT "id" FROM "payment_modes" WHERE "payment_modes"."name" = "transactions"."paymentMode" LIMIT 1),
    "section",
    "amount",
    "description",
    "type",
    "status",
    "balancePeriodId",
    "requestId",
    "sourceCaisseMovementId",
    "createdById",
    "createdAt",
    "updatedAt"
FROM "transactions";

DROP TABLE "transactions";
ALTER TABLE "new_transactions" RENAME TO "transactions";

CREATE UNIQUE INDEX "transactions_requestId_key" ON "transactions"("requestId");
CREATE UNIQUE INDEX "transactions_sourceCaisseMovementId_key" ON "transactions"("sourceCaisseMovementId");

CREATE TABLE "new_caisse_movements" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "date" DATETIME NOT NULL,
    "category" TEXT NOT NULL,
    "responsable" TEXT NOT NULL,
    "recuPar" TEXT NOT NULL,
    "paymentMode" TEXT NOT NULL,
    "paymentModeId" TEXT,
    "section" TEXT NOT NULL,
    "amount" REAL NOT NULL,
    "description" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "caisseDayId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "caisse_movements_caisseDayId_fkey" FOREIGN KEY ("caisseDayId") REFERENCES "caisse_days" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "caisse_movements_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "caisse_movements_paymentModeId_fkey" FOREIGN KEY ("paymentModeId") REFERENCES "payment_modes" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

INSERT INTO "new_caisse_movements" (
    "id",
    "date",
    "category",
    "responsable",
    "recuPar",
    "paymentMode",
    "paymentModeId",
    "section",
    "amount",
    "description",
    "type",
    "caisseDayId",
    "createdById",
    "createdAt",
    "updatedAt"
)
SELECT
    "id",
    "date",
    "category",
    "responsable",
    "recuPar",
    "paymentMode",
    (SELECT "id" FROM "payment_modes" WHERE "payment_modes"."name" = "caisse_movements"."paymentMode" LIMIT 1),
    "section",
    "amount",
    "description",
    "type",
    "caisseDayId",
    "createdById",
    "createdAt",
    "updatedAt"
FROM "caisse_movements";

DROP TABLE "caisse_movements";
ALTER TABLE "new_caisse_movements" RENAME TO "caisse_movements";

UPDATE "caisse_days"
SET "closingBalance" = (
    "openingBalance" + COALESCE((
        SELECT SUM(
            CASE
                WHEN "cm"."type" = 'IN' THEN "cm"."amount"
                ELSE -"cm"."amount"
            END
        )
        FROM "caisse_movements" "cm"
        LEFT JOIN "payment_modes" "pm" ON "pm"."id" = "cm"."paymentModeId"
        WHERE "cm"."caisseDayId" = "caisse_days"."id"
          AND (
              COALESCE("pm"."countsInCaisseBalance", 0) = 1
              OR UPPER("cm"."paymentMode") IN ('PRE FACTURE', 'PRE_FACTURE', 'ESPECES')
              OR "cm"."paymentMode" IN ('Espèces', 'EspÃ¨ces')
          )
    ), 0)
)
WHERE "closingBalance" IS NOT NULL;

PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
