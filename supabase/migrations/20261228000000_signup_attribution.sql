-- How each new account arrived, so signups can be counted by source.
--
-- Until now only growth_leads carried attribution. A visitor who clicked
-- "Start free trial" without filling in a form never became a lead, so their
-- signup had no source and the growth snapshot could only report a total.
--
-- companies.signup_attribution: first touch, written once at signup
--   (src/lib/signup-attribution.ts). NULL means "not recorded", e.g. accounts
--   created before this migration or by checkout auto-provisioning.
-- growth_metrics_daily.signups_by_source: that day's signups, by
--   signup_attribution->>'source'.

ALTER TABLE public.companies
  ADD COLUMN IF NOT EXISTS signup_attribution jsonb;

ALTER TABLE public.growth_metrics_daily
  ADD COLUMN IF NOT EXISTS signups_by_source jsonb NOT NULL DEFAULT '{}'::jsonb;
