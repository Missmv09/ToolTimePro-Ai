-- Login security. Safe to run more than once.
--
-- Account status and the text code are checked in the database as well as in
-- the app, and account fields are managed by the server.

-- Text codes: which phone a code went to, and how often it was guessed.
ALTER TABLE public.two_fa_codes ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.two_fa_codes ADD COLUMN IF NOT EXISTS attempts INTEGER NOT NULL DEFAULT 0;

-- Sessions that have passed the text code. Server only.
CREATE TABLE IF NOT EXISTS public.two_fa_sessions (
  session_id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_two_fa_sessions_user ON public.two_fa_sessions(user_id);
ALTER TABLE public.two_fa_sessions ENABLE ROW LEVEL SECURITY;

-- May the signed-in account see its data right now?
CREATE OR REPLACE FUNCTION public.session_allowed()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE((
    SELECT u.is_active IS NOT FALSE
       AND (u.two_fa_enabled IS NOT TRUE OR EXISTS (
             SELECT 1 FROM public.two_fa_sessions s
             WHERE s.user_id = u.id
               AND s.session_id = (auth.jwt() ->> 'session_id')))
    FROM public.users u
    WHERE u.id = auth.uid()
  ), FALSE);
$$;

CREATE OR REPLACE FUNCTION public.current_user_company_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT u.company_id FROM public.users u
  WHERE u.id = auth.uid() AND public.session_allowed();
$$;

CREATE OR REPLACE FUNCTION public.get_my_company_id()
RETURNS UUID
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT public.current_user_company_id();
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_owner()
RETURNS BOOLEAN
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users u
    WHERE u.id = auth.uid() AND u.role IN ('admin', 'owner')
  ) AND public.session_allowed();
$$;

-- Most policies look the company up through `users`, so hiding the caller's
-- own row closes them too. Production and sandbox named this policy apart.
DROP POLICY IF EXISTS "Users can read own row" ON public.users;
DROP POLICY IF EXISTS "Users can read own profile" ON public.users;
CREATE POLICY "Users can read own row" ON public.users
  FOR SELECT USING (id = auth.uid() AND public.session_allowed());

DROP POLICY IF EXISTS "Users can insert own profile" ON public.users;

-- Fields that decide who someone is. `current_user` is the browser's role only
-- when the browser made the change; the server's service role passes through.
CREATE OR REPLACE FUNCTION public.protect_account_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  caller_role TEXT;
BEGIN
  IF current_user NOT IN ('authenticated', 'anon') THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.company_id IS DISTINCT FROM OLD.company_id
     OR NEW.two_fa_enabled IS DISTINCT FROM OLD.two_fa_enabled
     OR NEW.two_fa_phone IS DISTINCT FROM OLD.two_fa_phone THEN
    RAISE EXCEPTION 'This change is not allowed' USING ERRCODE = '42501';
  END IF;

  SELECT u.role INTO caller_role FROM public.users u WHERE u.id = auth.uid();
  IF caller_role IS DISTINCT FROM 'owner' THEN
    IF NEW.role = 'owner' AND OLD.role IS DISTINCT FROM 'owner' THEN
      RAISE EXCEPTION 'Only an owner can make someone an owner' USING ERRCODE = '42501';
    END IF;
    IF OLD.id = auth.uid()
       AND (NEW.role IS DISTINCT FROM OLD.role
         OR NEW.is_active IS DISTINCT FROM OLD.is_active
         OR NEW.hourly_rate IS DISTINCT FROM OLD.hourly_rate
         OR NEW.admin_permissions IS DISTINCT FROM OLD.admin_permissions) THEN
      RAISE EXCEPTION 'You cannot change your own role, pay or permissions' USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS protect_account_fields ON public.users;
CREATE TRIGGER protect_account_fields
  BEFORE UPDATE ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.protect_account_fields();

-- In the database so that every screen that flips is_active gets it: the team
-- page, its edit form, and suspend/reactivate in the admin area.
CREATE OR REPLACE FUNCTION public.sync_account_access()
RETURNS TRIGGER
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.is_active IS FALSE THEN
    UPDATE auth.users SET banned_until = now() + INTERVAL '100 years' WHERE id = NEW.id;
    DELETE FROM auth.sessions WHERE user_id = NEW.id;
  ELSE
    UPDATE auth.users SET banned_until = NULL WHERE id = NEW.id;
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS sync_account_access ON public.users;
CREATE TRIGGER sync_account_access
  AFTER UPDATE OF is_active ON public.users
  FOR EACH ROW WHEN (NEW.is_active IS DISTINCT FROM OLD.is_active)
  EXECUTE FUNCTION public.sync_account_access();

-- Google sign-in calls this as the new user; signup calls it as the server.
-- Nobody signed out needs it, and nobody may set up someone else's account.
CREATE OR REPLACE FUNCTION public.handle_new_signup(
  p_user_id UUID, p_email TEXT, p_full_name TEXT, p_company_name TEXT
)
RETURNS JSON
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_company_id UUID;
BEGIN
  IF auth.role() = 'authenticated' AND p_user_id IS DISTINCT FROM auth.uid() THEN
    RAISE EXCEPTION 'This change is not allowed' USING ERRCODE = '42501';
  END IF;

  INSERT INTO companies (
    name, email, plan, trial_starts_at, trial_ends_at,
    subscription_status, onboarding_completed
  )
  VALUES (
    p_company_name, p_email, 'pro', NOW(), NOW() + INTERVAL '14 days',
    'trialing', false
  )
  RETURNING id INTO v_company_id;

  INSERT INTO users (id, email, full_name, company_id, role)
  VALUES (p_user_id, p_email, p_full_name, v_company_id, 'owner');

  RETURN json_build_object('company_id', v_company_id, 'user_id', p_user_id);
END;
$$;

-- Functions are open to everyone by default, so revoking from anon alone, as
-- earlier migrations did, changed nothing.
REVOKE EXECUTE ON FUNCTION public.handle_new_signup(UUID, TEXT, TEXT, TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.handle_new_signup(UUID, TEXT, TEXT, TEXT) TO authenticated, service_role;
REVOKE EXECUTE ON FUNCTION public.protect_account_fields() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_account_access() FROM PUBLIC, anon, authenticated;
