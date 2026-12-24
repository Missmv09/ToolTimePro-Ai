/**
 * @jest-environment node
 */

/**
 * Tests for lib/invoice-reminder — the "auto-send payment reminders" switch
 * on the cash_flow_alert Jenny action. Twilio and Supabase are mocked: no
 * real texts are sent.
 */

const mockSendSMS = jest.fn();
jest.mock('@/lib/twilio', () => ({ sendSMS: (...a: unknown[]) => mockSendSMS(...a) }));

import {
  resolveInvoiceReminderIntervals,
  invoiceReminderDue,
  invoiceReminderText,
  daysPastDue,
  sendInvoiceAutoReminders,
  type OverdueInvoice,
} from '@/lib/invoice-reminder';

const { createQueryMock } = require('@/__mocks__/supabase-query-mock');

const NOW = new Date('2026-09-16T17:00:00Z'); // 10am Los Angeles
const DAY = 86400000;
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY).toISOString();
const dueDaysAgo = (n: number) => daysAgo(n).slice(0, 10);

const customer = { id: 'c1', name: 'Jane', phone: '+15551234567', email: 'jane@example.com', sms_consent: true };

function invoice(overrides: Partial<OverdueInvoice> = {}): OverdueInvoice {
  return {
    id: '11111111-2222-4333-8444-555555555555',
    invoice_number: 'INV-100',
    total: 500,
    amount_paid: 100,
    due_date: dueDaysAgo(2),
    customer,
    ...overrides,
  };
}

const INTERVALS = [1, 7, 14];

describe('resolveInvoiceReminderIntervals', () => {
  it('falls back to 1, 7, 14 for a missing or empty list', () => {
    expect(resolveInvoiceReminderIntervals(undefined)).toEqual([1, 7, 14]);
    expect(resolveInvoiceReminderIntervals([])).toEqual([1, 7, 14]);
    expect(resolveInvoiceReminderIntervals(['x', -3])).toEqual([1, 7, 14]);
  });

  it('sorts, dedupes and caps a hand-edited list', () => {
    expect(resolveInvoiceReminderIntervals([14, 1, 7, 7])).toEqual([1, 7, 14]);
    expect(resolveInvoiceReminderIntervals([1, 2, 3, 4, 5, 6, 7])).toHaveLength(5);
  });
});

describe('daysPastDue', () => {
  it('counts whole days after the due date', () => {
    expect(daysPastDue(dueDaysAgo(3), NOW)).toBe(3);
    expect(daysPastDue('not-a-date', NOW)).toBe(0);
  });
});

describe('invoiceReminderDue', () => {
  it('sends the first reminder once the first interval has passed', () => {
    expect(invoiceReminderDue(invoice(), INTERVALS, [], NOW)).toEqual({ due: true, reminderNumber: 1 });
  });

  it('waits before the first interval', () => {
    expect(invoiceReminderDue(invoice({ due_date: dueDaysAgo(0) }), INTERVALS, [], NOW)).toEqual({ due: false, reason: 'too_soon' });
  });

  it('skips paid-off invoices', () => {
    expect(invoiceReminderDue(invoice({ amount_paid: 500 }), INTERVALS, [], NOW)).toEqual({ due: false, reason: 'paid' });
  });

  it('needs a phone number and text consent, like the manual button', () => {
    expect(invoiceReminderDue(invoice({ customer: { ...customer, sms_consent: false } }), INTERVALS, [], NOW))
      .toEqual({ due: false, reason: 'no_channel' });
    expect(invoiceReminderDue(invoice({ customer: { ...customer, phone: null } }), INTERVALS, [], NOW))
      .toEqual({ due: false, reason: 'no_channel' });
    expect(invoiceReminderDue(invoice({ customer: null }), INTERVALS, [], NOW))
      .toEqual({ due: false, reason: 'no_channel' });
  });

  it('stops after the last interval', () => {
    const sent = [daysAgo(20), daysAgo(14), daysAgo(7)];
    expect(invoiceReminderDue(invoice({ due_date: dueDaysAgo(30) }), INTERVALS, sent, NOW))
      .toEqual({ due: false, reason: 'max_reminders' });
  });

  it('spaces reminders out for an invoice that was already long overdue', () => {
    // 30 days overdue when the switch was turned on: one reminder went out yesterday.
    const inv = invoice({ due_date: dueDaysAgo(30) });
    expect(invoiceReminderDue(inv, INTERVALS, [daysAgo(1)], NOW)).toEqual({ due: false, reason: 'too_soon' });
    // Six days later (gap between 1 and 7) the second one is due.
    expect(invoiceReminderDue(inv, INTERVALS, [daysAgo(6)], NOW)).toEqual({ due: true, reminderNumber: 2 });
  });

  it('never sends two reminders in the same run window', () => {
    const inv = invoice({ due_date: dueDaysAgo(8) });
    expect(invoiceReminderDue(inv, INTERVALS, [new Date(NOW.getTime() - 15 * 60000).toISOString()], NOW))
      .toEqual({ due: false, reason: 'too_soon' });
  });
});

describe('invoiceReminderText', () => {
  it('names the business, balance and pay link, and offers opt-out', () => {
    const text = invoiceReminderText({
      customerName: 'Jane',
      companyName: 'Acme Landscaping',
      invoiceLabel: 'INV-100',
      balance: 400,
      link: 'https://example.test/invoice/abc',
      companyPhone: '555-0100',
    });
    expect(text).toContain('Acme Landscaping');
    expect(text).toContain('$400.00');
    expect(text).toContain('https://example.test/invoice/abc');
    expect(text).toContain('555-0100');
    expect(text).toContain('Reply STOP');
  });
});

