/**
 * @jest-environment node
 */

const { resolveCompanyByNumber } = require('@/lib/jenny-company');

// Configurable Supabase stub.
function makeSupabase({ numberMatch = null, firstCompanyId = 'first-co', companyRow } = {}) {
  return {
    from(table) {
      const obj = {};
      obj.select = jest.fn(() => obj);
      obj.eq = jest.fn(() => obj);
      obj.ilike = jest.fn(() => obj);
      obj.limit = jest.fn(() => {
        // companies.select('id').limit(1) is awaited directly
        if (table === 'companies') {
          return Promise.resolve({ data: firstCompanyId ? [{ id: firstCompanyId }] : [] });
        }
        return obj;
      });
      obj.maybeSingle = jest.fn(() => {
        if (table === 'company_phone_numbers') {
          return Promise.resolve({ data: numberMatch ? { company_id: numberMatch } : null });
        }
        if (table === 'companies') {
          return Promise.resolve({
            data: companyRow || { id: 'first-co', name: 'First Co', business_type: 'landscaping' },
          });
        }
        return Promise.resolve({ data: null });
      });
      return obj;
    },
  };
}

describe('resolveCompanyByNumber', () => {
  const OLD_ENV = process.env.JENNY_COMPANY_ID;
  afterEach(() => {
    if (OLD_ENV === undefined) delete process.env.JENNY_COMPANY_ID;
    else process.env.JENNY_COMPANY_ID = OLD_ENV;
  });

  it('routes by the company_phone_numbers mapping when the number matches', async () => {
    delete process.env.JENNY_COMPANY_ID;
    const supabase = makeSupabase({
      numberMatch: 'roofco-123',
      companyRow: { id: 'roofco-123', name: 'Roof Co', business_type: 'roofing' },
    });
    const company = await resolveCompanyByNumber(supabase, '+17657895752');
    expect(company.id).toBe('roofco-123');
    expect(company.name).toBe('Roof Co');
  });

  it('reads the trade from companies.industry, since business_type is not a column', () => {
    // Selecting a column that does not exist fails the whole lookup, so Jenny
    // answered without the company name, hours or timezone.
    const fs = require('fs');
    const path = require('path');
    for (const file of ['jenny-company.js', 'jenny-sms-agent.js']) {
      const src = fs.readFileSync(path.join(__dirname, '../../lib', file), 'utf8');
      const selects = src.match(/\.select\('[^']*business_type[^']*'\)/g) || [];
      expect(selects.length).toBeGreaterThan(0);
      selects.forEach((s) => expect(s).toContain('business_type:industry'));
    }
  });

  it('falls back to JENNY_COMPANY_ID when no number mapping exists', async () => {
    process.env.JENNY_COMPANY_ID = 'pinned-co';
    const supabase = makeSupabase({
      numberMatch: null,
      companyRow: { id: 'pinned-co', name: 'Pinned Co', business_type: 'pool' },
    });
    const company = await resolveCompanyByNumber(supabase, '+17657895752');
    expect(company.id).toBe('pinned-co');
  });

  it('returns null (never another tenant) when neither mapping nor pin is set', async () => {
    delete process.env.JENNY_COMPANY_ID;
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const supabase = makeSupabase({ numberMatch: null, firstCompanyId: 'first-co' });
    const company = await resolveCompanyByNumber(supabase, '+17657895752');
    expect(company).toBeNull();
    // The old "first company in the DB" fallback must not come back: it
    // answered unmapped numbers as an arbitrary contractor.
    expect(supabase.from('companies').limit).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('skips the number lookup for an empty/short number', async () => {
    process.env.JENNY_COMPANY_ID = 'pinned-co';
    const supabase = makeSupabase({ companyRow: { id: 'pinned-co', name: 'Pinned Co' } });
    const company = await resolveCompanyByNumber(supabase, '');
    expect(company.id).toBe('pinned-co');
  });
});
