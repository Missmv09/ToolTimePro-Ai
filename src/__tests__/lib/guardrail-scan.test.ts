/**
 * @jest-environment node
 */
import { detectGuardrailIssues, scanCompanyGuardrails, averageWeeklyHours } from '@/lib/guardrail-scan';

jest.mock('@/lib/state-compliance', () => ({
  getStateRules: jest.fn((code: string) =>
    code === 'TX' ? { contractor: { writtenContractRequired: false } } : code === 'CA' ? { contractor: { writtenContractRequired: true } } : null
  ),
}));

const NOW = new Date('2027-03-01T12:00:00Z');

describe('detectGuardrailIssues', () => {
  const base = { user_id: 'u1', classification: '1099_contractor', w9_received: true, contract_start_date: '2026-01-01' };

  test('W-2 employees are never flagged', () => {
    expect(detectGuardrailIssues({ ...base, classification: 'w2_employee', w9_received: false }, [], 'CA', NOW)).toEqual([]);
  });

  test('missing contract: flagged in CA and when state is unknown, not in TX', () => {
    const p = { ...base, contract_start_date: null };
    const codes = (s: string | null) => detectGuardrailIssues(p, [], s, NOW).map((r) => r.code);
    expect(codes('CA')).toContain('NO_CONTRACT');
    expect(codes(null)).toContain('NO_CONTRACT');
    expect(codes('TX')).not.toContain('NO_CONTRACT');
  });

  test('40+ hour average weeks', () => {
    const entries = Array.from({ length: 20 }, (_, i) => ({
      user_id: 'u1',
      clock_in: new Date(NOW.getTime() - (i + 1) * 86_400_000).toISOString(),
      clock_out: new Date(NOW.getTime() - (i + 1) * 86_400_000 + 9 * 3_600_000).toISOString(),
      break_minutes: 30,
    }));
    expect(averageWeeklyHours(entries)).toBeCloseTo(42.5);
    expect(detectGuardrailIssues(base, entries, 'CA', NOW).map((r) => r.code)).toEqual(['EXCESSIVE_HOURS']);
  });
});

function fakeSupabase(responses: Record<string, { data: unknown; error: unknown }>, insertResult: (row: Record<string, unknown>) => { error: unknown }) {
  const inserted: Record<string, unknown>[] = [];
  const client = {
    from: (table: string) => {
      const c: Record<string, unknown> = {};
      for (const m of ['select', 'eq', 'in', 'gte', 'not']) c[m] = () => c;
      c.then = (resolve: (v: unknown) => unknown) => resolve(responses[table] || { data: [], error: null });
      c.insert = (row: Record<string, unknown>) => {
        const r = insertResult(row);
        if (!r.error) inserted.push(row);
        return Promise.resolve(r);
      };
      return c;
    },
  };
  return { client: client as never, inserted };
}

describe('scanCompanyGuardrails', () => {
  const profiles = { data: [{ user_id: 'u1', classification: '1099_contractor', w9_received: false, contract_start_date: '2026-01-01', user: { full_name: 'Bo' } }], error: null };

  test('inserts new issues, skips ones already open', async () => {
    const { client, inserted } = fakeSupabase(
      {
        worker_profiles: profiles,
        time_entries: { data: [], error: null },
        classification_guardrails: { data: [], error: null },
      },
      () => ({ error: null })
    );
    expect(await scanCompanyGuardrails(client, 'co', 'CA', NOW)).toEqual({ scanned: 1, newIssues: 1 });
    expect(inserted[0]).toMatchObject({ company_id: 'co', worker_id: 'u1', rule_code: 'NO_W9', worker_name: 'Bo' });

    const again = fakeSupabase(
      {
        worker_profiles: profiles,
        time_entries: { data: [], error: null },
        classification_guardrails: { data: [{ worker_id: 'u1', rule_code: 'NO_W9' }], error: null },
      },
      () => ({ error: null })
    );
    expect(await scanCompanyGuardrails(again.client, 'co', 'CA', NOW)).toEqual({ scanned: 1, newIssues: 0 });
  });

  test('a unique-index conflict (concurrent scan / double click) is a duplicate, not a failure', async () => {
    const { client } = fakeSupabase(
      { worker_profiles: profiles, time_entries: { data: [], error: null }, classification_guardrails: { data: [], error: null } },
      () => ({ error: { code: '23505', message: 'duplicate key' } })
    );
    expect(await scanCompanyGuardrails(client, 'co', 'CA', NOW)).toEqual({ scanned: 1, newIssues: 0 });
  });

  test('any other insert error throws', async () => {
    const { client } = fakeSupabase(
      { worker_profiles: profiles, time_entries: { data: [], error: null }, classification_guardrails: { data: [], error: null } },
      () => ({ error: { code: '42501', message: 'rls' } })
    );
    await expect(scanCompanyGuardrails(client, 'co', 'CA', NOW)).rejects.toThrow('rls');
  });

  test.each(['worker_profiles', 'time_entries', 'classification_guardrails'])('a failed %s read throws', async (table) => {
    const responses: Record<string, { data: unknown; error: unknown }> = {
      worker_profiles: profiles,
      time_entries: { data: [], error: null },
      classification_guardrails: { data: [], error: null },
    };
    responses[table] = { data: null, error: { message: `${table} down` } };
    const { client } = fakeSupabase(responses, () => ({ error: null }));
    await expect(scanCompanyGuardrails(client, 'co', 'CA', NOW)).rejects.toThrow(`${table} down`);
  });
});
