/**
 * @jest-environment node
 */

// A customer whose preferred_language is 'es' gets every text in Spanish, with
// dates, times and money in es-US — and an English customer still gets the
// English wording. Uses the REAL templates (messages/<lang>/customer-sms.json);
// only the Twilio/Resend send calls are mocked, so nothing is ever sent.

const mockSendSMS = jest.fn().mockResolvedValue({ success: true, messageId: 'SM1' });
jest.mock('@/lib/twilio', () => ({
  ...jest.requireActual('@/lib/twilio'),
  sendSMS: (...a) => mockSendSMS(...a),
}));
const mockQuoteReminderEmail = jest.fn().mockResolvedValue({ id: 'em1' });
const mockReviewEmail = jest.fn().mockResolvedValue({ id: 'em2' });
jest.mock('@/lib/email', () => ({
  sendQuoteReminderEmail: (...a) => mockQuoteReminderEmail(...a),
  sendReviewRequestEmail: (...a) => mockReviewEmail(...a),
}));

const { createQueryMock, filterValue } = require('@/__mocks__/supabase-query-mock');
// Some routes cache their client for the module's lifetime, so keep ONE client
// and swap the handler behind it per test.
let currentHandler = () => ({ data: null, error: null });
const mockUseHandler = (h) => { currentHandler = h; };
const sb = createQueryMock((state) => currentHandler(state));
sb.auth = { getUser: async () => ({ data: { user: { id: 'u1' } } }) };
jest.mock('@supabase/supabase-js', () => ({ createClient: jest.fn(() => sb) }));

process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'k';
process.env.NEXT_PUBLIC_APP_URL = 'https://app.test';
delete process.env.CRON_SECRET;

const remindersRoute = require('@/app/api/jenny-pro/reminders/route');
const trackRoute = require('@/app/api/track/send/route');
const dispatchRoute = require('@/app/api/reviews/dispatch/route');
const { sendQuoteReminder, resolveQuoteReminderConfig } = require('@/lib/quote-reminder');
const { SMS_TEMPLATES } = require('@/lib/twilio');
const { buildProposal } = require('@/lib/jenny-reschedule');

const lastBody = () => mockSendSMS.mock.calls[mockSendSMS.mock.calls.length - 1][0].body;

beforeEach(() => {
  jest.clearAllMocks();
});

describe('appointment reminder (cron)', () => {
  function reminderHandler(customer, company = { name: 'Green Co' }) {
    let jobsSelects = 0;
    return (state) => {
      if (state.table === 'jobs' && state.op === 'select') {
        jobsSelects += 1;
        // 1st query: tomorrow's jobs; 2nd: completed jobs for the follow-up pass
        return jobsSelects === 1
          ? {
              data: [{
                id: 'j1', title: 'Corte de césped', scheduled_date: '2026-03-05', scheduled_time_start: '14:30:00',
                company_id: 'c1', customer, company,
              }],
              error: null,
            }
          : { data: [], error: null };
      }
      return { data: [], error: null };
    };
  }

  it('texts a Spanish customer in Spanish with an es-US date and time', async () => {
    mockUseHandler(reminderHandler({ name: 'María', phone: '+15551112222', sms_consent: true, preferred_language: 'es' }));
    const res = await remindersRoute.GET(new Request('http://localhost/api/jenny-pro/reminders'));
    expect((await res.json()).remindersSent).toBe(1);
    const body = lastBody();
    expect(body).toContain('Recordatorio: Tu cita de Corte de césped con Green Co es mañana');
    expect(body).toContain('jue, 5 de mar');
    expect(body).toContain('2:30 p.m.');
    expect(body).not.toMatch(/Reminder|PM\b/);
  });

  it('falls back to the company language when the customer has none', async () => {
    mockUseHandler(reminderHandler(
      { name: 'Luis', phone: '+15551112222', sms_consent: true, preferred_language: null },
      { name: 'Green Co', preferred_language: 'es' },
    ));
    await remindersRoute.GET(new Request('http://localhost/api/jenny-pro/reminders'));
    expect(lastBody()).toContain('Recordatorio');
  });

  it('keeps English customers in English', async () => {
    mockUseHandler(reminderHandler({ name: 'Mary', phone: '+15551112222', sms_consent: true, preferred_language: 'en' }));
    await remindersRoute.GET(new Request('http://localhost/api/jenny-pro/reminders'));
    expect(lastBody()).toBe('Reminder: Your Corte de césped appointment with Green Co is tomorrow (Thu, Mar 5) at 2:30 PM. See you then!');
  });

  it('still never texts a customer without SMS consent', async () => {
    mockUseHandler(reminderHandler({ name: 'María', phone: '+15551112222', sms_consent: false, preferred_language: 'es' }));
    await remindersRoute.GET(new Request('http://localhost/api/jenny-pro/reminders'));
    expect(mockSendSMS).not.toHaveBeenCalled();
  });
});

