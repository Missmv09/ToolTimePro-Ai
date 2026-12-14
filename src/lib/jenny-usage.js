// Jenny Pro usage tracking.
//
// Jenny Pro is a flat $49/mo add-on, but every call and text costs money
// (Twilio number, speech recognition, SMS, one AI model call per turn). This
// module totals that usage per company per calendar month so the real cost per
// customer is visible, and so a runaway account raises an alert instead of
// showing up first on the Twilio bill.
//
// Nothing new is stored. Every caller turn and every text Jenny handles is
// already logged in jenny_sms_messages (voice turns live on threads with
// source = 'voice'), so usage is derived from those rows.
//
// What is NOT visible here, and so not counted:
//   - call minutes (the call duration is never recorded, only the turns)
//   - texts sent outside a Jenny thread (appointment reminders, review
//     requests, the missed-call text-back)

// A "conversation" is the unit a customer would recognise and the unit
// competitors meter on: one phone call, or one text exchange.
//   - voice: turns on a thread with no gap longer than 30 minutes = one call
//   - text:  messages on a thread with no gap longer than 24 hours = one exchange
const VOICE_GAP_MS = 30 * 60 * 1000;
const TEXT_GAP_MS = 24 * 60 * 60 * 1000;
const LOOKBACK_MS = TEXT_GAP_MS;

const DEFAULT_ALERT_THRESHOLD = 150;
const PAGE_SIZE = 1000;

// Rough unit costs in USD, from public list prices checked in late 2026
// (Twilio US pricing, Claude Sonnet 4.6 API pricing). These are ESTIMATES for
// spotting expensive accounts — the Twilio and AI provider invoices are the
// real numbers. Re-check them before using this for pricing decisions.
const COST = {
  phoneNumberMonthly: 1.15, // one dedicated local number per company
  voiceTurn: 0.02 + 0.003, // speech recognition per <Gather> + ~20s of inbound call time
  aiReply: 0.015, // one model call (about 3k tokens in, 150 out)
  smsInboundSegment: 0.0083,
  smsOutboundSegment: 0.0083 + 0.004, // message + carrier surcharge
};

function alertThreshold() {
  const n = parseInt(process.env.JENNY_USAGE_ALERT_THRESHOLD || '', 10);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_ALERT_THRESHOLD;
}

// SMS is billed per segment: 160 characters alone, 153 each once it splits.
// (Messages with emoji or accents split sooner; this is the plain-text floor.)
function smsSegments(body) {
  const len = String(body || '').length;
  if (len <= 160) return 1;
  return Math.ceil(len / 153);
}

/** Calendar-month window in UTC containing `date`. */
function monthPeriod(date) {
  const d = new Date(date);
  const from = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1));
  const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  const label = `${from.getUTCFullYear()}-${String(from.getUTCMonth() + 1).padStart(2, '0')}`;
  return { from, to, label };
}

/** Parse 'YYYY-MM' into a month window; null when malformed. */
function parseMonth(label) {
  const m = /^(\d{4})-(\d{2})$/.exec(String(label || ''));
  if (!m) return null;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return null;
  return monthPeriod(new Date(Date.UTC(Number(m[1]), month - 1, 1)));
}

function emptyUsage(companyId) {
  return {
    companyId,
    conversations: 0,
    calls: 0,
    textConversations: 0,
    voiceTurns: 0,
    textsIn: 0,
    textsOut: 0,
    smsSegmentsIn: 0,
    smsSegmentsOut: 0,
    aiReplies: 0,
    conversationsBeforeCutoff: 0,
  };
}

/**
 * Total usage per company from logged message rows.
 *
 * @param {Array<{conversationId:string, companyId:string, source:string,
 *   direction:string, sender?:string, body?:string, viaSms?:boolean,
 *   createdAt:string}>} messages
 *   Rows covering at least [from - 24h, to) so a conversation that began just
 *   before the period is recognised as a continuation, not a new one.
 * @param {{from: Date, to: Date, cutoff?: Date}} window
 *   Usage is counted for [from, to). `cutoff`, when given, also counts the
 *   conversations that had started before it (used to detect a threshold
 *   being crossed).
 * @returns {Map<string, object>} companyId -> usage totals
 */
