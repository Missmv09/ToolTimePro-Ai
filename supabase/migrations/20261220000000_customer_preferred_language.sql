-- Customer language: send quotes, invoices, emails and texts in English or Spanish.
--
-- The allowed codes mirror LANGUAGES in src/lib/languages.js (the app's single
-- list). Adding a language there also needs these two CHECK constraints widened
-- in a new migration — the database cannot read the app config.
--
-- customers.preferred_language is deliberately NULLABLE with no column default:
--   * NULL means "not chosen yet". At send time the app falls back to the
--     company's language, then 'en' (resolveCustomerLanguage), so a NULL
--     customer behaves exactly like DEFAULT 'en' for a company without a setting.
--   * Keeping "not chosen" distinguishable is what lets Jenny fill the language
--     in from a text conversation only when nobody has set it (a DEFAULT 'en'
--     would make every customer look as if they had chosen English).
--   * The customer form pre-selects the company's language for new customers.
-- users.preferred_language is a plain NOT NULL DEFAULT 'en'.
--
-- Idempotent: safe to run twice. Additive only — no existing row is changed.

-- 1. Customers --------------------------------------------------------------
ALTER TABLE customers ADD COLUMN IF NOT EXISTS preferred_language TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'customers_preferred_language_check'
  ) THEN
    ALTER TABLE customers
      ADD CONSTRAINT customers_preferred_language_check
      CHECK (preferred_language IS NULL OR preferred_language IN ('en', 'es'));
  END IF;
END $$;

COMMENT ON COLUMN customers.preferred_language IS
  'Language for customer-facing quotes, invoices, emails and texts (en, es). NULL = not chosen: use companies.preferred_language, then en.';

-- 2. Users (team members) -----------------------------------------------------
ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_language TEXT NOT NULL DEFAULT 'en';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'users_preferred_language_check'
  ) THEN
    ALTER TABLE users
      ADD CONSTRAINT users_preferred_language_check
      CHECK (preferred_language IN ('en', 'es'));
  END IF;
END $$;

COMMENT ON COLUMN users.preferred_language IS 'Preferred language for this team member (en, es).';

-- 3. Company language (the default for new customers) ------------------------
-- Created by database/migrations/028 as VARCHAR(10) DEFAULT 'en'. Re-declared
-- here so this migration does not depend on that manually-run file.
ALTER TABLE companies ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(10) DEFAULT 'en';

-- 4. Spanish names/descriptions for the price list -----------------------------
-- Optional; blank falls back to the English name/description.
ALTER TABLE services ADD COLUMN IF NOT EXISTS name_es TEXT;
ALTER TABLE services ADD COLUMN IF NOT EXISTS description_es TEXT;

-- price_book_items is created by database/migrations/056 (run by hand), so it
-- may not exist yet on every database.
DO $$
BEGIN
  IF to_regclass('public.price_book_items') IS NOT NULL THEN
    ALTER TABLE price_book_items ADD COLUMN IF NOT EXISTS description TEXT;
    ALTER TABLE price_book_items ADD COLUMN IF NOT EXISTS name_es TEXT;
    ALTER TABLE price_book_items ADD COLUMN IF NOT EXISTS description_es TEXT;
  END IF;
END $$;
