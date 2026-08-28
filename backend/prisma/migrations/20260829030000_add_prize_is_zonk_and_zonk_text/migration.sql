-- AlterTable
ALTER TABLE "prizes" ADD COLUMN "is_zonk" BOOLEAN NOT NULL DEFAULT false;

-- Seed default zonk text setting (used by APK win dialog when prize.is_zonk = true)
INSERT INTO "settings" ("key", "value")
VALUES ('zonk_text', '[ ZonK ] - Deposit lagi Yuk Agar Dapat Voucher Baru')
ON CONFLICT ("key") DO NOTHING;