function summarizeUsage(messages, { from, to, cutoff }) {
  const fromMs = from.getTime();
  const toMs = to.getTime();
  const cutoffMs = cutoff ? cutoff.getTime() : null;

  const sorted = [...messages]
    .map((m) => ({ ...m, at: new Date(m.createdAt).getTime() }))
    .filter((m) => Number.isFinite(m.at) && m.at < toMs)
    .sort((a, b) => a.at - b.at);

  const usage = new Map();
  const lastSeen = new Map(); // conversationId -> time of the thread's previous message
  const lastChannel = new Map(); // conversationId -> 'voice' | 'text' of the last inbound

  for (const m of sorted) {
    const inbound = m.direction === 'inbound';

    // A thread's `source` is not enough to tell speech from SMS: the SMS
    // webhook replies on whichever unresolved thread the number has, which can
    // be a voice thread. An inbound row carrying a Twilio message SID is a
    // text; Jenny's reply follows the channel the customer last used.
    let isVoice;
    if (inbound) {
      isVoice = m.source === 'voice' && !m.viaSms;
      lastChannel.set(m.conversationId, isVoice ? 'voice' : 'text');
    } else {
      const known = lastChannel.get(m.conversationId);
      isVoice = known ? known === 'voice' : m.source === 'voice';
    }

    const gap = isVoice ? VOICE_GAP_MS : TEXT_GAP_MS;
    const prev = lastSeen.get(m.conversationId);
    const startsConversation = prev === undefined || m.at - prev > gap;
    lastSeen.set(m.conversationId, m.at);

    // Rows before the period exist only to tell continuations from new starts.
    if (m.at < fromMs) continue;

    if (!usage.has(m.companyId)) usage.set(m.companyId, emptyUsage(m.companyId));
    const u = usage.get(m.companyId);

    if (startsConversation) {
      u.conversations += 1;
      if (isVoice) u.calls += 1;
      else u.textConversations += 1;
      if (cutoffMs !== null && m.at < cutoffMs) u.conversationsBeforeCutoff += 1;
    }

    // An owner replying from the inbox is logged with sender 'owner'; those
    // texts cost SMS but no model call.
    const fromJenny = !inbound && (m.sender === undefined || m.sender === null || m.sender === 'jenny');

    if (isVoice) {
      if (inbound) u.voiceTurns += 1;
    } else if (inbound) {
      u.textsIn += 1;
      u.smsSegmentsIn += smsSegments(m.body);
    } else {
      u.textsOut += 1;
      u.smsSegmentsOut += smsSegments(m.body);
    }
    if (fromJenny) u.aiReplies += 1;
  }

  return usage;
}

/** Estimated monthly cost in USD for one company's usage. See COST above. */
function estimateCost(u) {
  const total =
    COST.phoneNumberMonthly +
    u.voiceTurns * COST.voiceTurn +
    u.aiReplies * COST.aiReply +
    u.smsSegmentsIn * COST.smsInboundSegment +
    u.smsSegmentsOut * COST.smsOutboundSegment;
  return Math.round(total * 100) / 100;
}

/**
 * Read every logged Jenny message in [from - 24h, to), paging past the
 * 1,000-row response cap. Throws on a query error rather than returning a
 * partial total that would read as "low usage".
 */
async function fetchUsageMessages(supabase, { from, to }) {
  const since = new Date(from.getTime() - LOOKBACK_MS).toISOString();
  const until = to.toISOString();
  const rows = [];

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('jenny_sms_messages')
      .select(
        'id, conversation_id, direction, sender, body, twilio_sid, created_at, ' +
          'jenny_sms_conversations!inner(company_id, source)'
      )
      .gte('created_at', since)
      .lt('created_at', until)
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);

    if (error) throw new Error(`Could not read Jenny usage: ${error.message}`);
    for (const r of data || []) {
      const conv = Array.isArray(r.jenny_sms_conversations)
        ? r.jenny_sms_conversations[0]
        : r.jenny_sms_conversations;
      if (!conv) continue;
      rows.push({
        conversationId: r.conversation_id,
        companyId: conv.company_id,
        source: conv.source,
        direction: r.direction,
        sender: r.sender,
        body: r.body,
        viaSms: Boolean(r.twilio_sid),
        createdAt: r.created_at,
      });
    }
    if (!data || data.length < PAGE_SIZE) break;
  }

  return rows;
}

/**
 * Usage per company for a period, with company names and a cost estimate,
 * busiest first.
 *
 * @param {object} supabase - service-role client
 * @param {{from: Date, to: Date, cutoff?: Date}} window
 */
async function getJennyUsage(supabase, { from, to, cutoff }) {
  const messages = await fetchUsageMessages(supabase, { from, to });
  const usage = summarizeUsage(messages, { from, to, cutoff });
  const ids = [...usage.keys()];
  if (ids.length === 0) return [];

  const { data: companies, error } = await supabase
    .from('companies')
    .select('id, name, plan, is_test')
    .in('id', ids);
  if (error) throw new Error(`Could not read companies for Jenny usage: ${error.message}`);
  const byId = new Map((companies || []).map((c) => [c.id, c]));

  return ids
    .map((id) => {
      const u = usage.get(id);
      const c = byId.get(id);
      return {
        ...u,
        companyName: c?.name || 'Unknown company',
        plan: c?.plan || null,
        isTest: Boolean(c?.is_test),
        estimatedCost: estimateCost(u),
      };
    })
    .sort((a, b) => b.conversations - a.conversations);
}

/**
 * Companies that crossed the alert threshold during the UTC day before `now`.
 *
 * The daily job is stateless: instead of remembering who was already alerted,
 * it compares each company's month-to-date total at the end of yesterday with
 * the total at the start of yesterday. A company is reported exactly once, on
 * the day after it crosses. Looking at "yesterday" (not "the last 24 hours")
 * keeps that true even when the job runs a little early or late, and covers
 * the last day of a month when the job runs on the 1st.
 */
async function findThresholdCrossings(supabase, { now = new Date(), threshold = alertThreshold() } = {}) {
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startOfYesterday = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
  const period = monthPeriod(startOfYesterday);

  const rows = await getJennyUsage(supabase, {
    from: period.from,
    to: startOfToday,
    cutoff: startOfYesterday,
  });

  const crossed = rows.filter(
    (r) => !r.isTest && r.conversationsBeforeCutoff < threshold && r.conversations >= threshold
  );
  return { period: period.label, threshold, crossed, companiesWithUsage: rows.length };
}

module.exports = {
  DEFAULT_ALERT_THRESHOLD,
  COST,
  alertThreshold,
  smsSegments,
  monthPeriod,
  parseMonth,
  summarizeUsage,
  estimateCost,
  fetchUsageMessages,
  getJennyUsage,
  findThresholdCrossings,
};
