-- ============================================================
-- Production catch-up
--
-- Production was built from an older schema, and database/migrations/ is only
-- ever run by hand. Everything below is already used by the app but was missing
-- from the live database. The main effects before this ran:
--   * a card payment could not be written to `payments`, so nothing stopped the
--     webhook and the thank-you page from both counting the same payment
--   * receipts lost the contractor's name (the companies lookup failed)
--   * company settings kept only the core fields
--   * quote line items, breaks, job notes and job photos were unreadable to the
--     signed-in contractor (row security on, but no rule for them)
--
-- Covers database/migrations/ 020, 054 and 055, the parts of 001, 002 and 028
-- that never landed, and a tightening of access rules. Additive and idempotent:
-- safe on production, on the sandbox, and on a second run.
-- ============================================================

-- ------------------------------------------------------------
-- 1. companies: profile, tax, timezone and review settings
-- ------------------------------------------------------------
ALTER TABLE companies
  ADD COLUMN IF NOT EXISTS website TEXT,
  ADD COLUMN IF NOT EXISTS license_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS insurance_policy_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS insurance_expiration DATE,
  ADD COLUMN IF NOT EXISTS tax_id VARCHAR(50),
  ADD COLUMN IF NOT EXISTS business_hours JSONB DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS service_area_radius INTEGER,
  ADD COLUMN IF NOT EXISTS company_description TEXT,
  ADD COLUMN IF NOT EXISTS default_hourly_rate DECIMAL(10,2),
  ADD COLUMN IF NOT EXISTS default_tax_rate DECIMAL(5,2),
  ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'America/Los_Angeles',
  ADD COLUMN IF NOT EXISTS google_review_link TEXT,
  ADD COLUMN IF NOT EXISTS yelp_review_link TEXT,
  ADD COLUMN IF NOT EXISTS review_delay_hours INTEGER DEFAULT 2,
  ADD COLUMN IF NOT EXISTS welcome_email_sent_at TIMESTAMP WITH TIME ZONE;

-- ------------------------------------------------------------
-- 2. payments: one row per Stripe payment, with receipt details
-- ------------------------------------------------------------
ALTER TABLE payments
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS card_brand VARCHAR(20),
  ADD COLUMN IF NOT EXISTS card_last4 VARCHAR(4),
  ADD COLUMN IF NOT EXISTS receipt_sent_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS receipt_channels TEXT[] DEFAULT '{}';

-- The webhook and the thank-you page can race for the same payment. Whichever
-- inserts second hits this index and stops, so it is counted once.
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_stripe_payment_id_unique
  ON payments(stripe_payment_id)
  WHERE stripe_payment_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_invoice ON payments(invoice_id);

-- ------------------------------------------------------------
-- 3. customers / recurring_jobs: card on file
-- ------------------------------------------------------------
ALTER TABLE customers
  ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS stripe_payment_method_id VARCHAR(255),
  ADD COLUMN IF NOT EXISTS card_brand VARCHAR(20),
  ADD COLUMN IF NOT EXISTS card_last4 VARCHAR(4),
  ADD COLUMN IF NOT EXISTS card_exp_month INTEGER,
  ADD COLUMN IF NOT EXISTS card_exp_year INTEGER,
  ADD COLUMN IF NOT EXISTS card_on_file_at TIMESTAMP WITH TIME ZONE;

ALTER TABLE recurring_jobs
  ADD COLUMN IF NOT EXISTS auto_charge BOOLEAN DEFAULT false;

