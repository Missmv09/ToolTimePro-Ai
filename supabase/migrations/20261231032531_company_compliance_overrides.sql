-- Same statements as 20261231000000_company_compliance_overrides.sql, which was applied to
-- production by hand on Dec 31 and recorded there under this version.
-- `supabase db push` refuses to run while production lists a version that has
-- no local file, so the file has to exist here too. Idempotent.

-- Assisted compliance updates: per-company, owner-verified overrides of state
-- labor rules. When a state's rules go stale, the owner re-verifies the key
-- fields against the official source; the confirmed values land here and the
-- app treats them as the effective rules for that company.
--
-- Scoped per company (not platform-wide) so one business verifying its state
-- never silently changes the rules another business relies on, and standard
-- company RLS applies.

CREATE TABLE IF NOT EXISTS company_compliance_overrides (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  state_code TEXT NOT NULL,
  -- Map of reviewable field path (e.g. "wage.minimumWage") -> verified value.
  overrides JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  verified_by UUID REFERENCES users(id),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (company_id, state_code)
);

ALTER TABLE company_compliance_overrides ENABLE ROW LEVEL SECURITY;

-- Company-scoped: a user only sees and writes their own company's overrides.
-- Both USING (read/update/delete) and WITH CHECK (insert/update) are set so a
-- row can never be created or moved to another company_id. The service role
-- bypasses RLS entirely, so no "service access" policy is added.
DROP POLICY IF EXISTS "Company compliance overrides are company-scoped" ON company_compliance_overrides;
CREATE POLICY "Company compliance overrides are company-scoped"
  ON company_compliance_overrides
  FOR ALL
  USING (company_id = (SELECT company_id FROM users WHERE id = auth.uid()))
  WITH CHECK (company_id = (SELECT company_id FROM users WHERE id = auth.uid()));

CREATE INDEX IF NOT EXISTS idx_company_compliance_overrides_company
  ON company_compliance_overrides (company_id);
