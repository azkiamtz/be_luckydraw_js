-- AlterTable
ALTER TABLE "prizes" ADD COLUMN "is_zonk" BOOLEAN NOT NULL DEFAULT false;

-- Seed default zonk settings (feature OFF by default; only role `dev` can enable)
INSERT INTO "settings" ("key", "value")
VALUES
  ('zonk_text', '[ ZonK ] - Deposit lagi Yuk Agar Dapat Voucher Baru'),
  ('zonk_enabled', 'false')
ON CONFLICT ("key") DO NOTHING;
