-- Clickwrap record for the Compliance Features Terms (src/lib/compliance-terms.ts).
--
-- One row per person per terms version they accepted. The server writes rows
-- with the service role (src/app/api/compliance/terms/route.js), so it can
-- stamp the time, IP address and browser itself rather than trusting the
-- client. Rows are never updated or deleted by the app: they are the evidence
-- that a named person agreed to a specific version.
--
-- Safe to run more than once.

CREATE TABLE IF NOT EXISTS public.compliance_terms_acceptances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES public.companies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  terms_version TEXT NOT NULL,
  accepted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  user_role TEXT,
  ip_address TEXT,
  user_agent TEXT,
  CONSTRAINT compliance_terms_acceptances_user_version_key UNIQUE (user_id, terms_version)
);

CREATE INDEX IF NOT EXISTS idx_compliance_terms_acceptances_company
  ON public.compliance_terms_acceptances (company_id, accepted_at DESC);

ALTER TABLE public.compliance_terms_acceptances ENABLE ROW LEVEL SECURITY;

-- People can see their own acceptances, and owners/admins can see their
-- company's (rls_is_owner_or_admin() comes from 20261231020000). No insert,
-- update or delete policy: only the server writes, and nobody edits history.
DROP POLICY IF EXISTS "compliance_terms_acceptances_select" ON public.compliance_terms_acceptances;
CREATE POLICY "compliance_terms_acceptances_select" ON public.compliance_terms_acceptances
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR (
      company_id = public.current_user_company_id()
      AND public.rls_is_owner_or_admin()
    )
  );
