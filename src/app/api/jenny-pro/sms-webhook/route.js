import { createClient } from '@supabase/supabase-js';
import { runJennyAgent } from '@/lib/jenny-sms-agent';
import { createBooking } from '@/lib/booking-core';
import {
  classifyKeyword,
  detectCustomerLanguage,
  detectLanguage,
  isCarrierHandledStop,
  keywordLanguage,
  rememberCustomerLanguage,
  resolveReplyLanguage,
  t,
} from '@/lib/jenny-language';
import { notifyOperatorInApp, notifyOperatorSMS } from '@/lib/jenny-notify';
import { resolveCompanyByNumber } from '@/lib/jenny-company';
import { getUpcomingBookings, isDuplicate, rescheduleBooking, cancelBooking } from '@/lib/jenny-bookings';
import { draftQuoteForBooking } from '@/lib/jenny-draft-quote';
import { isHumanTakeoverActive } from '@/lib/jenny-inbox';
import { findQuoteInPlay, handleQuoteReply } from '@/lib/quote-reply';

export const dynamic = 'force-dynamic';

// Health check — lets a browser or a webhook validator confirm the endpoint is
// live (returns 200) without triggering the booking flow. Twilio always POSTs.
export async function GET() {
  return new Response('Jenny SMS webhook is live. Twilio sends inbound messages here via POST.', {
    status: 200,
    headers: { 'Content-Type': 'text/plain' },
  });
}

let supabaseInstance = null;

function getSupabase() {
  if (!supabaseInstance) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('Supabase not configured');
    supabaseInstance = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return supabaseInstance;
}

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function twiml(message) {
  const body = message
    ? `<Response><Message>${escapeXml(message)}</Message></Response>`
    : '<Response></Response>';
  return new Response(body, { status: 200, headers: { 'Content-Type': 'text/xml' } });
}

// Format a YYYY-MM-DD + HH:MM for a friendly confirmation line.
// The customer on file for an inbound number, if any (last 10 digits match).
async function findCustomerByPhone(supabase, companyId, from) {
  const cleanPhone = String(from || '').replace(/\D/g, '').slice(-10);
  if (cleanPhone.length < 7) return null;
  const { data } = await supabase
    .from('customers')
    .select('id, name, preferred_language')
    .eq('company_id', companyId)
    .or(`phone.ilike.%${cleanPhone}%`)
    .limit(1)
    .maybeSingle();
  return data || null;
}

function fmtDate(dateStr) {
  try {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en-US', {
      weekday: 'short', month: 'short', day: 'numeric',
    });
  } catch { return dateStr; }
}
function fmtTime(timeStr) {
  const [h, m] = String(timeStr).split(':');
  const hour = parseInt(h, 10);
  const ampm = hour >= 12 ? 'PM' : 'AM';
  return `${hour % 12 || 12}:${m || '00'} ${ampm}`;
}

/**
 * Twilio SMS webhook for Jenny Pro.
 *
 * Turns an inbound text into a booked job:
 *  1. Logs the message and maintains a conversation thread
 *  2. Honors STOP / START / HELP opt-out keywords (A2P 10DLC compliance)
 *  3. Escalates emergencies to the operator instead of booking
 *  4. Runs the AI booking agent (bilingual, auto-detects EN/ES) and replies
 *  5. Auto-books when she has all the details (if auto_booking is on) and
 *     notifies the operator
 *
 * Configure as the Twilio number's incoming-message webhook:
 *   POST https://yourdomain.com/api/jenny-pro/sms-webhook/  (keep the ending slash: next.config trailingSlash)
 */
