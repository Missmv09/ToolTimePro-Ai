import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { authenticateRequest } from '@/lib/server-auth';
import { canUseComplianceArea, complianceAccessDenial } from '@/lib/compliance-access';
import { scanCompanyGuardrails } from '@/lib/guardrail-scan';

export const dynamic = 'force-dynamic';

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

type Admin = NonNullable<ReturnType<typeof getSupabaseAdmin>>;

/**
 * The caller's company, if they may use Workforce: an owner or admin at a
 * company entitled to compliance (same rule as the dashboard gate).
 */
async function loadEntitledCaller(supabase: Admin, userId: string) {
  const { data: dbUser, error } = await supabase
    .from('users')
    .select('company_id, role, company:companies(id, plan, addons, is_beta_tester, state)')
    .eq('id', userId)
    .single();
  if (error || !dbUser?.company_id) {
    return { response: NextResponse.json({ error: 'No company found' }, { status: 404 }) };
  }
  const company = (Array.isArray(dbUser.company) ? dbUser.company[0] : dbUser.company) as
    | { id: string; plan: string | null; addons: string[] | null; is_beta_tester: boolean | null; state: string | null }
    | null;
  if (!canUseComplianceArea('workforce', company, dbUser.role)) {
    const denial = complianceAccessDenial('workforce', company, dbUser.role);
    return {
      response: NextResponse.json(
        { error: denial === 'plan' ? 'Your plan does not include compliance tools' : 'Insufficient permissions' },
        { status: 403 }
      ),
    };
  }
  return { companyId: dbUser.company_id as string, companyState: company?.state ?? null };
}

export async function GET(request: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Server config error' }, { status: 500 });
    }

    const { user, error: authError } = await authenticateRequest(request);
    if (authError || !user) {
      return authError || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const caller = await loadEntitledCaller(supabase, user.id);
    if ('response' in caller) return caller.response;

    const companyId = caller.companyId;
    const url = new URL(request.url);
    const action = url.searchParams.get('action');
    if (action === 'stats') {
      const { data: profiles, error: profilesError } = await supabase
        .from('worker_profiles')
        .select('classification, w9_received, insurance_expiry, next_review_date')
        .eq('company_id', companyId);
      if (profilesError) throw profilesError;

      const { data: guardrails, error: guardrailsError } = await supabase
        .from('classification_guardrails')
        .select('severity')
        .eq('company_id', companyId)
        .eq('resolved', false);
      if (guardrailsError) throw guardrailsError;

      const now = new Date();
      const profilesList = (profiles || []) as { classification: string; w9_received: boolean; insurance_expiry: string | null; next_review_date: string | null }[];
      const guardrailsList = (guardrails || []) as { severity: string }[];
      const contractors = profilesList.filter((p: { classification: string }) => p.classification === '1099_contractor');

      return NextResponse.json({
        totalWorkers: profilesList.length,
        w2Count: profilesList.filter((p: { classification: string }) => p.classification === 'w2_employee').length,
        contractorCount: contractors.length,
        activeGuardrails: guardrailsList.length,
        violationCount: guardrailsList.filter((g: { severity: string }) => g.severity === 'violation').length,
        warningCount: guardrailsList.filter((g: { severity: string }) => g.severity === 'warning').length,
        missingW9Count: contractors.filter((c: { w9_received: boolean }) => !c.w9_received).length,
        expiredInsuranceCount: contractors.filter((c: { insurance_expiry: string | null }) =>
          c.insurance_expiry && new Date(c.insurance_expiry) < now
        ).length,
        reviewsDue: profilesList.filter((p: { next_review_date: string | null }) =>
          p.next_review_date && new Date(p.next_review_date) <= now
        ).length,
      });
    }

    if (action === 'scan') {
      const result = await scanCompanyGuardrails(supabase, companyId, caller.companyState);
      return NextResponse.json(result);
    }

    // Default: return all workforce data
    const { data: profiles, error: listError } = await supabase
      .from('worker_profiles')
      .select('*, user:users!worker_profiles_user_id_fkey(id, full_name, email, phone, role, is_active)')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });
    if (listError) throw listError;

    return NextResponse.json({ profiles: profiles || [] });
  } catch (err: unknown) {
    console.error('Workforce API error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Server config error' }, { status: 500 });
    }

    const { user, error: authError } = await authenticateRequest(request);
    if (authError || !user) {
      return authError || NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const caller = await loadEntitledCaller(supabase, user.id);
    if ('response' in caller) return caller.response;
    const dbUser = { company_id: caller.companyId };

    const body = await request.json();
    const { action } = body;

    if (action === 'classify') {
      const { userId, classification, profileData } = body;

      if (!userId || !classification) {
        return NextResponse.json({ error: 'userId and classification required' }, { status: 400 });
      }

      const sixMonthsFromNow = new Date();
      sixMonthsFromNow.setMonth(sixMonthsFromNow.getMonth() + 6);

      const payload = {
        user_id: userId,
        company_id: dbUser.company_id,
        classification,
        classified_by: user.id,
        classified_at: new Date().toISOString(),
        last_review_date: new Date().toISOString(),
        next_review_date: sixMonthsFromNow.toISOString(),
        ...profileData,
      };

      const { data: existing, error: existingError } = await supabase
        .from('worker_profiles')
        .select('id')
        .eq('user_id', userId)
        .eq('company_id', dbUser.company_id)
        .maybeSingle();
      if (existingError) return NextResponse.json({ error: existingError.message }, { status: 500 });

      if (existing) {
        const { error } = await supabase
          .from('worker_profiles')
          .update(payload)
          .eq('id', existing.id);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      } else {
        const { error } = await supabase
          .from('worker_profiles')
          .insert(payload);
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'resolve_guardrail') {
      const { guardrailId, notes } = body;

      const { error } = await supabase
        .from('classification_guardrails')
        .update({
          resolved: true,
          resolved_at: new Date().toISOString(),
          resolved_by: user.id,
          resolution_notes: notes,
        })
        .eq('id', guardrailId)
        .eq('company_id', dbUser.company_id);

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  } catch (err: unknown) {
    console.error('Workforce API error:', err);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
