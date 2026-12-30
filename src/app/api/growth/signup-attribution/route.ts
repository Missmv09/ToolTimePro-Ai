import { NextRequest, NextResponse } from 'next/server';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { authenticateRequest } from '@/lib/server-auth';
import { cleanSignupAttribution } from '@/lib/signup-attribution';

export const dynamic = 'force-dynamic';

/**
 * Record how a signed-in owner's account arrived, once.
 *
 * /api/signup saves this for email signups. Google sign-in creates the company
 * in the browser after the redirect (auth/callback), so the browser sends the
 * snapshot it took on the signup page here instead.
 *
 * Write-once: only an empty signup_attribution is filled, so a later visit from
 * an ad or another page can never rewrite where the account first came from.
 * Owners only, so a worker's phone logging in for the first time does not
 * count as the company's source.
 */

let supabaseInstance: SupabaseClient | null = null;

function getSupabase(): SupabaseClient | null {
  if (supabaseInstance) return supabaseInstance;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  supabaseInstance = createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  return supabaseInstance;
}

/** Accounts older than this are not "just signed up"; leave them alone. */
const MAX_ACCOUNT_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export async function POST(request: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { user, error: authResponse } = await authenticateRequest(request);
  if (!user?.id) {
    return authResponse || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const supabase = getSupabase();
  if (!supabase) {
    return NextResponse.json({ error: 'Server config error' }, { status: 503 });
  }

  const now = new Date();
  const attribution = cleanSignupAttribution(body.attribution, now.toISOString());
  // Nothing useful to store. Answer 200 so the browser drops its snapshot.
  if (!attribution) return NextResponse.json({ ok: true, saved: false });

  const { data: profile, error: profileError } = await supabase
    .from('users')
    .select('company_id, role')
    .eq('id', user.id)
    .maybeSingle();

  if (profileError) {
    console.error('[Signup Attribution] Profile read failed:', profileError.message);
    return NextResponse.json({ error: 'Could not save' }, { status: 500 });
  }
  if (!profile?.company_id || profile.role !== 'owner') {
    return NextResponse.json({ ok: true, saved: false });
  }

  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, created_at, signup_attribution')
    .eq('id', profile.company_id)
    .maybeSingle();

  if (companyError) {
    console.error('[Signup Attribution] Company read failed:', companyError.message);
    return NextResponse.json({ error: 'Could not save' }, { status: 500 });
  }
  if (!company || company.signup_attribution) {
    return NextResponse.json({ ok: true, saved: false });
  }
  const createdAt = company.created_at ? Date.parse(company.created_at) : NaN;
  if (!Number.isFinite(createdAt) || now.getTime() - createdAt > MAX_ACCOUNT_AGE_MS) {
    return NextResponse.json({ ok: true, saved: false });
  }

  const { error: updateError } = await supabase
    .from('companies')
    .update({ signup_attribution: attribution })
    .eq('id', company.id)
    .is('signup_attribution', null);

  if (updateError) {
    console.error('[Signup Attribution] Update failed:', updateError.message);
    return NextResponse.json({ error: 'Could not save' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, saved: true });
}
