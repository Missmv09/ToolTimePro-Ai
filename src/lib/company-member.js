import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authenticateRequest } from '@/lib/server-auth';

/**
 * The signed-in user and the company they belong to, for routes that use the
 * service role and so must do their own company check.
 *
 * Returns { user, companyId, company, supabase } or { error: NextResponse }.
 * Pass the company id the caller asked for, if any: another company's id is a
 * 403, never a silent switch.
 *
 * @param {Request} request
 * @param {string | null | undefined} [requestedCompanyId]
 */
export async function requireCompanyMember(request, requestedCompanyId = null) {
  const { user, error } = await authenticateRequest(request);
  if (error) return { error };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return { error: NextResponse.json({ error: 'Server config error' }, { status: 500 }) };
  }
  const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

  const { data: member } = await supabase
    .from('users')
    .select('company_id, company:companies(name, email)')
    .eq('id', user.id)
    .single();

  if (!member?.company_id) {
    return { error: NextResponse.json({ error: 'No company found for this account' }, { status: 403 }) };
  }
  if (requestedCompanyId && requestedCompanyId !== member.company_id) {
    return { error: NextResponse.json({ error: 'Not allowed for this company' }, { status: 403 }) };
  }

  const company = Array.isArray(member.company) ? member.company[0] : member.company;
  return { user, companyId: member.company_id, company: company || null, supabase };
}
