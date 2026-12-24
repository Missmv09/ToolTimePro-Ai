// Automatic payment reminders for overdue invoices.
//
// Backs the "auto-send payment reminders" switch on the cash_flow_alert Jenny
// action. Before this existed the switch only changed the wording of the
// owner's alert and no customer was ever contacted.
//
// Rules, kept deliberately close to the quote follow-up rules:
//   - text only, and only to customers with a phone number AND sms_consent
//     (the same checks the manual "Send Reminder" button makes)
//   - only during the company's daytime (9am-7pm local, shared with quotes)
//   - one reminder per entry in reminder_intervals_days (default 1, 7, 14
//     days past due), never two in one run, never more than the list allows
//   - every reminder is written to jenny_action_log, which is also how we
//     count the reminders already sent; nothing is logged as sent if Twilio
//     did not accept the message, so an outage does not burn a reminder

import type { SupabaseClient } from '@supabase/supabase-js';
import { sendSMS } from '@/lib/twilio';
import { resolveCustomerLanguage } from '@/lib/languages';
import { translate } from '@/lib/customer-i18n';
import {
  isWithinSendWindow,
  formatMoney,
  siteBaseUrl,
  type ReminderCustomer,
  type ReminderCompany,
} from '@/lib/quote-reminder';

const DAY_MS = 86400000;

export const DEFAULT_INVOICE_REMINDER_INTERVALS = [1, 7, 14];
export const MAX_INVOICE_REMINDERS = 5;
export const MAX_INVOICE_REMINDERS_PER_RUN = 25;

export interface OverdueInvoice {
  id: string;
  invoice_number?: string | null;
  total: number | string | null;
  amount_paid?: number | string | null;
  due_date: string;
  customer: ReminderCustomer | ReminderCustomer[] | null;
}

export type InvoiceReminderSkipReason = 'paid' | 'max_reminders' | 'too_soon' | 'no_channel';

/** Clean the owner's interval list so a hand-edited row cannot spam. */
export function resolveInvoiceReminderIntervals(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [...DEFAULT_INVOICE_REMINDER_INTERVALS];
  const days = raw
    .map((v) => Math.floor(Number(v)))
    .filter((n) => Number.isFinite(n) && n >= 0 && n <= 365);
  const unique = Array.from(new Set(days)).sort((a, b) => a - b).slice(0, MAX_INVOICE_REMINDERS);
  return unique.length > 0 ? unique : [...DEFAULT_INVOICE_REMINDER_INTERVALS];
}

export function invoiceCustomer(invoice: OverdueInvoice): ReminderCustomer | null {
  if (!invoice.customer) return null;
  return Array.isArray(invoice.customer) ? invoice.customer[0] || null : invoice.customer;
}

export function invoiceBalance(invoice: OverdueInvoice): number {
  return (Number(invoice.total) || 0) - (Number(invoice.amount_paid) || 0);
}

export function invoiceLabel(invoice: Pick<OverdueInvoice, 'id' | 'invoice_number'>): string {
  return invoice.invoice_number || `INV-${invoice.id.slice(0, 8)}`;
}

