import {
  getServiceSupabase,
  resolveCompany,
  buildSay,
  buildGather,
  voiceResponse,
  getOrCreateVoiceConversation,
} from '@/lib/jenny-voice';
import { runJennyAgent } from '@/lib/jenny-sms-agent';
import { createBooking } from '@/lib/booking-core';
import { notifyOperatorInApp } from '@/lib/jenny-notify';
import { getUpcomingBookings, isDuplicate, rescheduleBooking, cancelBooking } from '@/lib/jenny-bookings';
import { draftQuoteForBooking } from '@/lib/jenny-draft-quote';

export const dynamic = 'force-dynamic';

// Ending slash matters: next.config sets trailingSlash, and Twilio follows the
// redirect for a slash-less URL as a GET, which drops the caller's speech.
const GATHER_URL = '/api/jenny-pro/voice/gather/';

/**
 * Conversational voice receptionist (speech).
 *
 * Twilio posts the caller's transcribed speech (SpeechResult). Jenny runs the
 * shared booking agent and speaks her reply, gathering again until she has
 * enough to book — then she creates the appointment and confirms by voice.
 */
export async function POST(request) {
  try {
    const form = await request.formData();
    const to = form.get('To');
    const caller = form.get('From');
    const speech = (form.get('SpeechResult') || '').toString().trim();

    const supabase = getServiceSupabase();
    const company = await resolveCompany(supabase, to);
    if (!company) {
      return voiceResponse(buildSay("Sorry, we can't help right now. Goodbye.", 'en'));
    }

    const { data: settings } = await supabase
      .from('jenny_pro_settings')
      .select('*')
      .eq('company_id', company.id)
      .maybeSingle();

    const conv = await getOrCreateVoiceConversation(supabase, company.id, caller);

    // No speech captured — (re)prompt.
    if (!speech) {
      const lang = settings?.language === 'es' ? 'es' : 'en';
      const prompt =
        lang === 'es'
          ? '¿En qué servicio le puedo ayudar y para qué día le gustaría agendar?'
          : 'What service can I help you with, and what day works for you?';
      return voiceResponse(buildGather(prompt, lang, GATHER_URL));
    }

    // Log the caller's turn.
    if (conv?.id) {
      await supabase.from('jenny_sms_messages').insert({
        conversation_id: conv.id,
        direction: 'inbound',
        body: speech,
        status: 'received',
      });
    }

    // Rebuild history for context.
    let history = [];
    if (conv?.id) {
      const { data: msgs } = await supabase
        .from('jenny_sms_messages')
        .select('direction, body, created_at')
        .eq('conversation_id', conv.id)
        .order('created_at', { ascending: true })
        .limit(20);
      const prior = (msgs || []).slice(0, -1).slice(-10);
      history = prior.map((m) => ({
        role: m.direction === 'inbound' ? 'user' : 'assistant',
        content: m.body,
      }));
    }

    const existingBookings = await getUpcomingBookings(supabase, company.id, caller);

    const result = await runJennyAgent({
      supabase,
      companyId: company.id,
      settings,
      history,
      message: speech,
      channel: 'voice',
      existingBookings,
    });

    const lang = result.language;

    // Log Jenny's spoken reply.
    if (conv?.id) {
      await supabase.from('jenny_sms_messages').insert({
        conversation_id: conv.id,
        direction: 'outbound',
        body: result.reply,
        status: 'sent',
      });
      await supabase
        .from('jenny_sms_conversations')
        .update({
          language: lang,
          last_intent: result.intent,
          last_message: result.reply,
          last_message_at: new Date().toISOString(),
          message_count: (conv.message_count || 0) + 1,
        })
        .eq('id', conv.id);
    }

    // Emergency — escalate by voice and end.
    if (result.emergency) {
      return voiceResponse(buildSay(result.reply, lang) + '<Hangup/>');
    }

    // Cancellation — cancel the existing appointment and end.
    if (result.isCancellation && existingBookings.length) {
      await cancelBooking(supabase, existingBookings[0].id);
      await notifyOperatorInApp(supabase, {
        companyId: company.id,
        type: 'new_lead',
        title: 'Appointment cancelled (call)',
        message: `Jenny cancelled an appointment for ${caller} (${existingBookings[0].scheduled_date}).`,
        link: '/dashboard/dispatch',
      });
      return voiceResponse(buildSay(result.reply, lang) + '<Hangup/>');
    }

    // Ready to book?
    const autoBookingOn = !settings || settings.auto_booking !== false;
    if (result.readyToBook && result.booking && autoBookingOn) {
      const b = result.booking;
      const closing = lang === 'es' ? ' ¡Gracias por llamar!' : ' Thanks for calling!';

      // Reschedule an existing appointment rather than duplicating it.
      if (result.isReschedule && existingBookings.length) {
        await rescheduleBooking(supabase, existingBookings[0].id, {
          date: b.scheduledDate,
          time: b.scheduledTimeStart,
          durationMinutes: 60,
        });
        return voiceResponse(buildSay(result.reply + closing, lang) + '<Hangup/>');
      }
      // Don't double-book a slot they already hold.
      if (isDuplicate(existingBookings, b.scheduledDate, b.scheduledTimeStart)) {
        return voiceResponse(buildSay(result.reply + closing, lang) + '<Hangup/>');
      }

      const bookingRes = await createBooking(supabase, {
        companyId: company.id,
        serviceName: b.serviceName,
        scheduledDate: b.scheduledDate,
        scheduledTimeStart: b.scheduledTimeStart,
        durationMinutes: 60,
        customerName: b.customerName,
        customerPhone: caller,
        customerAddress: b.address || undefined,
        notes: `${b.notes || ''} (booked via Jenny AI voice)`.trim(),
        smsConsent: false,
        source: 'jenny_voice',
        autoAdvance: true,
      });

      if (bookingRes.ok) {
        if (conv?.id) {
          await supabase
            .from('jenny_sms_conversations')
            .update({ status: 'resolved', booking_id: bookingRes.booking.id, customer_name: b.customerName })
            .eq('id', conv.id);
        }
        await supabase
          .from('jenny_voice_calls')
          .update({ booking_created: true })
          .eq('company_id', company.id)
          .eq('caller_phone', caller)
          .eq('booking_created', false);

        const opLang = settings?.operator_language || 'en';
        await notifyOperatorInApp(supabase, {
          companyId: company.id,
          type: 'booking_received',
          title: opLang === 'es' ? 'Nueva cita (llamada)' : 'New booking (call)',
          message:
            opLang === 'es'
              ? `Jenny agendó a ${b.customerName} para ${b.serviceName}.`
              : `Jenny booked ${b.customerName} for ${b.serviceName}.`,
          link: '/dashboard/dispatch',
        });
        // Draft (never send) a quote from the company's price list for the owner to review.
        await draftQuoteForBooking(supabase, {
          companyId: company.id,
          customerId: bookingRes.booking.customerId,
          customerName: b.customerName,
          serviceName: b.serviceName,
          scheduledDate: bookingRes.booking.date,
          channel: 'voice',
          operatorLanguage: opLang,
        });

        return voiceResponse(buildSay(result.reply + closing, lang) + '<Hangup/>');
      }
      console.error('[voice/gather] booking failed:', bookingRes.error);
    }

    // Keep the conversation going.
    return voiceResponse(buildGather(result.reply, lang, GATHER_URL));
  } catch (error) {
    console.error('[Jenny Voice gather] Error:', error);
    return voiceResponse(buildSay('Sorry, something went wrong. Please call again later.', 'en'));
  }
}
