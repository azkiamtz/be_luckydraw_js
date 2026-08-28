-- Ensure zonk feature flag exists (default OFF; only role `dev` can enable in panel)
INSERT INTO "settings" ("key", "value")
VALUES ('zonk_enabled', 'false')
ON CONFLICT ("key") DO NOTHING;