describe('sendInvoiceAutoReminders', () => {
  const company = { id: 'co1', name: 'Acme Landscaping', phone: '555-0100', timezone: 'America/Los_Angeles' };

  function supabaseWith(logs: unknown[] = [], co: unknown = company) {
    return createQueryMock(({ table, op }: { table: string; op: string }) => {
      if (table === 'companies') return { data: co, error: co ? null : { message: 'not found' } };
      if (table === 'jenny_action_log' && op === 'select') return { data: logs, error: null };
      return { data: null, error: null };
    });
  }

  beforeEach(() => {
    jest.clearAllMocks();
    mockSendSMS.mockResolvedValue({ success: true });
  });

  it('texts the customer and logs the reminder', async () => {
    const sb = supabaseWith();
    const sent = await sendInvoiceAutoReminders({
      supabase: sb, companyId: 'co1', config: { reminder_intervals_days: [1, 7, 14] },
      invoices: [invoice()], now: NOW, baseUrl: 'https://example.test',
    });
    expect(sent).toBe(1);
    expect(mockSendSMS).toHaveBeenCalledTimes(1);
    expect(mockSendSMS.mock.calls[0][0].to).toBe('+15551234567');
    expect(mockSendSMS.mock.calls[0][0].body).toContain('https://example.test/invoice/11111111-2222-4333-8444-555555555555');
    const insert = sb.calls.find((c: { table: string; op: string }) => c.table === 'jenny_action_log' && c.op === 'insert');
    expect(insert.payload.metadata).toMatchObject({ reminder_sent: true, reminder_number: 1, channel: 'sms' });
    expect(insert.payload.company_id).toBe('co1');
  });

  it('counts earlier reminders from the log and does not repeat one', async () => {
    const sb = supabaseWith([
      { target_id: '11111111-2222-4333-8444-555555555555', created_at: daysAgo(1), metadata: { reminder_sent: true } },
    ]);
    const sent = await sendInvoiceAutoReminders({ supabase: sb, companyId: 'co1', config: {}, invoices: [invoice()], now: NOW });
    expect(sent).toBe(0);
    expect(mockSendSMS).not.toHaveBeenCalled();
  });

  it('ignores ordinary owner alerts when counting reminders', async () => {
    const sb = supabaseWith([
      { target_id: '11111111-2222-4333-8444-555555555555', created_at: daysAgo(1), metadata: { days_overdue: 1 } },
    ]);
    const sent = await sendInvoiceAutoReminders({ supabase: sb, companyId: 'co1', config: {}, invoices: [invoice()], now: NOW });
    expect(sent).toBe(1);
  });

  it('sends nothing at night in the company time zone', async () => {
    const sb = supabaseWith();
    const night = new Date('2026-09-16T08:00:00Z'); // 1am Los Angeles
    const sent = await sendInvoiceAutoReminders({ supabase: sb, companyId: 'co1', config: {}, invoices: [invoice()], now: night });
    expect(sent).toBe(0);
    expect(mockSendSMS).not.toHaveBeenCalled();
  });

  it('does not log a reminder that Twilio refused, so it is retried', async () => {
    mockSendSMS.mockResolvedValue({ success: false, error: 'Twilio down' });
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const sb = supabaseWith();
    const sent = await sendInvoiceAutoReminders({ supabase: sb, companyId: 'co1', config: {}, invoices: [invoice()], now: NOW });
    expect(sent).toBe(0);
    expect(sb.calls.some((c: { op: string }) => c.op === 'insert')).toBe(false);
    errSpy.mockRestore();
  });

  it('skips everything when the reminder history cannot be read', async () => {
    const errSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const sb = createQueryMock(({ table }: { table: string }) => {
      if (table === 'companies') return { data: company, error: null };
      return { data: null, error: { message: 'boom' } };
    });
    const sent = await sendInvoiceAutoReminders({ supabase: sb, companyId: 'co1', config: {}, invoices: [invoice()], now: NOW });
    expect(sent).toBe(0);
    expect(mockSendSMS).not.toHaveBeenCalled();
    errSpy.mockRestore();
  });
});

describe('invoiceReminderText in the customer language', () => {
  it('texts a Spanish customer in Spanish with es-US money', () => {
    const text = invoiceReminderText({
      customerName: 'Rosa',
      companyName: 'Verde Co',
      invoiceLabel: 'INV-7',
      balance: 1234.5,
      link: 'https://example.test/invoice/abc',
      companyPhone: '555-0100',
      lang: 'es',
    });
    expect(text).toBe(
      'Hola Rosa, te saluda Verde Co. Te recordamos que la factura INV-7 tiene un saldo pendiente de $1,234.50. ' +
        'Puedes verla y pagarla aquí: https://example.test/invoice/abc. ¿Preguntas? Llama o escribe al 555-0100. ' +
        'Responde ALTO o STOP para darte de baja.'
    );
  });

  it('keeps the English wording when no language is given', () => {
    const text = invoiceReminderText({
      customerName: 'Jane', companyName: 'Acme', invoiceLabel: 'INV-1', balance: 10, link: 'L',
    });
    expect(text).toBe("Hi Jane, it's Acme. Friendly reminder that invoice INV-1 has $10.00 still open. You can view and pay it here: L. Reply STOP to opt out.");
  });
});
