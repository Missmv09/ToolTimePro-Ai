/**
 * Classification guardrail scan: flags 1099 contractors who look like
 * employees (no W-9, no contract, expired insurance, overdue review, 40+ hour
 * weeks). One implementation for the "Run Full Scan" button (via
 * /api/workforce?action=scan) and the weekly compliance cron.
 *
 * Runs with the service role. Every query's `{ error }` is checked: a failed
 * read must not look like "no issues", and a failed insert must not be counted.
 * Duplicate open rows are prevented by the partial unique index
 * classification_guardrails_open_unique (migration 20261231020000); a 23505
 * from a concurrent scan is a duplicate, not a failure.
 */

import type { SupabaseClient } from '@supabase/supabase-js';
import { GUARDRAIL_RULES } from '@/types/workforce';
import { getStateRules } from '@/lib/state-compliance';

type Rule = (typeof GUARDRAIL_RULES)[keyof typeof GUARDRAIL_RULES];

export interface ScanProfile {
  user_id: string;
  classification: string;
  w9_received?: boolean | null;
  contract_start_date?: string | null;
  insurance_expiry?: string | null;
  next_review_date?: string | null;
  user?: { full_name?: string | null } | { full_name?: string | null }[] | null;
}

export interface ScanTimeEntry {
  user_id: string;
  clock_in: string;
  clock_out: string | null;
  break_minutes?: number | null;
}

export const LOOKBACK_DAYS = 28;

/** Average weekly hours over the 4-week lookback window. */
export function averageWeeklyHours(entries: ScanTimeEntry[]): number {
  let total = 0;
  for (const e of entries) {
    if (!e.clock_out) continue;
    const hours =
      (new Date(e.clock_out).getTime() - new Date(e.clock_in).getTime()) / 3_600_000 -
      (e.break_minutes || 0) / 60;
    total += Math.max(0, hours);
  }
  return total / (LOOKBACK_DAYS / 7);
}

/** Which rules apply to one contractor. Pure. */
export function detectGuardrailIssues(
  profile: ScanProfile,
  entries: ScanTimeEntry[],
  companyState: string | null | undefined,
  now: Date = new Date()
): Rule[] {
  if (profile.classification !== '1099_contractor') return [];
  const issues: Rule[] = [];
  const stateRules = companyState ? getStateRules(companyState) : null;

  if (!profile.w9_received) issues.push(GUARDRAIL_RULES.NO_W9);
  // Required in some states, recommended everywhere: only skip when the
  // company's state is known and says it is not required.
  if (!profile.contract_start_date && stateRules?.contractor.writtenContractRequired !== false) {
    issues.push(GUARDRAIL_RULES.NO_CONTRACT);
  }
  if (profile.insurance_expiry && new Date(profile.insurance_expiry) < now) {
    issues.push(GUARDRAIL_RULES.INSURANCE_EXPIRED);
  }
  if (profile.next_review_date && new Date(profile.next_review_date) <= now) {
    issues.push(GUARDRAIL_RULES.REVIEW_OVERDUE);
  }
  if (entries.length > 0 && averageWeeklyHours(entries) >= 40) {
    issues.push(GUARDRAIL_RULES.EXCESSIVE_HOURS);
  }
  return issues;
}

function nameOf(profile: ScanProfile): string {
  const u = Array.isArray(profile.user) ? profile.user[0] : profile.user;
  return u?.full_name || 'Unknown Worker';
}

export interface ScanResult {
  scanned: number;
  newIssues: number;
}

/**
 * Scan one company and insert new open guardrails. Throws on any failed
 * query or insert so callers report it instead of "0 new issues".
 */
export async function scanCompanyGuardrails(
  supabase: SupabaseClient,
  companyId: string,
  companyState: string | null | undefined,
  now: Date = new Date()
): Promise<ScanResult> {
  const { data: profiles, error: profilesError } = await supabase
    .from('worker_profiles')
    .select('user_id, classification, w9_received, contract_start_date, insurance_expiry, next_review_date, user:users!worker_profiles_user_id_fkey(full_name)')
    .eq('company_id', companyId)
    .eq('classification', '1099_contractor');
  if (profilesError) throw new Error(`worker_profiles: ${profilesError.message}`);

  const contractors = (profiles || []) as ScanProfile[];
  if (contractors.length === 0) return { scanned: 0, newIssues: 0 };

  const since = new Date(now.getTime() - LOOKBACK_DAYS * 86_400_000).toISOString();
  const { data: entries, error: entriesError } = await supabase
    .from('time_entries')
    .select('user_id, clock_in, clock_out, break_minutes')
    .eq('company_id', companyId)
    .in('user_id', contractors.map((c) => c.user_id))
    .gte('clock_in', since)
    .not('clock_out', 'is', null);
  if (entriesError) throw new Error(`time_entries: ${entriesError.message}`);

  const { data: open, error: openError } = await supabase
    .from('classification_guardrails')
    .select('worker_id, rule_code')
    .eq('company_id', companyId)
    .eq('resolved', false);
  if (openError) throw new Error(`classification_guardrails: ${openError.message}`);

  const existing = new Set(
    ((open || []) as { worker_id: string; rule_code: string }[]).map((g) => `${g.worker_id}:${g.rule_code}`)
  );
  const byWorker = new Map<string, ScanTimeEntry[]>();
  for (const e of (entries || []) as ScanTimeEntry[]) {
    const list = byWorker.get(e.user_id) || [];
    list.push(e);
    byWorker.set(e.user_id, list);
  }

  let newIssues = 0;
  for (const profile of contractors) {
    const issues = detectGuardrailIssues(profile, byWorker.get(profile.user_id) || [], companyState, now);
    for (const rule of issues) {
      const key = `${profile.user_id}:${rule.code}`;
      if (existing.has(key)) continue;
      const { error } = await supabase.from('classification_guardrails').insert({
        company_id: companyId,
        worker_id: profile.user_id,
        worker_name: nameOf(profile),
        rule_code: rule.code,
        rule_name: rule.name,
        severity: rule.severity,
        description: rule.description,
        recommendation: rule.recommendation,
      });
      existing.add(key);
      if (error) {
        if (error.code === '23505') continue; // another scan inserted it first
        throw new Error(`classification_guardrails insert: ${error.message}`);
      }
      newIssues++;
    }
  }

  return { scanned: contractors.length, newIssues };
}
