/**
 * @jest-environment node
 */

/**
 * Tests for lib/jenny-draft-quote: after Jenny books a job she drafts a quote
 * from the company's own price list for the owner to send. Supabase is mocked;
 * nothing is sent to anyone.
 */

const { draftQuoteForBooking, matchService } = require('@/lib/jenny-draft-quote');
const { createQueryMock } = require('@/__mocks__/supabase-query-mock');

const NOW = new Date('2026-12-15T17:00:00Z');

const SERVICES = [
  { id: 'svc-mow', name: 'Lawn Mowing', default_price: 65, price_type: 'fixed' },
  { id: 'svc-hedge', name: 'Hedge Trimming', default_price: 90, price_type: 'fixed' },
  { id: 'svc-clean', name: 'Yard Cleanup', default_price: 55, price_type: 'hourly' },
  { id: 'svc-tree', name: 'Tree Removal', default_price: null, price_type: 'fixed' },
];

describe('matchService', () => {
  it('matches the booked name exactly, ignoring case and punctuation', () => {
    expect(matchService(SERVICES, 'lawn mowing!').id).toBe('svc-mow');
  });

  it('matches a single service contained in the booked name', () => {
    expect(matchService(SERVICES, 'Weekly lawn mowing, front and back').id).toBe('svc-mow');
  });

  it('returns null when nothing matches, rather than guessing', () => {
    expect(matchService(SERVICES, 'Pool cleaning')).toBeNull();
  });

  it('returns null for a service with no listed price', () => {
    expect(matchService(SERVICES, 'Tree Removal')).toBeNull();
  });

  it('returns null when the booked name fits more than one service', () => {
    expect(matchService(SERVICES, 'Lawn mowing and hedge trimming')).toBeNull();
  });

  it('handles empty input safely', () => {
    expect(matchService(undefined, 'Lawn Mowing')).toBeNull();
    expect(matchService(SERVICES, '')).toBeNull();
  });
});

