-- Same statements as 20261231010000_shift_compliance_detection.sql, which was applied to
-- production by hand on Dec 31 and recorded there under this version.
-- `supabase db push` refuses to run while production lists a version that has
-- no local file, so the file has to exist here too. Idempotent.

-- Shift compliance detection (meal / rest / overtime alerts).
--
-- Clock-out now goes through POST /api/timeclock/clock-out, which runs
-- src/lib/shift-compliance.ts server-side and writes compliance_alerts with the
-- service role. A scheduled sweep (shift-compliance-cron) re-runs detection for
-- any closed entry without a marker and flags shifts left open too long.
--
-- Idempotent: safe to run more than once, on production and on the sandbox.

-- 1. Detection marker + recorded meal waivers on time_entries.
ALTER TABLE public.time_entries
  ADD COLUMN IF NOT EXISTS compliance_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS first_meal_waived boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS second_meal_waived boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.time_entries.compliance_checked_at IS
  'When meal/rest/overtime detection last completed for this entry; NULL = not yet run (the sweep picks it up).';
COMMENT ON COLUMN public.time_entries.first_meal_waived IS
  'A mutual-consent waiver of the first meal period was recorded for this shift (CA: valid only for workdays of 6h or less).';
COMMENT ON COLUMN public.time_entries.second_meal_waived IS
  'A mutual-consent waiver of the second meal period was recorded (CA: valid only for workdays of 12h or less when the first meal was not waived).';

-- The sweep looks for closed entries that were never checked.
CREATE INDEX IF NOT EXISTS idx_time_entries_compliance_unchecked
  ON public.time_entries (clock_out)
  WHERE compliance_checked_at IS NULL AND clock_out IS NOT NULL;

-- Shifts still open (sweep flags ones open more than 16h; clock page finds the open entry).
CREATE INDEX IF NOT EXISTS idx_time_entries_open
  ON public.time_entries (user_id, clock_in)
  WHERE clock_out IS NULL;

-- 2. compliance_alerts: production and the sandbox drifted (production has
--    title/description/hours_worked, the sandbox has message). Give both every
--    column; the server writes all of them.
ALTER TABLE public.compliance_alerts
  ADD COLUMN IF NOT EXISTS title varchar(255),
  ADD COLUMN IF NOT EXISTS description text,
  ADD COLUMN IF NOT EXISTS message text,
  ADD COLUMN IF NOT EXISTS hours_worked numeric,
  ADD COLUMN IF NOT EXISTS premium_hours numeric NOT NULL DEFAULT 0;

COMMENT ON COLUMN public.compliance_alerts.premium_hours IS
  'Premium hours of pay this alert accounts for (CA Labor Code 226.7: at most one meal and one rest premium per workday).';

-- 3. One alert of each type per time entry, so a retried clock-out or a sweep
--    re-run cannot duplicate alerts. (Production had 0 duplicate groups when
--    this was written; the index creation fails loudly if that ever changes.)
CREATE UNIQUE INDEX IF NOT EXISTS compliance_alerts_entry_type_key
  ON public.compliance_alerts (time_entry_id, alert_type);
