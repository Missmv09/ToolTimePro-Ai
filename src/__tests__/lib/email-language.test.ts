/**
 * @jest-environment node
 */

/**
 * Customer emails go out in the customer's language: a Spanish customer gets a
 * Spanish subject, body and es-US dates; omitting `lang` keeps English.
 * Resend is mocked — nothing is sent.
 */

const mockSend = jest.fn();

jest.mock('resend', () => ({
  Resend: jest.fn().mockImplementation(() => ({ emails: { send: mockSend } })),
}));

process.env.RESEND_API_KEY = 'test-key';

import {
  customerSender,
  sendInvoiceEmail,
  sendQuoteEmail,
  sendQuoteReminderEmail,
  sendQuoteAcceptedEmail,
  sendPortalMagicLinkEmail,
  sendPaymentReceiptEmail,
  sendReviewRequestEmail,
} from '@/lib/email';
import { documentIdFrom, languageForDocument } from '@/lib/document-language';

const en = require('../../../messages/en/customer-email.json');
const es = require('../../../messages/es/customer-email.json');

function lastEmail(): { subject: string; html: string } {
  const call = mockSend.mock.calls[mockSend.mock.calls.length - 1];
  return call[0];
}

beforeEach(() => {
  mockSend.mockReset();
  mockSend.mockResolvedValue({ data: { id: 'email-1' }, error: null });
});

const items = [{ description: 'Corte de césped', quantity: 1, unit_price: 1234.5, total: 1234.5 }];

describe('who customer mail comes from', () => {
  it('names the contractor and sends replies to them', async () => {
    await sendInvoiceEmail({
      to: 'c@example.com', customerName: 'Jane', invoiceNumber: 'INV-1', total: 50,
      invoiceLink: 'https://x.test/invoice/abc', companyName: 'Acme Plumbing', companyEmail: 'office@acme.example',
    });
    const mail = mockSend.mock.calls[0][0];
    expect(mail.from).toBe('Acme Plumbing via Task Iguana <no-reply@taskiguana.com>');
    expect(mail.replyTo).toBe('office@acme.example');
  });

  it('uses the customer language', () => {
    expect(customerSender('Plomería Ruiz', null, 'es').from).toBe('Plomería Ruiz vía Task Iguana <no-reply@taskiguana.com>');
  });

  it('keeps a company name from changing the address or adding a header', () => {
    const { from } = customerSender('Evil" <ceo@bank.example>\r\nBcc: x@y.example, Inc', 'not an address');
    expect(from).toBe('Evil ceo bank.example Bcc x y.example Inc via Task Iguana <no-reply@taskiguana.com>');
    expect(customerSender('Acme', 'a@b.example\r\nBcc: c@d.example')).not.toHaveProperty('replyTo');
  });

  it('falls back to Task Iguana without a company name', () => {
    expect(customerSender('', null)).toEqual({ from: 'Task Iguana <no-reply@taskiguana.com>' });
  });
});

describe('invoice email', () => {
  it('is Spanish for a Spanish customer, with es-US dates', async () => {
    await sendInvoiceEmail({
      to: 'cliente@example.com',
      customerName: 'María',
      invoiceNumber: 'INV-7',
      items,
      subtotal: 1234.5,
      taxRate: 8,
      taxAmount: 98.76,
      total: 1333.26,
      dueDate: '2026-03-05',
      invoiceLink: 'https://x.test/invoice/abc',
      companyName: 'Jardines Acme',
      lang: 'es',
    });
    const { subject, html } = lastEmail();
    expect(subject).toBe('Factura INV-7 de Jardines Acme - $1,333.26, vence el 5 de marzo de 2026');
    expect(html).toContain('Hola María:');
    expect(html).toContain('Jardines Acme te ha enviado una factura.');
    expect(html).toContain('Ver y pagar factura');
    expect(html).toContain('Total a pagar');
    expect(html).toContain('Impuesto (8%)');
    expect(html).toContain('Cant.');
    expect(html).toContain('¿Preguntas? Escríbenos a');
    expect(html).not.toContain('View &amp; Pay');
    expect(html).not.toContain('View & Pay Invoice');
    expect(html).not.toContain('Due Date');
  });

  it('stays English when no language is given', async () => {
    await sendInvoiceEmail({
      to: 'c@example.com',
      customerName: 'Jane',
      invoiceNumber: 'INV-8',
      total: 50,
      dueDate: '2026-03-05',
      invoiceLink: 'https://x.test/invoice/abc',
      companyName: 'Acme',
    });
    const { subject, html } = lastEmail();
    expect(subject).toBe('Invoice INV-8 from Acme - $50.00 due by March 5, 2026');
    expect(html).toContain('Hi Jane,');
    expect(html).toContain('View & Pay Invoice');
    expect(html).toContain('Questions? Email us at');
  });
});