export async function POST(request) {
  try {
    const formData = await request.formData();
    const from = formData.get('From');
    const body = (formData.get('Body') || '').toString().trim();
    const messageSid = formData.get('MessageSid');
    const to = formData.get('To');

    if (!from || !body) return twiml(null);

    const supabase = getSupabase();

    // Resolve which company owns this Twilio number (multi-tenant routing →
    // JENNY_COMPANY_ID pin). Unmapped numbers get no reply.
    const company = await resolveCompanyByNumber(supabase, to);
    if (!company) return twiml(null);
    const companyId = company.id;

    // Load per-company Jenny Pro config.
    const { data: settings } = await supabase
      .from('jenny_pro_settings')
      .select('*')
      .eq('company_id', companyId)
      .maybeSingle();

    // Find or create the active conversation for this customer.
    const { data: existing } = await supabase
      .from('jenny_sms_conversations')
      .select('id, message_count, language, human_takeover_until')
      .eq('company_id', companyId)
      .eq('customer_phone', from)
      .neq('status', 'resolved')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    let conversationId = existing?.id || null;
    let knownCustomer = null;

    if (existing) {
      await supabase
        .from('jenny_sms_conversations')
        .update({
          last_message: body,
          last_message_at: new Date().toISOString(),
          status: 'needs_response',
          message_count: (existing.message_count || 0) + 1,
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id);
    } else {
      const cleanPhone = from.replace(/\D/g, '').slice(-10);
      const { data: customer } = await supabase
        .from('customers')
        .select('id, name, preferred_language')
        .eq('company_id', companyId)
        .or(`phone.ilike.%${cleanPhone}%`)
        .limit(1)
        .maybeSingle();
      knownCustomer = customer || null;

      const { data: newConv } = await supabase
        .from('jenny_sms_conversations')
        .insert({
          company_id: companyId,
          customer_name: customer?.name || 'Unknown',
          customer_phone: from,
          last_message: body,
          last_message_at: new Date().toISOString(),
          status: 'needs_response',
          message_count: 1,
          source: 'inbound',
          language: detectLanguage(body),
        })
        .select('id')
        .single();
      conversationId = newConv?.id || null;
    }

    // Log the inbound message.
    if (conversationId) {
      await supabase.from('jenny_sms_messages').insert({
        conversation_id: conversationId,
        direction: 'inbound',
        body,
        twilio_sid: messageSid,
        status: 'received',
        sender: 'customer',
      });
    }

    const logOutbound = async (text) => {
      if (conversationId && text) {
        await supabase.from('jenny_sms_messages').insert({
          conversation_id: conversationId,
          direction: 'outbound',
          body: text,
          status: 'sent',
          sender: 'jenny',
        });
        await supabase
          .from('jenny_sms_conversations')
          .update({ last_message: text, last_message_at: new Date().toISOString() })
          .eq('id', conversationId);
      }
    };

    // ── Opt-out / opt-in / help keywords (compliance) ──────────────────────
    const keyword = classifyKeyword(body);
    // A Spanish keyword (ALTO, AYUDA) gets a Spanish answer.
    const kwLang = keywordLanguage(body) || resolveReplyLanguage(detectLanguage(body), settings?.language);
    if (keyword === 'stop') {
      // Mark the customer opted out; every customer text checks sms_consent.
      const cleanPhone = from.replace(/\D/g, '').slice(-10);
      await supabase
        .from('customers')
        .update({ sms_consent: false })
        .eq('company_id', companyId)
        .ilike('phone', `%${cleanPhone}%`);
      // Twilio auto-responds to (and blocks after) its own English keywords;
      // return empty then to avoid a double reply. It ignores ALTO and the
      // other Spanish words, so confirm those ourselves.
      if (isCarrierHandledStop(body)) return twiml(null);
      await logOutbound(t(kwLang).optOutConfirm);
      return twiml(t(kwLang).optOutConfirm);
    }
    if (keyword === 'help') {
      await logOutbound(t(kwLang).help);
      return twiml(t(kwLang).help);
    }

    // ── Reply to a quote reminder ──────────────────────────────────────────
    // If this customer was recently reminded about an open quote, read the
    // text as an answer to that quote before letting the booking agent have
    // it: a clear yes accepts, a clear no declines, anything else goes to the
    // owner as a question. Runs even during a human takeover so a "yes" is
    // never missed, but stays silent then so Jenny does not talk over the owner.
    const quoteCustomer = knownCustomer || (await findCustomerByPhone(supabase, companyId, from));

    // Remember the language they text in, if no one has set one for them yet
    // (the customer form's choice always wins).
    if (quoteCustomer && !quoteCustomer.preferred_language) {
      await rememberCustomerLanguage(supabase, quoteCustomer.id, detectCustomerLanguage(body));
    }

    if (quoteCustomer) {
      const quoteInPlay = await findQuoteInPlay(supabase, companyId, quoteCustomer.id);
      if (quoteInPlay) {
        const outcome = await handleQuoteReply({
          supabase,
          companyId,
          companyName: company.name || 'Our team',
          customer: quoteCustomer,
          quote: quoteInPlay,
          body,
          lang: kwLang,
        });
        const opLang = settings?.operator_language || 'en';
        const icon = outcome.intent === 'accept' ? '✅' : outcome.intent === 'decline' ? '❌' : '💬';
        await Promise.all([
          notifyOperatorSMS(settings?.escalation_phone, `${icon} ${outcome.ownerMessage}`),
          notifyOperatorInApp(supabase, {
            companyId,
            type: outcome.notificationType,
            title: outcome.ownerTitle,
            message: outcome.ownerMessage,
            link: outcome.ownerLink,
          }),
        ]);
        if (conversationId) {
          await supabase
            .from('jenny_sms_conversations')
            .update({
              last_intent: `quote_${outcome.intent}`,
              ...(outcome.intent === 'accept' || outcome.intent === 'decline' ? { status: 'resolved' } : {}),
            })
            .eq('id', conversationId);
        }
        if (isHumanTakeoverActive(existing)) return twiml(null);
        await logOutbound(outcome.reply);
        return twiml(outcome.reply);
      }
    }

    // ── Opt-in keyword (START / YES / UNSTOP) ──────────────────────────────
    // Checked after the quote reply so "yes" to a reminder is an acceptance;
    // without a quote in play it is the opt-in it always was.
    if (keyword === 'start') {
      await logOutbound(t(kwLang).optInConfirm);
      return twiml(t(kwLang).optInConfirm);
    }

    // ── Human takeover: the owner is driving this thread ───────────────────
    // They replied from the inbox recently, so Jenny stays quiet: log the text
    // (already done above), ping the owner, and send nothing back.
    if (isHumanTakeoverActive(existing)) {
      const opLang = settings?.operator_language || 'en';
      const who = knownCustomer?.name || existing?.customer_name || from;
      await Promise.all([
        notifyOperatorSMS(
          settings?.escalation_phone,
          `💬 ${who}: "${body.slice(0, 140)}" — reply in your Jenny inbox.`
        ),
        notifyOperatorInApp(supabase, {
          companyId,
          type: 'new_lead',
          title: opLang === 'es' ? 'Nuevo mensaje en tu bandeja' : 'New reply in your inbox',
          message: `${who}: ${body.slice(0, 140)}`,
          link: '/dashboard/jenny-pro?tab=conversations',
        }),
      ]);
      return twiml(null);
    }

    // ── Run the booking agent ──────────────────────────────────────────────
    // Build recent history for context (last ~10 messages).
    let history = [];
    if (conversationId) {
      const { data: msgs } = await supabase
        .from('jenny_sms_messages')
        .select('direction, body, created_at')
        .eq('conversation_id', conversationId)
        .order('created_at', { ascending: true })
        .limit(20);
      // Exclude the just-logged inbound (it's passed as `message`).
      const prior = (msgs || []).slice(0, -1).slice(-10);
      history = prior.map((m) => ({
        role: m.direction === 'inbound' ? 'user' : 'assistant',
        content: m.body,
      }));
    }

    // Jenny's awareness of this customer's existing appointments (prevents
    // duplicate bookings and lets her reschedule instead).
    const existingBookings = await getUpcomingBookings(supabase, companyId, from);

    const result = await runJennyAgent({
      supabase,
      companyId,
      settings,
      history,
      message: body,
      channel: 'sms',
      existingBookings,
    });

    // Persist language/intent on the conversation.
    if (conversationId) {
      await supabase
        .from('jenny_sms_conversations')
        .update({ language: result.language, last_intent: result.intent })
        .eq('id', conversationId);
    }

    // ── Emergency: escalate, don't book ────────────────────────────────────
    if (result.emergency) {
      await logOutbound(result.reply);
      const opLang = settings?.operator_language || 'en';
      await Promise.all([
        notifyOperatorSMS(
          settings?.escalation_phone,
          `🚨 URGENT: ${knownCustomer?.name || from} texted: "${body.slice(0, 120)}"`
        ),
        notifyOperatorInApp(supabase, {
          companyId,
          type: 'new_lead',
          title: opLang === 'es' ? 'Mensaje urgente' : 'Urgent message',
          message: `${knownCustomer?.name || from}: ${body.slice(0, 140)}`,
          link: '/dashboard/jenny-pro',
        }),
      ]);
      return twiml(result.reply);
    }

    // ── Cancellation — cancel the existing appointment ─────────────────────
    if (result.isCancellation && existingBookings.length) {
      const target = existingBookings[0];
      await cancelBooking(supabase, target.id);
      if (conversationId) {
        await supabase
          .from('jenny_sms_conversations')
          .update({ status: 'resolved', last_intent: 'cancellation' })
          .eq('id', conversationId);
      }
      const opLang = settings?.operator_language || 'en';
      await Promise.all([
        notifyOperatorSMS(
          settings?.escalation_phone,
          `❌ Jenny cancelled an appointment for ${knownCustomer?.name || from} (${target.title || 'job'} ${target.scheduled_date}).`
        ),
        notifyOperatorInApp(supabase, {
          companyId,
          type: 'new_lead',
          title: opLang === 'es' ? 'Cita cancelada' : 'Appointment cancelled',
          message:
            opLang === 'es'
              ? `Jenny canceló la cita de ${knownCustomer?.name || from} (${target.scheduled_date}).`
              : `Jenny cancelled ${knownCustomer?.name || from}'s appointment (${target.scheduled_date}).`,
          link: '/dashboard/dispatch',
        }),
      ]);
      await logOutbound(result.reply);
      return twiml(result.reply);
    }

    // ── Auto-book when ready (and enabled) ─────────────────────────────────
    const autoBookingOn = !settings || settings.auto_booking !== false;
    if (result.readyToBook && result.booking && autoBookingOn) {
      const b = result.booking;

      // ── Reschedule an existing appointment instead of duplicating ────────
      if (result.isReschedule && existingBookings.length) {
        const target = existingBookings[0];
        const r = await rescheduleBooking(supabase, target.id, {
          date: b.scheduledDate,
          time: b.scheduledTimeStart,
          durationMinutes: 60,
        });
        if (r.ok && conversationId) {
          await supabase
            .from('jenny_sms_conversations')
            .update({ booking_id: target.id, customer_name: b.customerName })
            .eq('id', conversationId);
        }
        await logOutbound(result.reply);
        return twiml(result.reply);
      }

      // ── Don't create a duplicate for a slot they already hold ────────────
      if (isDuplicate(existingBookings, b.scheduledDate, b.scheduledTimeStart)) {
        await logOutbound(result.reply);
        return twiml(result.reply);
      }

      const bookingRes = await createBooking(supabase, {
        companyId,
        serviceName: b.serviceName,
        scheduledDate: b.scheduledDate,
        scheduledTimeStart: b.scheduledTimeStart,
        durationMinutes: 60,
        customerName: b.customerName,
        customerPhone: from,
        customerAddress: b.address || undefined,
        notes: `${b.notes || ''} (booked via Jenny AI SMS)`.trim(),
        smsConsent: true, // they texted us first — they initiated the conversation
        source: 'jenny_sms',
        // The language they have been texting in (only fills an empty one).
        preferredLanguage: detectCustomerLanguage(
          [...history.filter((h) => h.role === 'user').map((h) => h.content), body].join(' ')
        ),
        autoAdvance: true,
      });

      if (bookingRes.ok) {
        // Jenny's reply already confirms; mark the thread resolved + linked.
        if (conversationId) {
          await supabase
            .from('jenny_sms_conversations')
            .update({
              status: 'resolved',
              booking_id: bookingRes.booking.id,
              customer_name: b.customerName,
            })
            .eq('id', conversationId);
        }
        const opLang = settings?.operator_language || 'en';
        const when = `${fmtDate(bookingRes.booking.date)} ${fmtTime(bookingRes.booking.time)}`;
        await Promise.all([
          notifyOperatorSMS(
            settings?.escalation_phone,
            `✅ Jenny booked ${b.customerName} — ${b.serviceName}, ${when}.`
          ),
          notifyOperatorInApp(supabase, {
            companyId,
            type: 'booking_received',
            title: opLang === 'es' ? 'Nueva cita agendada' : 'New booking',
            message:
              opLang === 'es'
                ? `Jenny agendó a ${b.customerName} para ${b.serviceName} el ${when}.`
                : `Jenny booked ${b.customerName} for ${b.serviceName} on ${when}.`,
            link: '/dashboard/dispatch',
          }),
        ]);
        // Draft (never send) a quote from the company's price list for the owner to review.
        await draftQuoteForBooking(supabase, {
          companyId,
          customerId: bookingRes.booking.customerId,
          customerName: b.customerName,
          serviceName: b.serviceName,
          scheduledDate: bookingRes.booking.date,
          channel: 'sms',
          // The customer's saved language, else what they have been texting in.
          lang:
            (quoteCustomer && quoteCustomer.preferred_language) ||
            detectCustomerLanguage(
              [...history.filter((h) => h.role === 'user').map((h) => h.content), body].join(' ')
            ) ||
            undefined,
          operatorLanguage: opLang,
        });
        await logOutbound(result.reply);
        return twiml(result.reply);
      }
      // Booking failed (e.g. fully booked) — let Jenny's reply stand and flag it.
      console.error('[sms-webhook] booking failed:', bookingRes.error);
    }

    // ── Normal conversational reply ────────────────────────────────────────
    await logOutbound(result.reply);
    return twiml(result.reply);
  } catch (error) {
    console.error('[Jenny Pro SMS Webhook] Error:', error);
    return twiml(null);
  }
}
