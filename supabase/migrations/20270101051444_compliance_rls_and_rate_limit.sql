-- Same statements as 20261231020000_compliance_rls_and_rate_limit.sql, which was
-- applied to production by hand on Dec 31 (Pacific time) and recorded there
-- under this version. `supabase db push` refuses to run while production lists
-- a version that has no local file, so the file has to exist here too. Idempotent.

-- Compliance data: role-aware row level security, one open guardrail per
-- (worker, rule), and a per-user rate limit for the AI compliance assistant.
-- Safe to run more than once.
--
-- Before: compliance_alerts, time_entries, classification_guardrails and
-- breaks each had one FOR ALL policy scoped only by company, so any signed-in
-- worker could read, rewrite or delete every co-worker's time entries and
-- compliance alerts in their company.
--
-- After:
--   time_entries / breaks
--     workers   SELECT own; INSERT own; UPDATE own only while the entry is
--               still open (clock_out IS NULL). No DELETE.
--     owner, admin, worker_admin
--               SELECT and UPDATE every row in their company (time logs,
--               dispatch board). worker_admin is the "Team Member + Admin"
--               role that already sees Time Logs and Dispatch.
--   compliance_alerts
--     workers   SELECT own.
--     owner, admin
--               SELECT and UPDATE (acknowledge/resolve) in their company.
--     INSERT    none for clients: alerts are written by the server with the
--               service role, which bypasses RLS.
--   classification_guardrails
--     owner, admin
--               SELECT and UPDATE (resolve) in their company. Rows are
--               created by the server scan (src/lib/guardrail-scan.ts).
--     workers   none: these rows are the employer's assessment of the
--               worker's classification risk.
--
-- Company scoping uses public.current_user_company_id(), the helper the other
-- policies use (it also honours public.session_allowed() where that exists).

-- ------------------------------------------------------------------
-- Role helpers. SECURITY DEFINER so a policy can read the caller's own
-- users row without depending on the users table's own policies.
-- ------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rls_is_owner_or_admin()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() AND u.role IN ('owner', 'admin')
  );
$$;

CREATE OR REPLACE FUNCTION public.rls_can_manage_time()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() AND u.role IN ('owner', 'admin', 'worker_admin')
  );
$$;

REVOKE ALL ON FUNCTION public.rls_is_owner_or_admin() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.rls_can_manage_time() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.rls_is_owner_or_admin() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.rls_can_manage_time() TO authenticated, service_role;

-- ------------------------------------------------------------------
-- time_entries
-- ------------------------------------------------------------------
ALTER TABLE public.time_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Time entries belong to company" ON public.time_entries;
DROP POLICY IF EXISTS "time_entries_select" ON public.time_entries;
DROP POLICY IF EXISTS "time_entries_insert_own" ON public.time_entries;
DROP POLICY IF EXISTS "time_entries_update_own_open" ON public.time_entries;
DROP POLICY IF EXISTS "time_entries_update_managers" ON public.time_entries;

CREATE POLICY "time_entries_select" ON public.time_entries
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND (user_id = auth.uid() OR public.rls_can_manage_time())
  );

CREATE POLICY "time_entries_insert_own" ON public.time_entries
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND user_id = auth.uid()
  );

-- USING is checked against the row before the update, WITH CHECK after, so
-- the clock-out update itself (which sets clock_out) is allowed; nothing
-- after it is.
CREATE POLICY "time_entries_update_own_open" ON public.time_entries
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND user_id = auth.uid()
    AND clock_out IS NULL
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND user_id = auth.uid()
  );

CREATE POLICY "time_entries_update_managers" ON public.time_entries
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND public.rls_can_manage_time()
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
  );

-- ------------------------------------------------------------------
-- breaks (scoped through their time entry)
-- ------------------------------------------------------------------
ALTER TABLE public.breaks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company members" ON public.breaks;
DROP POLICY IF EXISTS "Breaks for company time entries" ON public.breaks;
DROP POLICY IF EXISTS "breaks_select" ON public.breaks;
DROP POLICY IF EXISTS "breaks_insert_own_open" ON public.breaks;
DROP POLICY IF EXISTS "breaks_update_own_open" ON public.breaks;
DROP POLICY IF EXISTS "breaks_update_managers" ON public.breaks;

CREATE POLICY "breaks_select" ON public.breaks
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.time_entries t
      WHERE t.id = breaks.time_entry_id
        AND t.company_id = public.current_user_company_id()
        AND (t.user_id = auth.uid() OR public.rls_can_manage_time())
    )
  );

CREATE POLICY "breaks_insert_own_open" ON public.breaks
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.time_entries t
      WHERE t.id = breaks.time_entry_id
        AND t.user_id = auth.uid()
        AND t.company_id = public.current_user_company_id()
        AND t.clock_out IS NULL
    )
  );