/** Whole days past a date-only due date (0 on the due date itself). */
export function daysPastDue(dueDate: string, now: Date = new Date()): number {
  const due = new Date(`${dueDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(due.getTime())) return 0;
  return Math.floor((now.getTime() - due.getTime()) / DAY_MS);
}

/**
 * Is this invoice due for its next automatic reminder?
 *
 * `sentAt` holds the times of the reminders already sent. The Nth reminder
 * goes out once the invoice is intervals[N] days past due AND at least the
 * gap between intervals[N-1] and intervals[N] has passed since the last one,
 * so an invoice that was already long overdue when the switch was turned on
 * gets one reminder now and the rest spaced out, not three in a row.
 */
export function invoiceReminderDue(
  invoice: OverdueInvoice,
  intervals: number[],
  sentAt: string[],
  now: Date = new Date(),
): { due: true; reminderNumber: number } | { due: false; reason: InvoiceReminderSkipReason } {
  if (invoiceBalance(invoice) <= 0) return { due: false, reason: 'paid' };

  const count = sentAt.length;
  if (count >= intervals.length) return { due: false, reason: 'max_reminders' };

  if (daysPastDue(invoice.due_date, now) < intervals[count]) return { due: false, reason: 'too_soon' };

  if (count > 0) {
    const gap = Math.max(1, intervals[count] - intervals[count - 1]);
    const last = Math.max(...sentAt.map((s) => new Date(s).getTime()).filter((t) => Number.isFinite(t)));
    if (Number.isFinite(last) && now.getTime() - last < gap * DAY_MS) return { due: false, reason: 'too_soon' };
  }

  const customer = invoiceCustomer(invoice);
  if (!customer?.phone || customer.sms_consent !== true) return { due: false, reason: 'no_channel' };

  return { due: true, reminderNumber: count + 1 };
}

export function invoiceReminderText(args: {
  customerName: string;
  companyName: string;
  invoiceLabel: string;
  balance: number;
  link: string;
  companyPhone?: string | null;
  /** The customer's language (resolveCustomerLanguage); English when omitted. */
  lang?: string;
}): string {
  const lang = args.lang || 'en';
  return translate(lang, args.companyPhone ? 'customerSms.invoiceAutoReminderWithPhone' : 'customerSms.invoiceAutoReminder', {
    name: args.customerName,
    company: args.companyName,
    invoice: args.invoiceLabel,
    amount: formatMoney(args.balance, lang),
    link: args.link,
    phone: args.companyPhone,
  });
}

export interface SendInvoiceRemindersArgs {
  supabase: SupabaseClient;
  companyId: string;
  config: Record<string, unknown>;
  invoices: OverdueInvoice[];
  now?: Date;
  baseUrl?: string;
}

/**
 * Text every overdue invoice that is due for a reminder. Returns how many
 * reminders went out. Does nothing outside the company's daytime.
 */
export async function sendInvoiceAutoReminders(args: SendInvoiceRemindersArgs): Promise<number> {
  const { supabase, companyId, invoices } = args;
  const now = args.now || new Date();
  if (!invoices.length) return 0;

  const { data: company, error: companyError } = await supabase
    .from('companies')
    .select('id, name, phone, timezone, preferred_language')
    .eq('id', companyId)
    .single();
  if (companyError || !company) return 0;
  const co = company as ReminderCompany;
  if (!isWithinSendWindow(now, co.timezone)) return 0;

  const intervals = resolveInvoiceReminderIntervals(args.config.reminder_intervals_days);

  const { data: logs, error: logsError } = await supabase
    .from('jenny_action_log')
    .select('target_id, created_at, metadata')
    .eq('company_id', companyId)
    .eq('action_type', 'cash_flow_alert')
    .in('target_id', invoices.map((i) => i.id));
  if (logsError) {
    // Without the history we cannot tell what was already sent; skip rather than risk a double text.
    console.error(`[invoice-reminder] could not read reminder history: ${logsError.message}`);
    return 0;
  }

  const sentByInvoice = new Map<string, string[]>();
  for (const row of (logs || []) as { target_id: string; created_at: string; metadata: Record<string, unknown> | null }[]) {
    if (row.metadata?.reminder_sent !== true) continue;
    const list = sentByInvoice.get(row.target_id) || [];
    list.push(row.created_at);
    sentByInvoice.set(row.target_id, list);
  }

  const baseUrl = (args.baseUrl || siteBaseUrl()).replace(/\/$/, '');
  let sent = 0;

  for (const invoice of invoices) {
    if (sent >= MAX_INVOICE_REMINDERS_PER_RUN) break;
    const verdict = invoiceReminderDue(invoice, intervals, sentByInvoice.get(invoice.id) || [], now);
    if (!verdict.due) continue;

    const customer = invoiceCustomer(invoice)!;
    const lang = resolveCustomerLanguage(customer, co);
    const customerName = customer.name || translate(lang, 'customerSms.fallback.name');
    const balance = invoiceBalance(invoice);
    const label = invoiceLabel(invoice);
    const link = `${baseUrl}/invoice/${invoice.id}`;

    const res = await sendSMS({
      to: customer.phone as string,
      body: invoiceReminderText({
        customerName,
        companyName: co.name || translate(lang, 'customerSms.fallback.team'),
        invoiceLabel: label,
        balance,
        link,
        companyPhone: co.phone,
        lang,
      }),
    });
    if (!res.success) {
      console.error(`[invoice-reminder] SMS failed for invoice ${invoice.id}: ${res.error || 'unknown error'}`);
      continue;
    }

    sent++;
    const { error: logError } = await supabase.from('jenny_action_log').insert({
      company_id: companyId,
      action_type: 'cash_flow_alert',
      title: `Payment reminder ${verdict.reminderNumber} of ${intervals.length} sent to ${customerName} for invoice ${label} (${formatMoney(balance)})`,
      description: `Jenny texted ${customerName} a friendly reminder about the ${formatMoney(balance)} still open on invoice ${label}, ${daysPastDue(invoice.due_date, now)} days past due.`,
      status: 'executed',
      target_id: invoice.id,
      target_type: 'invoice',
      target_name: `Invoice ${label}`,
      amount: balance,
      metadata: { reminder_sent: true, reminder_number: verdict.reminderNumber, channel: 'sms', balance },
      executed_at: now.toISOString(),
    });
    if (logError) {
      // The customer was texted; without this row the next run could text again, so say so loudly.
      console.error(`[invoice-reminder] sent reminder for invoice ${invoice.id} but failed to log it: ${logError.message}`);
    }
  }

  return sent;
}
