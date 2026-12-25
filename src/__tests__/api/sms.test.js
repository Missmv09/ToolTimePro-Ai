/**
 * @jest-environment node
 */

/**
 * Tests for /api/sms route
 * Validates SMS sending, templates, phone formatting, and error handling
 */

const mockMessageCreate = jest.fn();
const mockSingle = jest.fn();

jest.mock('twilio', () => {
  return jest.fn(() => ({
    messages: { create: mockMessageCreate },
  }));
});

jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    from: jest.fn((table) => {
      if (table === 'customers') {
        return {
          select: jest.fn(() => ({
            eq: jest.fn(() => ({
              single: mockSingle,
            })),
          })),
        };
      }
      // sms_logs or other tables
      return {
        insert: jest.fn().mockReturnValue({
          catch: jest.fn(),
        }),
      };
    }),
  })),
}));

// Who is signed in: a member of company co-1 whose record holds the real name
// and email. Set to null for a request with no valid session.
const MEMBER = { user: { id: 'user-1' }, companyId: 'co-1', company: { name: 'Green Valley Landscaping', email: 'owner@greenvalley.example' }, supabase: {} };
let mockMember = MEMBER;
jest.mock('@/lib/company-member', () => ({
  requireCompanyMember: async (_request, requestedCompanyId) => {
    const { NextResponse } = require('next/server');
    if (!mockMember) return { error: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
    if (requestedCompanyId && requestedCompanyId !== mockMember.companyId) {
      return { error: NextResponse.json({ error: 'Not allowed for this company' }, { status: 403 }) };
    }
    return mockMember;
  },
}));
afterEach(() => { mockMember = MEMBER; });

process.env.TWILIO_ACCOUNT_SID = 'ACtest123';
process.env.TWILIO_AUTH_TOKEN = 'test_token';
process.env.TWILIO_PHONE_NUMBER = '+15555555555';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-key';

const { POST, GET } = require('@/app/api/sms/route');

function makePostRequest(body) {
  return new Request('http://localhost/api/sms', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

describe('/api/sms', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockMessageCreate.mockResolvedValue({ sid: 'SM123', status: 'sent' });
    mockSingle.mockResolvedValue({ data: { sms_consent: true } });
  });

  describe('POST - who may send', () => {
    it('refuses a request without a signed-in team member', async () => {
      mockMember = null;
      const res = await POST(makePostRequest({ to: '5551234567', customMessage: 'hi' }));
      expect(res.status).toBe(401);
      expect(mockMessageCreate).not.toHaveBeenCalled();
    });

    it("refuses another company's id", async () => {
      const res = await POST(makePostRequest({ to: '5551234567', customMessage: 'hi', companyId: 'co-2' }));
      expect(res.status).toBe(403);
      expect(mockMessageCreate).not.toHaveBeenCalled();
    });

    it("refuses another company's customer", async () => {
      mockSingle.mockResolvedValue({ data: { company_id: 'co-2', sms_consent: true } });
      const res = await POST(makePostRequest({ to: '5551234567', customMessage: 'hi', customerId: 'c-9' }));
      expect(res.status).toBe(404);
      expect(mockMessageCreate).not.toHaveBeenCalled();
    });
  });

  describe('POST - Send SMS', () => {
    it('sends a booking confirmation SMS', async () => {
      const request = makePostRequest({
        to: '5551234567',
        template: 'booking_confirmation',
        data: {
          customerName: 'John',
          serviceName: 'Lawn Care',
          companyName: 'GreenCo',
          date: '2024-03-15',
          time: '10:00 AM',
        },
      });

      const response = await POST(request);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(body.messageId).toBe('SM123');
      expect(mockMessageCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          to: '+15551234567',
          from: '+15555555555',
          body: expect.stringContaining('John'),
        })
      );
    });

    it('sends a custom message', async () => {
      const request = makePostRequest({
        to: '5551234567',
        customMessage: 'Hello from Task Iguana!',
      });

      const response = await POST(request);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockMessageCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          body: 'Hello from Task Iguana!',
        })
      );
    });

    it('returns 400 when no phone number provided', async () => {
      const request = makePostRequest({ template: 'booking_confirmation' });
      const response = await POST(request);

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe('Phone number required');
    });

    it('returns 400 when no template or custom message', async () => {
      const request = makePostRequest({ to: '5551234567' });
      const response = await POST(request);

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe('Template or customMessage required');
    });

    it('returns 400 for unknown template', async () => {
      const request = makePostRequest({
        to: '5551234567',
        template: 'nonexistent_template',
      });
      const response = await POST(request);

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toContain('Unknown template');
    });

    it('formats 10-digit phone to E.164', async () => {
      const request = makePostRequest({
        to: '7651234567',
        customMessage: 'test',
      });
      await POST(request);

      expect(mockMessageCreate).toHaveBeenCalledWith(
        expect.objectContaining({ to: '+17651234567' })
      );
    });

    it('formats 11-digit phone starting with 1', async () => {
      const request = makePostRequest({
        to: '17651234567',
        customMessage: 'test',
      });
      await POST(request);

      expect(mockMessageCreate).toHaveBeenCalledWith(
        expect.objectContaining({ to: '+17651234567' })
      );
    });

    it('handles Twilio invalid number error', async () => {
      const error = new Error('Invalid number');
      error.code = 21211;
      mockMessageCreate.mockRejectedValue(error);

      const request = makePostRequest({
        to: '000',
        customMessage: 'test',
      });
      const response = await POST(request);

      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error).toBe('Invalid phone number format');
    });
  });

  describe('POST - SMS consent gating', () => {
    it('returns 403 when customer has not consented to SMS', async () => {
      mockSingle.mockResolvedValue({ data: { sms_consent: false } });

      const request = makePostRequest({
        to: '5551234567',
        customMessage: 'Your quote is ready!',
        customerId: 'cust-123',
      });
      const response = await POST(request);
      const body = await response.json();

      expect(response.status).toBe(403);
      expect(body.code).toBe('NO_SMS_CONSENT');
      expect(body.error).toContain('not opted in');
      expect(mockMessageCreate).not.toHaveBeenCalled();
    });

    it('sends SMS when customer has consented', async () => {
      mockSingle.mockResolvedValue({ data: { sms_consent: true } });

      const request = makePostRequest({
        to: '5551234567',
        customMessage: 'Your quote is ready!',
        customerId: 'cust-456',
      });
      const response = await POST(request);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockMessageCreate).toHaveBeenCalled();
    });

    it('skips consent check when no customerId is provided', async () => {
      const request = makePostRequest({
        to: '5551234567',
        customMessage: 'Internal notification',
      });
      const response = await POST(request);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockSingle).not.toHaveBeenCalled();
    });

    it('continues sending if consent check throws (graceful fallback)', async () => {
      mockSingle.mockRejectedValue(new Error('column does not exist'));

      const request = makePostRequest({
        to: '5551234567',
        customMessage: 'Your quote is ready!',
        customerId: 'cust-789',
      });
      const response = await POST(request);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockMessageCreate).toHaveBeenCalled();
    });

    it('continues sending if customer not found in database', async () => {
      mockSingle.mockResolvedValue({ data: null });

      const request = makePostRequest({
        to: '5551234567',
        customMessage: 'Your quote is ready!',
        customerId: 'nonexistent',
      });
      const response = await POST(request);
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.success).toBe(true);
      expect(mockMessageCreate).toHaveBeenCalled();
    });
  });

  describe('Customer language', () => {
    const spanishCustomer = {
      sms_consent: true,
      name: 'María López',
      preferred_language: 'es',
      company: { name: 'Plomería Ruiz', preferred_language: 'en' },
    };
    const sentBody = () => mockMessageCreate.mock.calls[0][0].body;

    it('sends the quote text in Spanish, with the real names instead of placeholders', async () => {
      mockSingle.mockResolvedValue({ data: spanishCustomer });
      await POST(makePostRequest({
        to: '5551234567',
        template: 'quote_sent',
        data: { customerName: 'Customer', companyName: 'Our team', quoteLink: 'https://x/quote/1' },
        customerId: 'c1',
      }));
      expect(sentBody()).toBe('Hola María López, ¡tu cotización de Plomería Ruiz está lista! Puedes verla aquí: https://x/quote/1');
    });

    it('sends the invoice payment reminder in Spanish with es-US money and date', async () => {
      mockSingle.mockResolvedValue({ data: spanishCustomer });
      await POST(makePostRequest({
        to: '5551234567',
        template: 'invoice_reminder',
        data: { customerName: 'María López', invoiceNumber: 'INV-7', amount: 1234.5, dueDate: '2026-03-05' },
        customerId: 'c1',
      }));
      expect(sentBody()).toBe('Hola María López, te recordamos amablemente que la factura INV-7 por $1,234.50 vence el 5 de marzo de 2026. Si tienes alguna pregunta, contáctanos.');
    });

    it('words the running-late ETA in Spanish', async () => {
      mockSingle.mockResolvedValue({ data: spanishCustomer });
      await POST(makePostRequest({
        to: '5551234567',
        template: 'running_late',
        data: { customerName: 'María López', companyName: 'Plomería Ruiz', estimatedArrival: '15-20 minutes' },
        customerId: 'c1',
      }));
      expect(sentBody()).toContain('15-20 minutos');
      expect(sentBody()).toContain('va un poco retrasado');
    });

    it('falls back to the company language when the customer has none', async () => {
      mockSingle.mockResolvedValue({ data: { ...spanishCustomer, preferred_language: null, company: { name: 'Acme', preferred_language: 'es' } } });
      await POST(makePostRequest({
        to: '5551234567', template: 'invoice_sent',
        data: { customerName: 'María', companyName: 'Acme', invoiceLink: 'https://x/i/1' }, customerId: 'c1',
      }));
      expect(sentBody()).toContain('tu factura de Acme está lista');
    });

    it('keeps English templates exactly as before for English customers', async () => {
      mockSingle.mockResolvedValue({ data: { ...spanishCustomer, name: 'Mary', preferred_language: 'en' } });
      await POST(makePostRequest({
        to: '5551234567', template: 'invoice_sent',
        data: { customerName: 'Mary', companyName: 'Acme', invoiceLink: 'https://x/i/1' }, customerId: 'c1',
      }));
      expect(sentBody()).toBe('Hi Mary, your invoice from Acme is ready. Pay here: https://x/i/1');
    });

    it('still refuses a Spanish customer who opted out', async () => {
      mockSingle.mockResolvedValue({ data: { ...spanishCustomer, sms_consent: false } });
      const res = await POST(makePostRequest({ to: '5551234567', template: 'quote_sent', data: {}, customerId: 'c1' }));
      expect(res.status).toBe(403);
      expect(mockMessageCreate).not.toHaveBeenCalled();
    });
  });

  describe('GET - Configuration status', () => {
    it('returns configured status and template list', async () => {
      const response = await GET();
      const body = await response.json();

      expect(body.configured).toBe(true);
      expect(body.templates).toContain('booking_confirmation');
      expect(body.templates).toContain('booking_reminder');
      expect(body.templates).toContain('quote_sent');
      expect(body.templates).toContain('invoice_sent');
      expect(body.templates).toContain('custom');
    });
  });
});