describe('draftQuoteForBooking', () => {
  function supabase({ services = SERVICES, quoteRow = { id: 'q-1' }, itemError = null, servicesError = null } = {}) {
    return createQueryMock(({ table, op }) => {
      if (table === 'services') return { data: servicesError ? null : services, error: servicesError };
      if (table === 'quotes' && op === 'insert') return { data: quoteRow, error: quoteRow ? null : { message: 'nope' } };
      if (table === 'quote_items' && op === 'insert') return { data: null, error: itemError };
      if (table === 'users') return { data: [{ id: 'owner-1' }, { id: 'admin-2' }], error: null };
      return { data: null, error: null };
    });
  }

  const args = {
    companyId: 'co-1',
    customerId: 'cust-1',
    customerName: 'Sarah',
    serviceName: 'Lawn Mowing',
    scheduledDate: '2026-12-18',
    channel: 'sms',
    operatorLanguage: 'en',
    now: NOW,
  };

  it('saves a draft quote with one line item at the listed price', async () => {
    const sb = supabase();
    const res = await draftQuoteForBooking(sb, args);
    expect(res).toEqual({ drafted: true, quoteId: 'q-1', total: 65 });

    const quoteInsert = sb.calls.find((c) => c.table === 'quotes' && c.op === 'insert');
    expect(quoteInsert.payload).toMatchObject({
      company_id: 'co-1',
      customer_id: 'cust-1',
      title: 'Lawn Mowing',
      subtotal: 65,
      total: 65,
      status: 'draft',
      valid_until: '2027-01-14',
    });
    expect(quoteInsert.payload.sent_at).toBeUndefined();
    expect(quoteInsert.payload.notes).toContain('Drafted by Jenny');

    const itemInsert = sb.calls.find((c) => c.table === 'quote_items' && c.op === 'insert');
    expect(itemInsert.payload).toMatchObject({ quote_id: 'q-1', service_id: 'svc-mow', quantity: 1, unit_price: 65, total_price: 65 });
  });

  it('names the quote and line in Spanish for a Spanish customer when the service has a Spanish name', async () => {
    const services = SERVICES.map((sv) => (sv.id === 'svc-mow' ? { ...sv, name_es: 'Corte de césped' } : sv));
    const sb = supabase({ services });
    await draftQuoteForBooking(sb, { ...args, lang: 'es' });
    expect(sb.calls.find((c) => c.table === 'quotes' && c.op === 'insert').payload.title).toBe('Corte de césped');
    expect(sb.calls.find((c) => c.table === 'quote_items' && c.op === 'insert').payload.description).toBe('Corte de césped');
  });

  it('falls back to the English name when the Spanish one is blank', async () => {
    const sb = supabase();
    await draftQuoteForBooking(sb, { ...args, lang: 'es' });
    expect(sb.calls.find((c) => c.table === 'quotes' && c.op === 'insert').payload.title).toBe('Lawn Mowing');
  });

  it('never marks the quote as sent', async () => {
    const sb = supabase();
    await draftQuoteForBooking(sb, args);
    const writes = sb.calls.filter((c) => c.op === 'insert' || c.op === 'update');
    for (const w of writes) {
      expect(JSON.stringify(w.payload)).not.toMatch(/"status":"sent"/);
    }
  });

  it('tells every company user to review and send it', async () => {
    const sb = supabase();
    await draftQuoteForBooking(sb, args);
    const notify = sb.calls.find((c) => c.table === 'notifications' && c.op === 'insert');
    expect(notify.payload).toHaveLength(2);
    expect(notify.payload[0]).toMatchObject({ company_id: 'co-1', title: 'Quote ready to review', link: '/dashboard/quotes' });
    expect(notify.payload[0].message).toContain('$65.00');
  });

  it('writes the owner notice in Spanish when the owner prefers it', async () => {
    const sb = supabase();
    await draftQuoteForBooking(sb, { ...args, operatorLanguage: 'es' });
    const notify = sb.calls.find((c) => c.table === 'notifications' && c.op === 'insert');
    expect(notify.payload[0].title).toBe('Cotización lista para revisar');
  });

  it('asks the owner to set the quantity for an hourly service', async () => {
    const sb = supabase();
    await draftQuoteForBooking(sb, { ...args, serviceName: 'Yard Cleanup' });
    const quoteInsert = sb.calls.find((c) => c.table === 'quotes' && c.op === 'insert');
    expect(quoteInsert.payload.notes).toContain('per hour');
  });

  it('drafts nothing when the service has no listed price', async () => {
    const sb = supabase();
    const res = await draftQuoteForBooking(sb, { ...args, serviceName: 'Tree Removal' });
    expect(res).toEqual({ drafted: false, reason: 'no_price' });
    expect(sb.calls.some((c) => c.op === 'insert')).toBe(false);
  });

  it('drafts nothing without a customer', async () => {
    const sb = supabase();
    const res = await draftQuoteForBooking(sb, { ...args, customerId: undefined });
    expect(res.drafted).toBe(false);
    expect(sb.calls).toHaveLength(0);
  });

  it('removes the draft if its line item cannot be saved', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const sb = supabase({ itemError: { message: 'boom' } });
    const res = await draftQuoteForBooking(sb, args);
    expect(res).toEqual({ drafted: false, reason: 'insert_failed' });
    expect(sb.calls.some((c) => c.table === 'quotes' && c.op === 'delete')).toBe(true);
    expect(sb.calls.some((c) => c.table === 'notifications')).toBe(false);
    errSpy.mockRestore();
  });

  it('never throws, so a failure cannot block the booking reply', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const broken = { from: () => { throw new Error('db down'); } };
    await expect(draftQuoteForBooking(broken, args)).resolves.toEqual({ drafted: false, reason: 'error' });
    errSpy.mockRestore();
  });
});