CREATE POLICY "breaks_update_own_open" ON public.breaks
  FOR UPDATE TO authenticated
  USING (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.time_entries t
      WHERE t.id = breaks.time_entry_id
        AND t.user_id = auth.uid()
        AND t.company_id = public.current_user_company_id()
        AND t.clock_out IS NULL
    )
  )
  WITH CHECK (
    user_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.time_entries t
      WHERE t.id = breaks.time_entry_id
        AND t.user_id = auth.uid()
        AND t.company_id = public.current_user_company_id()
    )
  );

CREATE POLICY "breaks_update_managers" ON public.breaks
  FOR UPDATE TO authenticated
  USING (
    public.rls_can_manage_time()
    AND EXISTS (
      SELECT 1 FROM public.time_entries t
      WHERE t.id = breaks.time_entry_id
        AND t.company_id = public.current_user_company_id()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.time_entries t
      WHERE t.id = breaks.time_entry_id
        AND t.company_id = public.current_user_company_id()
    )
  );

-- ------------------------------------------------------------------
-- compliance_alerts (written by the server only)
-- ------------------------------------------------------------------
ALTER TABLE public.compliance_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Compliance alerts belong to company" ON public.compliance_alerts;
DROP POLICY IF EXISTS "compliance_alerts_select" ON public.compliance_alerts;
DROP POLICY IF EXISTS "compliance_alerts_update_admins" ON public.compliance_alerts;

CREATE POLICY "compliance_alerts_select" ON public.compliance_alerts
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND (user_id = auth.uid() OR public.rls_is_owner_or_admin())
  );

CREATE POLICY "compliance_alerts_update_admins" ON public.compliance_alerts
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND public.rls_is_owner_or_admin()
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
  );

-- ------------------------------------------------------------------
-- classification_guardrails (created by the server scan)
-- ------------------------------------------------------------------
ALTER TABLE public.classification_guardrails ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "classification_guardrails_company_access" ON public.classification_guardrails;
DROP POLICY IF EXISTS "classification_guardrails_select_admins" ON public.classification_guardrails;
DROP POLICY IF EXISTS "classification_guardrails_update_admins" ON public.classification_guardrails;

CREATE POLICY "classification_guardrails_select_admins" ON public.classification_guardrails
  FOR SELECT TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND public.rls_is_owner_or_admin()
  );

CREATE POLICY "classification_guardrails_update_admins" ON public.classification_guardrails
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND public.rls_is_owner_or_admin()
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
  );

-- One OPEN guardrail per (company, worker, rule). The scan used to dedupe
-- against a list read before it started, so a double-click inserted twice.
-- Close existing duplicates first (keep the oldest open row) so the index
-- can be built.
UPDATE public.classification_guardrails g
SET resolved = TRUE,
    resolved_at = now(),
    resolution_notes = 'Duplicate of an earlier open guardrail; closed by migration 20261231020000.'
WHERE g.resolved IS NOT TRUE
  AND EXISTS (
    SELECT 1 FROM public.classification_guardrails o
    WHERE o.company_id = g.company_id
      AND o.worker_id = g.worker_id
      AND o.rule_code = g.rule_code
      AND o.resolved IS NOT TRUE
      AND (COALESCE(o.detected_at, '-infinity'::timestamptz), o.id)
        < (COALESCE(g.detected_at, '-infinity'::timestamptz), g.id)
  );

CREATE UNIQUE INDEX IF NOT EXISTS classification_guardrails_open_unique
  ON public.classification_guardrails (company_id, worker_id, rule_code)
  WHERE resolved IS NOT TRUE;

-- ------------------------------------------------------------------
-- AI compliance assistant rate limit (netlify/functions/ai-compliance.js).
-- Server only: RLS on with no policies, function executable by service_role.
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_compliance_usage (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  window_start TIMESTAMPTZ NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, window_start)
);
ALTER TABLE public.ai_compliance_usage ENABLE ROW LEVEL SECURITY;

-- Counts this request and says whether the user is still within p_limit
-- requests for the current fixed window of p_window_seconds.
CREATE OR REPLACE FUNCTION public.ai_compliance_rate_check(
  p_user_id UUID,
  p_limit INTEGER,
  p_window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_window TIMESTAMPTZ;
  v_count INTEGER;
BEGIN
  IF p_user_id IS NULL OR p_limit IS NULL OR p_window_seconds IS NULL OR p_window_seconds <= 0 THEN
    RETURN FALSE;
  END IF;

  v_window := to_timestamp(floor(extract(epoch FROM now()) / p_window_seconds) * p_window_seconds);

  INSERT INTO public.ai_compliance_usage AS u (user_id, window_start, request_count)
  VALUES (p_user_id, v_window, 1)
  ON CONFLICT (user_id, window_start)
  DO UPDATE SET request_count = u.request_count + 1
  RETURNING u.request_count INTO v_count;

  DELETE FROM public.ai_compliance_usage
  WHERE user_id = p_user_id AND window_start < v_window - INTERVAL '1 day';

  RETURN v_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.ai_compliance_rate_check(UUID, INTEGER, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.ai_compliance_rate_check(UUID, INTEGER, INTEGER) FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_compliance_rate_check(UUID, INTEGER, INTEGER) TO service_role;