describe('quote email', () => {
  it('is Spanish for a Spanish customer', async () => {
    await sendQuoteEmail({
      to: 'cliente@example.com',
      customerName: 'José',
      quoteNumber: 'Q-12',
      items: [{ description: 'Poda', quantity: 2, unit_price: 50, total: 100 }],
      subtotal: 100,
      total: 108,
      taxAmount: 8,
      validUntil: '2026-04-01',
      quoteLink: 'https://x.test/quote/abc',
      companyName: 'Acme',
      lang: 'es',
    });
    const { subject, html } = lastEmail();
    expect(subject).toBe('Cotización Q-12 de Acme - $108.00');
    expect(html).toContain('Acme te ha enviado una cotización para que la revises.');
    expect(html).toContain('Válida hasta:');
    expect(html).toContain('1 de abril de 2026');
    expect(html).toContain('Ver y aprobar cotización');
    expect(html).not.toContain('Valid Until');
  });
});

describe('quote reminder email', () => {
  it('is Spanish for a Spanish customer', async () => {
    await sendQuoteReminderEmail({
      to: 'cliente@example.com',
      customerName: 'Ana',
      quoteNumber: 'Q-3',
      total: 250,
      validUntil: '2026-06-15',
      quoteLink: 'https://x.test/quote/abc',
      companyName: 'Acme',
      companyPhone: '555-0100',
      reminderNumber: 2,
      lang: 'es',
    });
    const { subject, html } = lastEmail();
    expect(subject).toBe('Seguimiento de tu cotización de $250.00 de Acme');
    expect(html).toContain('Queríamos darle seguimiento una vez más a tu cotización de Acme.');
    expect(html).toContain('15 de junio de 2026');
    expect(html).toContain('llama a Acme al 555-0100');
  });

  it('keeps the English wording by default', async () => {
    await sendQuoteReminderEmail({
      to: 'c@example.com',
      customerName: 'Ann',
      quoteNumber: 'Q-3',
      total: 250,
      validUntil: '2026-06-15',
      quoteLink: 'https://x.test/quote/abc',
      companyName: 'Acme',
    });
    const { subject, html } = lastEmail();
    expect(subject).toBe('Checking in on your $250.00 quote from Acme');
    expect(html).toContain('Just a friendly check-in on the quote Acme sent you.');
    expect(html).toContain('June 15, 2026');
  });
});

