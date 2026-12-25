import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import Twilio from 'twilio';
import { resolveCustomerLanguage, normalizeLanguage } from '@/lib/languages';
import { translate, formatMoney, formatDate } from '@/lib/customer-i18n';
import { requireCompanyMember } from '@/lib/company-member';

export const dynamic = 'force-dynamic';

// Lazy initialization
let twilioClient = null;
let supabaseInstance = null;

function getTwilioClient() {
  if (!twilioClient) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    if (!accountSid || !authToken) {
      return null;
    }
    twilioClient = Twilio(accountSid, authToken);
  }
  return twilioClient;
}

function getSupabase() {
  if (!supabaseInstance) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('Supabase not configured');
    supabaseInstance = createClient(url, key);
  }
  return supabaseInstance;
}

// Format phone to E.164
function formatPhone(phone) {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith('1')) return `+${digits}`;
  return phone.startsWith('+') ? phone : `+${digits}`;
}

// SMS Templates
//
// Customer templates go out in the customer's language (customers.preferred_language,
// else the company's, else English) — text in messages/<lang>/customer-sms.json.
// worker_assignment and custom are staff/free text and are sent as given.
const sms = (lang, key, vars) => translate(lang, `customerSms.${key}`, vars);

// "15-20" → "15-20 minutes" / "15-20 minutos". Older callers send the English
// phrase "15-20 minutes"; read the numbers back out of it.
function etaText(data, lang) {
  const raw = data.estimatedArrivalMinutes || (String(data.estimatedArrival || '').match(/^(\d+\s*-\s*\d+|\d+)\s*min(ute)?s?$/i) || [])[1];
  return raw ? sms(lang, 'minutes', { minutes: String(raw).replace(/\s/g, '') }) : data.estimatedArrival;
}

const TEMPLATES = {
  booking_confirmation: (data, lang) =>
    sms(lang, 'bookingConfirmed', { name: data.customerName, service: data.serviceName, company: data.companyName, date: data.date, time: data.time }),

  booking_reminder: (data, lang) =>
    sms(lang, 'bookingReminder', { name: data.customerName, service: data.serviceName, company: data.companyName, date: data.date, time: data.time }),

  job_complete: (data, lang) =>
    data.reviewLink
      ? sms(lang, 'jobCompleteWithLink', { name: data.customerName, company: data.companyName, link: data.reviewLink })
      : sms(lang, 'jobComplete', { name: data.customerName, company: data.companyName }),

  running_late: (data, lang) =>
    sms(lang, 'runningLate', { name: data.customerName, company: data.companyName, eta: etaText(data, lang) }),

  worker_assignment: (data) =>
    `Hi ${data.workerName}! New job assigned: ${data.customerName} at ${data.address}, ${data.time}. Check the app for details.`,

  quote_sent: (data, lang) =>
    sms(lang, 'quoteSent', { name: data.customerName, company: data.companyName, link: data.quoteLink }),

  invoice_sent: (data, lang) =>
    sms(lang, 'invoiceSent', { name: data.customerName, company: data.companyName, link: data.invoiceLink }),

  // Payment reminder for an open invoice. amount is a number, dueDate YYYY-MM-DD.
  invoice_reminder: (data, lang) =>
    data.dueDate
      ? sms(lang, 'invoiceReminderDue', {
          name: data.customerName, invoice: data.invoiceNumber,
          amount: formatMoney(data.amount, lang), date: formatDate(data.dueDate, lang),
        })
      : sms(lang, 'invoiceReminder', { name: data.customerName, invoice: data.invoiceNumber, amount: formatMoney(data.amount, lang) }),

  custom: (data) => data.message,
};

// Placeholder names callers send when they have none — replaced by the real
// name from the database when we have it, or a translated fallback.
const PLACEHOLDER_CUSTOMER = ['Customer', 'there'];
const PLACEHOLDER_COMPANY = ['Our team', 'us'];