describe('on-my-way text', () => {
  function trackHandler(customer) {
    return (state) => {
      if (state.table === 'users') return { data: { company_id: 'c1' }, error: null };
      if (state.table === 'jobs') {
        return {
          data: { id: 'j1', company_id: 'c1', tracking_token: 'tok123', company: { name: 'Plomería Ruiz' }, customer },
          error: null,
        };
      }
      return { data: null, error: null };
    };
  }
  const post = () =>
    trackRoute.POST(new Request('http://localhost/api/track/send', {
      method: 'POST',
      headers: { authorization: 'Bearer t' },
      body: JSON.stringify({ jobId: 'j1' }),
    }));

  it('tells a Spanish customer the tech is on the way, in Spanish', async () => {
    mockUseHandler(trackHandler({ name: 'María López', phone: '+15551112222', preferred_language: 'es' }));
    const res = await post();
    expect(res.status).toBe(200);
    expect(lastBody()).toBe('¡Hola María! Plomería Ruiz va en camino. Sigue la llegada de tu técnico aquí: https://app.test/track/tok123');
  });

  it('is unchanged for an English customer', async () => {
    mockUseHandler(trackHandler({ name: 'Mary Lee', phone: '+15551112222', preferred_language: 'en' }));
    await post();
    expect(lastBody()).toBe("Hi Mary! Plomería Ruiz is on the way. Track your technician's arrival here: https://app.test/track/tok123");
  });
});

describe('review request (dispatcher)', () => {
  it('asks a Spanish customer for a review in Spanish', async () => {
    mockUseHandler((state) => {
      const key = `${state.table}.${state.op}`;
      if (key === 'jobs.select') return { data: [], error: null };
      if (key === 'review_requests.select') {
        if (filterValue(state, 'eq', 'status') === 'pending') {
          return { data: [{ id: 'rr-1', company_id: 'co-1', job_id: 'job-1', customer_id: 'cust-1', customer_name: 'María', tracking_token: 'rv-abc' }], error: null };
        }
        return { data: [], error: null };
      }
      if (key === 'companies.select') return { data: { id: 'co-1', name: 'Acme', google_review_link: 'https://g.page/acme', yelp_review_link: null }, error: null };
      if (key === 'customers.select') return { data: { name: 'María', phone: '5551112222', email: null, sms_consent: true, preferred_language: 'es' }, error: null };
      return { data: null, error: null };
    });
    const res = await dispatchRoute.GET(new Request('http://localhost/api/reviews/dispatch'));
    expect(res.status).toBe(200);
    expect(mockSendSMS).toHaveBeenCalledTimes(1);
    expect(lastBody()).toBe('¡Hola María! Gracias por elegir a Acme. ¿Nos regalas un minuto para dejarnos una reseña en Google? https://app.test/r/rv-abc');
  });
});

describe('quote follow-up', () => {
  const NOW = new Date('2026-09-16T17:00:00Z');
  const quote = (customer) => ({
    id: '11111111-2222-4333-8444-555555555555', quote_number: 'Q-100', status: 'sent', total: 1234.5,
    valid_until: '2026-10-01', sent_at: '2026-09-10T17:00:00Z', created_at: '2026-09-10T17:00:00Z',
    reminder_count: 0, last_reminder_at: null, customer,
  });
  const company = { id: 'co', name: 'Acme Plumbing', phone: '555-0100', timezone: 'America/Los_Angeles' };
  const spanish = { id: 'cu', name: 'María', phone: '+15551112222', email: 'maria@example.com', sms_consent: true, preferred_language: 'es' };

  beforeEach(() => {
    mockUseHandler(() => ({ data: null, error: null }));
  });

  it('follows up with a Spanish customer in Spanish, with es-US money, and emails in Spanish', async () => {
    const res = await sendQuoteReminder({
      supabase: sb, quote: quote(spanish), company, config: resolveQuoteReminderConfig({}),
      source: 'jenny', baseUrl: 'https://app.test', now: NOW,
    });
    expect(res.ok).toBe(true);
    const body = lastBody();
    expect(body).toContain('Hola María, te saluda Acme Plumbing');
    expect(body).toContain('$1,234.50');
    expect(body).toContain('https://app.test/quote/11111111-2222-4333-8444-555555555555');
    expect(body).toContain('ALTO');
    expect(mockQuoteReminderEmail).toHaveBeenCalledWith(expect.objectContaining({ lang: 'es' }));
  });

  it("uses the owner's own Spanish wording when they wrote one", async () => {
    await sendQuoteReminder({
      supabase: sb, quote: quote(spanish), company,
      config: resolveQuoteReminderConfig({ sms_template_es: '¿Seguimos, {customer_name}? {total} — {quote_link}' }),
      source: 'manual', baseUrl: 'https://app.test', now: NOW,
    });
    expect(lastBody()).toBe('¿Seguimos, María? $1,234.50 — https://app.test/quote/11111111-2222-4333-8444-555555555555');
  });

  it("does not send an owner's custom English wording to a Spanish customer", async () => {
    await sendQuoteReminder({
      supabase: sb, quote: quote(spanish), company,
      config: resolveQuoteReminderConfig({ sms_template: 'Custom English nudge for {customer_name}' }),
      source: 'manual', baseUrl: 'https://app.test', now: NOW,
    });
    expect(lastBody()).not.toContain('Custom English');
    expect(lastBody()).toContain('Hola María');
  });

  it("keeps the owner's English wording for English customers", async () => {
    await sendQuoteReminder({
      supabase: sb, quote: quote({ ...spanish, preferred_language: 'en' }), company,
      config: resolveQuoteReminderConfig({ sms_template: 'Custom English nudge for {customer_name}' }),
      source: 'manual', baseUrl: 'https://app.test', now: NOW,
    });
    expect(lastBody()).toBe('Custom English nudge for María');
  });
});

