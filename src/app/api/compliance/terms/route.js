import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authenticateRequest } from '@/lib/server-auth';
import { COMPLIANCE_ROLES } from '@/lib/compliance-access';
import { COMPLIANCE_TERMS_VERSION } from '@/lib/compliance-terms';

export const dynamic = 'force-dynamic';

/**
 * Compliance Features Terms acceptance (clickwrap).
 *
 * GET  -> { version, accepted, acceptedAt } for the signed-in user.
 * POST { version, agreed: true } -> records acceptance of the CURRENT version.
 *
 * Rows are written with the service role so the server, not the browser,
 * stamps the time, IP address and user agent. Only owners and admins can
 * accept, because only they can open compliance screens.
 */

function getAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}

function clientIp(request) {
  const h = request.headers;
  const forwarded = h.get('x-nf-client-connection-ip') || h.get('x-forwarded-for') || h.get('x-real-ip') || '';
  return forwarded.split(',')[0].trim().slice(0, 64) || null;
}

async function loadCaller(supabase, userId) {
  return supabase.from('users').select('company_id, role').eq('id', userId).maybeSingle();
}

export async function GET(request) {
  const auth = await authenticateRequest(request);
  if (auth.error) return auth.error;
  const { user } = auth;

  const supabase = getAdmin();
  if (!supabase) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

  const { data, error } = await supabase
    .from('compliance_terms_acceptances')
    .select('accepted_at')
    .eq('user_id', user.id)
    .eq('terms_version', COMPLIANCE_TERMS_VERSION)
    .maybeSingle();

  if (error) {
    console.error('[compliance-terms] lookup failed:', error.message);
    return NextResponse.json({ error: 'Could not check terms acceptance' }, { status: 500 });
  }

  return NextResponse.json({
    version: COMPLIANCE_TERMS_VERSION,
    accepted: Boolean(data),
    acceptedAt: data?.accepted_at ?? null,
  });
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const auth = await authenticateRequest(request, body?.access_token);
  if (auth.error) return auth.error;
  const { user } = auth;

  // The checkbox must have been ticked, and for the version on screen. A page
  // left open across a terms change must not accept text the person never saw.
  if (body?.agreed !== true) {
    return NextResponse.json({ error: 'You must agree to the terms' }, { status: 400 });
  }
  if (body?.version !== COMPLIANCE_TERMS_VERSION) {
    return NextResponse.json(
      { error: 'These terms have been updated. Reload the page to read the current version.', version: COMPLIANCE_TERMS_VERSION },
      { status: 409 }
    );
  }

  const supabase = getAdmin();
  if (!supabase) return NextResponse.json({ error: 'Server config error' }, { status: 500 });

  const { data: caller, error: callerError } = await loadCaller(supabase, user.id);
  if (callerError) {
    console.error('[compliance-terms] user lookup failed:', callerError.message);
    return NextResponse.json({ error: 'Could not record acceptance' }, { status: 500 });
  }
  if (!caller?.company_id || !COMPLIANCE_ROLES.includes(caller.role)) {
    return NextResponse.json({ error: 'Only an owner or admin can accept these terms' }, { status: 403 });
  }

  const { error: insertError } = await supabase.from('compliance_terms_acceptances').insert({
    company_id: caller.company_id,
    user_id: user.id,
    terms_version: COMPLIANCE_TERMS_VERSION,
    user_role: caller.role,
    ip_address: clientIp(request),
    user_agent: (request.headers.get('user-agent') || '').slice(0, 500) || null,
  });

  // 23505: already accepted this version (double click, second tab). The
  // first record stands; that is the outcome the caller wanted.
  if (insertError && insertError.code !== '23505') {
    console.error('[compliance-terms] insert failed:', insertError.message);
    return NextResponse.json({ error: 'Could not record acceptance' }, { status: 500 });
  }

  return NextResponse.json({ version: COMPLIANCE_TERMS_VERSION, accepted: true });
}