export async function POST(request) {
  try {
    const body = await request.json();
    const { to, template, customMessage, customerId } = body;

    // Texts go out from our number and on our bill, so only a signed-in team
    // member may send one, and only for their own company.
    const member = await requireCompanyMember(request, body.companyId);
    if (member.error) return member.error;
    const { companyId } = member;

    let data = body.data || {};
    // Language for customer templates: an explicit `lang`, else the customer's.
    let lang = normalizeLanguage(body.lang) || 'en';

    // Validate required fields
    if (!to) {
      return NextResponse.json({ error: 'Phone number required' }, { status: 400 });
    }

    if (!template && !customMessage) {
      return NextResponse.json({ error: 'Template or customMessage required' }, { status: 400 });
    }

    // Check SMS consent if customerId is provided (customer-facing messages)
    if (customerId) {
      try {
        const supabase = getSupabase();
        const { data: customer } = await supabase
          .from('customers')
          .select('company_id, sms_consent, name, preferred_language, company:companies(name, preferred_language)')
          .eq('id', customerId)
          .single();

        if (customer?.company_id && customer.company_id !== companyId) {
          return NextResponse.json({ error: 'Customer not found' }, { status: 404 });
        }

        if (customer && !customer.sms_consent) {
          return NextResponse.json(
            { error: 'Customer has not opted in to receive text messages', code: 'NO_SMS_CONSENT' },
            { status: 403 }
          );
        }

        if (customer) {
          const company = Array.isArray(customer.company) ? customer.company[0] : customer.company;
          if (!normalizeLanguage(body.lang)) lang = resolveCustomerLanguage(customer, company);
          data = {
            ...data,
            customerName:
              !data.customerName || PLACEHOLDER_CUSTOMER.includes(data.customerName)
                ? customer.name || data.customerName
                : data.customerName,
            companyName:
              !data.companyName || PLACEHOLDER_COMPANY.includes(data.companyName)
                ? company?.name || data.companyName
                : data.companyName,
          };
        }
      } catch {
        // If consent check fails (e.g. column doesn't exist yet), log and continue
        console.log('SMS consent check skipped for customer:', customerId);
      }
    }

    // Get Twilio client
    const client = getTwilioClient();
    const messagingServiceSid = process.env.TWILIO_MESSAGING_SERVICE_SID;
    const fromNumber = process.env.TWILIO_PHONE_NUMBER;

    if (!client || (!messagingServiceSid && !fromNumber)) {
      return NextResponse.json({ error: 'Twilio SMS service is not configured' }, { status: 500 });
    }

    // Build message from template or custom
    let messageBody;
    if (customMessage) {
      messageBody = customMessage;
    } else if (TEMPLATES[template]) {
      const localized = {
        ...data,
        customerName: !data.customerName || PLACEHOLDER_CUSTOMER.includes(data.customerName)
          ? (lang === 'en' ? data.customerName || 'there' : sms(lang, 'fallback.name')) : data.customerName,
        companyName: !data.companyName || PLACEHOLDER_COMPANY.includes(data.companyName)
          ? (lang === 'en' ? data.companyName || 'Our team' : sms(lang, 'fallback.team')) : data.companyName,
      };
      messageBody = TEMPLATES[template](template === 'worker_assignment' || template === 'custom' ? data : localized, lang);
    } else {
      return NextResponse.json({ error: `Unknown template: ${template}` }, { status: 400 });
    }

    // Send SMS — prefer Messaging Service SID (A2P 10DLC campaign) over raw phone number
    const smsParams = {
      body: messageBody,
      to: formatPhone(to),
    };

    if (messagingServiceSid) {
      smsParams.messagingServiceSid = messagingServiceSid;
    } else {
      smsParams.from = fromNumber;
    }

    const message = await client.messages.create(smsParams);

    // Log the SMS if we have a company ID
    if (companyId) {
      try {
        const supabase = getSupabase();
        const { error: logError } = await supabase.from('sms_logs').insert({
          company_id: companyId,
          to_phone: formatPhone(to),
          message: messageBody,
          template: template || 'custom',
          status: 'sent',
          twilio_sid: message.sid,
        });
        if (logError) {
          // Don't fail if logging fails - sms_logs table may not exist yet
          console.log('SMS log insert skipped:', logError.message);
        }
      } catch (logErr) {
        console.log('SMS log insert skipped:', logErr.message);
      }
    }

    return NextResponse.json({
      success: true,
      messageId: message.sid,
      status: message.status,
    });

  } catch (error) {
    console.error('SMS API error:', error);

    // Handle specific Twilio errors
    if (error.code === 21211) {
      return NextResponse.json({ error: 'Invalid phone number format' }, { status: 400 });
    }
    if (error.code === 21608) {
      return NextResponse.json({ error: 'Phone number not verified for trial account' }, { status: 400 });
    }

    return NextResponse.json(
      { error: 'Failed to send SMS', details: error.message },
      { status: 500 }
    );
  }
}

// GET endpoint to check Twilio configuration status
export async function GET() {
  const configured = !!(
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    (process.env.TWILIO_MESSAGING_SERVICE_SID || process.env.TWILIO_PHONE_NUMBER)
  );

  return NextResponse.json({
    configured,
    a2pCampaignActive: !!process.env.TWILIO_MESSAGING_SERVICE_SID,
    templates: Object.keys(TEMPLATES),
  });
}