describe('SMS templates and reschedule text', () => {
  it('formats receipt money in the customer locale and wording', () => {
    const es = SMS_TEMPLATES.depositReceipt({
      customerName: 'María', companyName: 'Acme', amount: 100, balanceDue: 1234.5,
      invoiceNumber: 'INV-1', receiptLink: 'https://x', lang: 'es',
    });
    expect(es).toBe('¡Hola María! Acme recibió tu pago de $100.00 por la factura INV-1. Saldo pendiente: $1,234.50. Recibo: https://x');
    const en = SMS_TEMPLATES.paymentReceipt({ customerName: 'Mary', companyName: 'Acme', amount: 12.5, invoiceNumber: 'INV-2', receiptLink: 'https://x' });
    expect(en).toBe('Hi Mary! Acme received your payment of $12.50 for invoice INV-2. Thank you! Receipt: https://x');
  });

  it('drafts the reschedule text in Spanish for a Spanish customer', () => {
    const p = buildProposal(
      { id: 'j', scheduled_date: '2026-06-22', scheduled_time_start: '09:00', scheduled_time_end: '10:00', customerName: 'María López', title: 'Poda' },
      { jobId: 'j', newDate: '2026-06-23', newStartTime: '14:00' },
      'Acme',
      'es',
    );
    expect(p.customerMessage).toBe('Hola María, tu cita con Acme se cambió para el mar, 23 de jun a las 2:00 p.m. Responde ALTO o STOP para darte de baja.');
    // The owner's summary stays English.
    expect(p.summary).toMatch(/^Reschedule María López/);
  });
});

describe('lead auto-reply and known-caller language', () => {
  const { buildLeadAutoReply } = require('@/lib/lead-alerts');
  const { knownCustomerLanguage } = require('@/lib/customer-language-lookup');

  it('writes the instant lead reply in Spanish', () => {
    expect(buildLeadAutoReply({ companyName: 'Acme', lead: { name: 'Ana Ruiz', service_requested: 'poda' }, lang: 'es' }))
      .toBe('¡Hola Ana! Habla Acme. Recibimos tu solicitud de poda. ¿Qué día y hora te funciona mejor? Responde aquí y te agendo. (Responde ALTO o STOP para darte de baja.)');
    expect(buildLeadAutoReply({ companyName: 'Acme', lead: { name: '' }, lang: 'en' }))
      .toBe('Hi! This is Acme. We got your request. What day and time works best for you? Reply here and I can get you on the schedule. (Reply STOP to opt out.)');
  });

  it("finds a known caller's saved language by phone, and null when unknown", async () => {
    const chain = (row) => {
      const q = {};
      ['select', 'eq', 'ilike', 'not', 'limit'].forEach((n) => { q[n] = () => q; });
      q.maybeSingle = async () => ({ data: row, error: null });
      return { from: () => q };
    };
    expect(await knownCustomerLanguage(chain({ preferred_language: 'es' }), 'co', '+1 (555) 111-2222')).toBe('es');
    expect(await knownCustomerLanguage(chain(null), 'co', '+15551112222')).toBeNull();
    expect(await knownCustomerLanguage(chain({ preferred_language: 'es' }), 'co', '12')).toBeNull();
  });
});