describe('other customer emails in Spanish', () => {
  it('quote accepted', async () => {
    await sendQuoteAcceptedEmail({
      to: 'c@example.com', customerName: 'Ana', quoteNumber: 'Q-1', total: 10, companyName: 'Acme', lang: 'es',
    });
    expect(lastEmail().subject).toBe('Cotización Q-1 confirmada: ¡gracias!');
    expect(lastEmail().html).toContain('¡Cotización aceptada!');
  });

  it('portal login link', async () => {
    await sendPortalMagicLinkEmail({ to: 'c@example.com', portalUrl: 'https://x.test/portal?token=t', companyName: 'Acme', lang: 'es' });
    expect(lastEmail().subject).toBe('Tu enlace de acceso al portal de clientes de Acme');
    expect(lastEmail().html).toContain('Este enlace vence en 24 horas.');
  });

  it('payment receipt with es-US date', async () => {
    await sendPaymentReceiptEmail({
      to: 'c@example.com', customerName: 'Ana López', companyName: 'Acme', invoiceNumber: 'INV-1',
      amountPaid: 100, paidAt: '2026-03-05T18:00:00Z', paymentLabel: 'Visa •••• 4242', total: 100,
      amountPaidToDate: 100, balanceDue: 0, invoiceLink: 'https://x.test/invoice/abc', lang: 'es',
    });
    const { subject, html } = lastEmail();
    expect(subject).toBe('Recibo de Acme - $100.00 pagado');
    expect(html).toContain('Pago recibido: ¡gracias, Ana!');
    expect(html).toContain('5 de marzo de 2026');
    expect(html).toContain('Pagado en su totalidad');
  });

  it('review request', async () => {
    await sendReviewRequestEmail({
      to: 'c@example.com', customerName: 'Ana', companyName: 'Acme', reviewLink: 'https://x.test/r/t', platformLabel: 'Google', lang: 'es',
    });
    expect(lastEmail().subject).toBe('¿Cómo lo hicimos, Ana?');
    expect(lastEmail().html).toContain('Dejar una reseña en Google');
  });
});

describe('customer-email translations', () => {
  const flat = (o: Record<string, unknown>, p = ''): string[] =>
    Object.entries(o).flatMap(([k, v]) =>
      v && typeof v === 'object' ? flat(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]
    );

  it('English and Spanish have the same keys', () => {
    expect(flat(es).sort()).toEqual(flat(en).sort());
  });

  it('Spanish keeps every {placeholder} of the English text', () => {
    const get = (o: Record<string, unknown>, key: string) =>
      key.split('.').reduce<unknown>((n, k) => (n as Record<string, unknown>)[k], o) as string;
    for (const key of flat(en)) {
      const vars = (s: string) => (s.match(/\{\w+\}/g) || []).sort();
      expect([key, vars(get(es, key))]).toEqual([key, vars(get(en, key))]);
    }
  });
});

describe('languageForDocument', () => {
  const id = '11111111-2222-3333-4444-555555555555';

  function fakeSupabase(data: unknown, error: unknown = null) {
    const chain = {
      select: jest.fn(() => chain),
      eq: jest.fn(() => chain),
      maybeSingle: jest.fn(() => Promise.resolve({ data, error })),
    };
    return { from: jest.fn(() => chain), chain };
  }

  it('reads the id from the public link', () => {
    expect(documentIdFrom(undefined, `https://x.test/invoice/${id}/`, 'invoice')).toBe(id);
    expect(documentIdFrom(id, 'nope', 'quote')).toBe(id);
    expect(documentIdFrom(undefined, 'https://x.test/quote/abc', 'quote')).toBeNull();
  });

  it("uses the customer's language", async () => {
    const sb = fakeSupabase({ customer: { preferred_language: 'es' }, company: { preferred_language: 'en' } });
    await expect(languageForDocument(sb, 'quote', id)).resolves.toBe('es');
    expect(sb.from).toHaveBeenCalledWith('quotes');
  });

  it("falls back to the company's language, then English", async () => {
    await expect(
      languageForDocument(fakeSupabase({ customer: { preferred_language: null }, company: [{ preferred_language: 'es' }] }), 'invoice', id)
    ).resolves.toBe('es');
    await expect(languageForDocument(fakeSupabase({ customer: null, company: null }), 'invoice', id)).resolves.toBe('en');
  });

  it('an explicit supported lang wins; lookup failures fall back to English', async () => {
    await expect(languageForDocument(null, 'quote', id, 'es')).resolves.toBe('es');
    await expect(languageForDocument(fakeSupabase(null, { message: 'boom' }), 'quote', id)).resolves.toBe('en');
    await expect(languageForDocument({ from: () => { throw new Error('x'); } }, 'quote', id)).resolves.toBe('en');
    await expect(languageForDocument({} as never, 'quote', id)).resolves.toBe('en');
  });
});
