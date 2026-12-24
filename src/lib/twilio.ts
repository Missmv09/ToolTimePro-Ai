// Twilio SMS Service
// Configure with environment variables:
// - TWILIO_ACCOUNT_SID
// - TWILIO_AUTH_TOKEN
// - TWILIO_PHONE_NUMBER
// - TWILIO_MESSAGING_SERVICE_SID (preferred — routes through verified A2P 10DLC campaign)

import Twilio from 'twilio';
import { translate, formatMoney } from './customer-i18n';

// Lazy initialization to prevent build-time errors
let twilioClient: ReturnType<typeof Twilio> | null = null;

export function getTwilioClient() {
  if (!twilioClient) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;

    if (!accountSid || !authToken) {
      throw new Error('Twilio credentials not configured. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.');
    }

    twilioClient = Twilio(accountSid, authToken);
  }
  return twilioClient;
}

export function getTwilioPhoneNumber(): string {
  const phoneNumber = process.env.TWILIO_PHONE_NUMBER;
  if (!phoneNumber) {
    throw new Error('TWILIO_PHONE_NUMBER not configured');
  }
  return phoneNumber;
}

// Format phone number to E.164 format for Twilio
export function formatPhoneNumber(phone: string): string {
  // Remove all non-digit characters
  const digits = phone.replace(/\D/g, '');

  // If it's a 10-digit US number, add +1
  if (digits.length === 10) {
    return `+1${digits}`;
  }

  // If it already has country code
  if (digits.length === 11 && digits.startsWith('1')) {
    return `+${digits}`;
  }

  // Return as-is with + prefix if not already present
  return phone.startsWith('+') ? phone : `+${digits}`;
}

export interface SendSMSOptions {
  to: string;
  body: string;
  from?: string;
}

export interface SMSResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export function getMessagingServiceSid(): string | undefined {
  return process.env.TWILIO_MESSAGING_SERVICE_SID || undefined;
}

export async function sendSMS(options: SendSMSOptions): Promise<SMSResult> {
  try {
    const client = getTwilioClient();
    const messagingServiceSid = getMessagingServiceSid();

    // Prefer Messaging Service SID (A2P 10DLC campaign) over raw phone number
    const to = formatPhoneNumber(options.to);

    const message = messagingServiceSid
      ? await client.messages.create({
          body: options.body,
          to,
          messagingServiceSid,
        })
      : await client.messages.create({
          body: options.body,
          to,
          from: options.from || getTwilioPhoneNumber(),
        });

    return {
      success: true,
      messageId: message.sid,
    };
  } catch (error) {
    console.error('Twilio SMS error:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to send SMS',
    };
  }
}

// SMS Templates
//
// Customer texts go out in the customer's language: pass `lang` (from
// resolveCustomerLanguage(customer, company)). Words live in
// messages/<lang>/customer-sms.json; money is formatted for the same locale.
// Omitting `lang` sends English, as before.
type Lang = { lang?: string | null };

const sms = (lang: string | null | undefined, key: string, vars: Record<string, unknown>) =>
  translate(lang || 'en', `customerSms.${key}`, vars);

export const SMS_TEMPLATES = {
  bookingConfirmation: (data: {
    customerName: string;
    serviceName: string;
    date: string;
    time: string;
    companyName: string;
  } & Lang) => sms(data.lang, 'bookingConfirmation', {
    name: data.customerName, service: data.serviceName, company: data.companyName, date: data.date, time: data.time,
  }),

  bookingReminder: (data: {
    customerName: string;
    serviceName: string;
    date: string;
    time: string;
    companyName: string;
  } & Lang) => sms(data.lang, 'bookingReminder', {
    name: data.customerName, service: data.serviceName, company: data.companyName, date: data.date, time: data.time,
  }),

  jobComplete: (data: {
    customerName: string;
    companyName: string;
    reviewLink?: string;
  } & Lang) => data.reviewLink
    ? sms(data.lang, 'jobCompleteWithLink', { name: data.customerName, company: data.companyName, link: data.reviewLink })
    : sms(data.lang, 'jobComplete', { name: data.customerName, company: data.companyName }),

  // Staff-facing: stays English.
  workerAssignment: (data: {
    workerName: string;
    customerName: string;
    address: string;
    time: string;
  }) => `Hi ${data.workerName}! New job assigned: ${data.customerName} at ${data.address}, ${data.time}. Check the app for details.`,

  paymentReceipt: (data: {
    customerName: string;
    companyName: string;
    amount: number;
    invoiceNumber: string;
    receiptLink: string;
  } & Lang) => sms(data.lang, 'paymentReceipt', {
    name: data.customerName, company: data.companyName, amount: formatMoney(data.amount, data.lang || 'en'),
    invoice: data.invoiceNumber, link: data.receiptLink,
  }),

  depositReceipt: (data: {
    customerName: string;
    companyName: string;
    amount: number;
    balanceDue: number;
    invoiceNumber: string;
    receiptLink: string;
  } & Lang) => sms(data.lang, 'depositReceipt', {
    name: data.customerName, company: data.companyName, amount: formatMoney(data.amount, data.lang || 'en'),
    balance: formatMoney(data.balanceDue, data.lang || 'en'), invoice: data.invoiceNumber, link: data.receiptLink,
  }),

  reviewRequest: (data: {
    customerName: string;
    companyName: string;
    reviewLink?: string;
    platformLabel?: string;
  } & Lang) => data.reviewLink
    ? data.platformLabel
      ? sms(data.lang, 'reviewRequestWithPlatform', { name: data.customerName, company: data.companyName, platform: data.platformLabel, link: data.reviewLink })
      : sms(data.lang, 'reviewRequestWithLink', { name: data.customerName, company: data.companyName, link: data.reviewLink })
    : sms(data.lang, 'reviewRequest', { name: data.customerName, company: data.companyName }),

  runningLate: (data: {
    customerName: string;
    companyName: string;
    estimatedArrival: string;
  } & Lang) => sms(data.lang, 'runningLate', { name: data.customerName, company: data.companyName, eta: data.estimatedArrival }),
};
