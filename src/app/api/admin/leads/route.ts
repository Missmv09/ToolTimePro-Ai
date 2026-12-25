import { NextResponse } from 'next/server';
import { verifyPlatformAdmin, getAdminClient } from '@/lib/platform-admin';
import { buildWebsiteLeads } from '@/lib/website-leads';

export const dynamic = 'force-dynamic';

/**
 * People who left their details on Task Iguana's own website.
 *
 * Read-only and platform-admin only. growth_leads is closed to every signed-in
 * user by RLS (migration 048), so this route is the one way to read it.
 */
export async function GET(request: Request) {
  const admin = await verifyPlatformAdmin(request);
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  const supabase = getAdminClient();
  const [current, old] = await Promise.all([
    supabase
      .from('growth_leads')
      .select(
        'id, name, email, company_name, trade, source, source_detail, landing_page, referrer, utm_source, utm_campaign, gclid, gbraid, wbraid, marketing_consent, unsubscribed_at, converted_company_id, metadata, first_seen_at, last_seen_at, created_at'
      )
      .order('last_seen_at', { ascending: false })
      .limit(200),
    // Demo requests saved before the demo form was fixed. They belong to no
    // company, so no contractor's dashboard has ever shown them. The filter on
    // message keeps out contractors' own leads that lost their company.
    supabase
      .from('leads')
      .select('id, name, email, phone, service_requested, created_at')
      .is('company_id', null)
      .like('message', 'Demo interest:%')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);

  if (current.error || old.error) {
    console.error('[Admin Leads] Read failed:', (current.error || old.error)?.message);
    return NextResponse.json({ error: 'Could not load the leads' }, { status: 500 });
  }

  return NextResponse.json({ leads: buildWebsiteLeads(current.data ?? [], old.data ?? []) });
}
