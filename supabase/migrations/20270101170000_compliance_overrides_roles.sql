-- company_compliance_overrides: match the database rules to the screen.
-- Safe to run more than once.
--
-- The "Review & Verify Law Updates" screen is for owners and admins
-- (src/lib/compliance-access.ts), and the table holds figures an owner has
-- verified. Everyone in the company can read them; owners and admins add and
-- change them. Nothing in the app deletes a row, so there is no delete policy.
--
-- Uses public.current_user_company_id() and public.rls_is_owner_or_admin(),
-- like the other compliance tables (20261231020000).

ALTER TABLE public.company_compliance_overrides ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Company compliance overrides are company-scoped" ON public.company_compliance_overrides;
DROP POLICY IF EXISTS "company_compliance_overrides_select" ON public.company_compliance_overrides;
DROP POLICY IF EXISTS "company_compliance_overrides_insert_admins" ON public.company_compliance_overrides;
DROP POLICY IF EXISTS "company_compliance_overrides_update_admins" ON public.company_compliance_overrides;

CREATE POLICY "company_compliance_overrides_select" ON public.company_compliance_overrides
  FOR SELECT TO authenticated
  USING (company_id = public.current_user_company_id());

CREATE POLICY "company_compliance_overrides_insert_admins" ON public.company_compliance_overrides
  FOR INSERT TO authenticated
  WITH CHECK (
    company_id = public.current_user_company_id()
    AND public.rls_is_owner_or_admin()
  );

CREATE POLICY "company_compliance_overrides_update_admins" ON public.company_compliance_overrides
  FOR UPDATE TO authenticated
  USING (
    company_id = public.current_user_company_id()
    AND public.rls_is_owner_or_admin()
  )
  WITH CHECK (
    company_id = public.current_user_company_id()
  );