-- ------------------------------------------------------------
-- 4. review_requests: the queue the review-requests cron reads
-- ------------------------------------------------------------
ALTER TABLE review_requests
  ADD COLUMN IF NOT EXISTS customer_name TEXT,
  ADD COLUMN IF NOT EXISTS customer_phone TEXT,
  ADD COLUMN IF NOT EXISTS customer_email TEXT,
  ADD COLUMN IF NOT EXISTS review_link TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'pending',
  ADD COLUMN IF NOT EXISTS channel TEXT DEFAULT 'sms',
  ADD COLUMN IF NOT EXISTS clicked_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS tracking_token TEXT,
  ADD COLUMN IF NOT EXISTS review_platform VARCHAR(50) DEFAULT 'google',
  ADD COLUMN IF NOT EXISTS invoice_id UUID REFERENCES invoices(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS scheduled_for TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS trigger VARCHAR(30) DEFAULT 'manual',
  ADD COLUMN IF NOT EXISTS error TEXT;

ALTER TABLE review_requests DROP CONSTRAINT IF EXISTS review_requests_status_check;
ALTER TABLE review_requests ADD CONSTRAINT review_requests_status_check
  CHECK (status IN ('pending', 'sent', 'clicked', 'reviewed', 'skipped', 'failed'));

CREATE UNIQUE INDEX IF NOT EXISTS idx_review_requests_token_unique
  ON review_requests(tracking_token) WHERE tracking_token IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_review_requests_company ON review_requests(company_id);
CREATE INDEX IF NOT EXISTS idx_review_requests_due
  ON review_requests(scheduled_for) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS idx_review_requests_invoice ON review_requests(invoice_id);

-- ------------------------------------------------------------
-- 5. Smaller gaps: safety reports, sign-out-everywhere, site leads, demo chat
-- ------------------------------------------------------------
ALTER TABLE incidents
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS active_session_id VARCHAR(255);
ALTER TABLE website_leads
  ADD COLUMN IF NOT EXISTS service_requested TEXT;

CREATE TABLE IF NOT EXISTS chatbot_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  date DATE NOT NULL,
  time VARCHAR(20) NOT NULL,
  customer_name VARCHAR(255) NOT NULL,
  customer_phone VARCHAR(50) NOT NULL,
  service VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
  source VARCHAR(50) NOT NULL DEFAULT 'chatbot',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_chatbot_bookings_date ON chatbot_bookings (date, status);
-- Service role only: the Netlify function writes it. No policy on purpose.
ALTER TABLE chatbot_bookings ENABLE ROW LEVEL SECURITY;

-- ------------------------------------------------------------
-- 6. Company access rules that never landed
--    (002 used CREATE POLICY IF NOT EXISTS, which Postgres does not support,
--    so production kept row security on with no rule: every read came back
--    empty and every write was refused.)
-- ------------------------------------------------------------
DO $$
DECLARE
  tbl TEXT;
BEGIN
  -- Rows that carry company_id themselves
  FOREACH tbl IN ARRAY ARRAY['payments', 'review_requests'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl) THEN
      EXECUTE format(
        'CREATE POLICY "Company members" ON public.%I FOR ALL TO authenticated
           USING (company_id = (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid()))
           WITH CHECK (company_id = (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid()))', tbl);
    END IF;
  END LOOP;

  -- Rows that belong to a job
  FOREACH tbl IN ARRAY ARRAY['job_notes', 'job_photos', 'job_services'] LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl) THEN
      EXECUTE format(
        'CREATE POLICY "Company members" ON public.%I FOR ALL TO authenticated
           USING (job_id IN (SELECT j.id FROM public.jobs j WHERE j.company_id =
             (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid())))
           WITH CHECK (job_id IN (SELECT j.id FROM public.jobs j WHERE j.company_id =
             (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid())))', tbl);
    END IF;
  END LOOP;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'quote_items') THEN
    CREATE POLICY "Company members" ON public.quote_items FOR ALL TO authenticated
      USING (quote_id IN (SELECT q.id FROM public.quotes q WHERE q.company_id =
        (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid())))
      WITH CHECK (quote_id IN (SELECT q.id FROM public.quotes q WHERE q.company_id =
        (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid())));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'breaks') THEN
    CREATE POLICY "Company members" ON public.breaks FOR ALL TO authenticated
      USING (time_entry_id IN (SELECT t.id FROM public.time_entries t WHERE t.company_id =
        (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid())))
      WITH CHECK (time_entry_id IN (SELECT t.id FROM public.time_entries t WHERE t.company_id =
        (SELECT u.company_id FROM public.users u WHERE u.id = auth.uid())));
  END IF;
END $$;

-- ------------------------------------------------------------
-- 7. Server-only tables and quotes: drop broad rules
--    Customer links and the portal go through our own API, which checks the
--    link or session and uses the service role. No browser code reads these
--    tables directly, so they need no public rule.
-- ------------------------------------------------------------
DROP POLICY IF EXISTS "Allow public read access to sent quotes" ON quotes;
DROP POLICY IF EXISTS "customer_sessions_service_access" ON customer_sessions;
DROP POLICY IF EXISTS "reschedule_requests_service_access" ON reschedule_requests;
DROP POLICY IF EXISTS "portal_messages_service_access" ON portal_messages;
DROP POLICY IF EXISTS "portal_documents_service_access" ON portal_documents;
