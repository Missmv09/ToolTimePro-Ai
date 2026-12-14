/**
 * @jest-environment node
 */

const {
  summarizeUsage,
  smsSegments,
  monthPeriod,
  parseMonth,
  estimateCost,
  alertThreshold,
  fetchUsageMessages,
  getJennyUsage,
  findThresholdCrossings,
  COST,
  DEFAULT_ALERT_THRESHOLD,
} = require('@/lib/jenny-usage');

const DEC = { from: new Date('2026-12-01T00:00:00Z'), to: new Date('2027-01-01T00:00:00Z') };

let seq = 0;
function msg(over) {
  seq += 1;
  return {
    conversationId: 'conv-1',
    companyId: 'co-1',
    source: 'inbound',
    direction: 'inbound',
    sender: 'customer',
    body: 'hi',
    createdAt: '2026-12-05T10:00:00Z',
    ...over,
  };
}

// A phone call: caller turn + Jenny's spoken reply, repeated.
function call(conversationId, startIso, turns, companyId = 'co-1') {
  const start = new Date(startIso).getTime();
  const out = [];
  for (let i = 0; i < turns; i++) {
    const at = start + i * 20000;
    out.push(msg({ conversationId, companyId, source: 'voice', direction: 'inbound', sender: 'customer', createdAt: new Date(at).toISOString() }));
    out.push(msg({ conversationId, companyId, source: 'voice', direction: 'outbound', sender: 'jenny', createdAt: new Date(at + 5000).toISOString() }));
  }
  return out;
}

describe('summarizeUsage', () => {
  test('one call with several turns is one conversation', () => {
    const u = summarizeUsage(call('v1', '2026-12-05T10:00:00Z', 6), DEC).get('co-1');
    expect(u.conversations).toBe(1);
    expect(u.calls).toBe(1);
    expect(u.textConversations).toBe(0);
    expect(u.voiceTurns).toBe(6);
    expect(u.aiReplies).toBe(6);
    // Voice turns are speech, not SMS.
    expect(u.textsIn).toBe(0);
    expect(u.textsOut).toBe(0);
  });

  test('the same caller phoning again later is a second call, even on the same thread', () => {
    // An unresolved voice thread is reused for the next call from that number.
    const rows = [...call('v1', '2026-12-05T10:00:00Z', 3), ...call('v1', '2026-12-05T11:00:00Z', 2)];
    const u = summarizeUsage(rows, DEC).get('co-1');
    expect(u.calls).toBe(2);
    expect(u.conversations).toBe(2);
    expect(u.voiceTurns).toBe(5);
  });

  test('a text exchange stays one conversation until a gap of more than 24 hours', () => {
    const rows = [
      msg({ createdAt: '2026-12-05T10:00:00Z' }),
      msg({ direction: 'outbound', sender: 'jenny', createdAt: '2026-12-05T10:00:10Z' }),
      msg({ createdAt: '2026-12-06T09:59:00Z' }), // 23h59m after the last message
      msg({ direction: 'outbound', sender: 'jenny', createdAt: '2026-12-06T10:00:00Z' }),
      msg({ createdAt: '2026-12-07T10:00:01Z' }), // 24h00m01s after — a new exchange
    ];
    const u = summarizeUsage(rows, DEC).get('co-1');
    expect(u.textConversations).toBe(2);
    expect(u.conversations).toBe(2);
    expect(u.textsIn).toBe(3);
    expect(u.textsOut).toBe(2);
    expect(u.aiReplies).toBe(2);
  });

  test('a conversation that began before the period is not counted again', () => {
    const rows = [
      msg({ createdAt: '2026-11-30T23:50:00Z' }),
      msg({ direction: 'outbound', sender: 'jenny', createdAt: '2026-12-01T00:05:00Z' }),
    ];
    const u = summarizeUsage(rows, DEC).get('co-1');
    // The December reply is usage, but it continues November's conversation.
    expect(u.conversations).toBe(0);
    expect(u.textsOut).toBe(1);
  });

  test('messages only before the period produce no entry at all', () => {
    const usage = summarizeUsage([msg({ createdAt: '2026-11-30T23:50:00Z' })], DEC);
    expect(usage.size).toBe(0);
  });

  test('messages at or after the end of the period are ignored', () => {
    const usage = summarizeUsage([msg({ createdAt: '2027-01-01T00:00:00Z' })], DEC);
    expect(usage.size).toBe(0);
  });

  test('an owner replying from the inbox costs a text but not an AI reply', () => {
    const rows = [
      msg({ createdAt: '2026-12-05T10:00:00Z' }),
      msg({ direction: 'outbound', sender: 'owner', createdAt: '2026-12-05T10:01:00Z' }),
    ];
    const u = summarizeUsage(rows, DEC).get('co-1');
    expect(u.textsOut).toBe(1);
    expect(u.aiReplies).toBe(0);
  });

  test('a text sent on a voice thread counts as a text, not a call', () => {
    // The SMS webhook replies on whichever unresolved thread the number has,
    // so a caller who texts back the next day lands on the voice thread.
    const rows = [
      ...call('v1', '2026-12-05T10:00:00Z', 2),
      msg({ conversationId: 'v1', source: 'voice', viaSms: true, createdAt: '2026-12-06T15:00:00Z' }),
      msg({ conversationId: 'v1', source: 'voice', direction: 'outbound', sender: 'jenny', createdAt: '2026-12-06T15:00:05Z' }),
    ];
    const u = summarizeUsage(rows, DEC).get('co-1');
    expect(u).toMatchObject({ calls: 1, textConversations: 1, conversations: 2 });
    expect(u.voiceTurns).toBe(2);
    expect(u.textsIn).toBe(1);
    expect(u.textsOut).toBe(1);
    expect(u.aiReplies).toBe(3);
  });

  test('companies are totalled separately and input order does not matter', () => {
    const rows = [
      ...call('v-b', '2026-12-09T10:00:00Z', 1, 'co-2'),
      msg({ conversationId: 't-a', createdAt: '2026-12-08T10:00:00Z' }),
      ...call('v-a', '2026-12-03T10:00:00Z', 2),
    ].reverse();
    const usage = summarizeUsage(rows, DEC);
    expect(usage.get('co-1')).toMatchObject({ conversations: 2, calls: 1, textConversations: 1 });
    expect(usage.get('co-2')).toMatchObject({ conversations: 1, calls: 1, textConversations: 0 });
  });

  test('cutoff counts only the conversations that had already started', () => {
    const rows = [
      ...call('v1', '2026-12-05T10:00:00Z', 1),
      ...call('v2', '2026-12-09T23:59:00Z', 1),
      ...call('v3', '2026-12-10T00:00:00Z', 1),
    ];
    const u = summarizeUsage(rows, { ...DEC, cutoff: new Date('2026-12-10T00:00:00Z') }).get('co-1');
    expect(u.conversations).toBe(3);
    expect(u.conversationsBeforeCutoff).toBe(2);
  });

  test('long texts are billed as several segments', () => {
    const rows = [msg({ direction: 'outbound', sender: 'jenny', body: 'x'.repeat(161) })];
    const u = summarizeUsage(rows, DEC).get('co-1');
    expect(u.textsOut).toBe(1);
    expect(u.smsSegmentsOut).toBe(2);
  });
});

describe('smsSegments', () => {
  test.each([
    ['', 1],
    ['x'.repeat(160), 1],
    ['x'.repeat(161), 2],
    ['x'.repeat(306), 2],
    ['x'.repeat(307), 3],
  ])('length %# -> %i', (body, expected) => {
    expect(smsSegments(body)).toBe(expected);
  });
});

describe('monthPeriod / parseMonth', () => {
  test('covers the whole UTC month, including the year rollover', () => {
    const p = monthPeriod(new Date('2026-12-31T23:59:59Z'));
    expect(p.from.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(p.to.toISOString()).toBe('2027-01-01T00:00:00.000Z');
    expect(p.label).toBe('2026-12');
  });

  test('parseMonth accepts YYYY-MM and rejects anything else', () => {
    expect(parseMonth('2026-02').from.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    expect(parseMonth('2026-13')).toBeNull();
    expect(parseMonth('2026-00')).toBeNull();
    expect(parseMonth('2026-2')).toBeNull();
    expect(parseMonth('december')).toBeNull();
    expect(parseMonth(null)).toBeNull();
  });
});

describe('estimateCost', () => {
  test('a company with a number and no activity costs just the number', () => {
    const u = summarizeUsage([], DEC).get('co-1') || {
      voiceTurns: 0, aiReplies: 0, smsSegmentsIn: 0, smsSegmentsOut: 0,
    };
    expect(estimateCost(u)).toBe(COST.phoneNumberMonthly);
  });

  test('adds up each cost driver', () => {
    const u = { voiceTurns: 100, aiReplies: 200, smsSegmentsIn: 300, smsSegmentsOut: 400 };
    const expected =
      COST.phoneNumberMonthly +
      100 * COST.voiceTurn +
      200 * COST.aiReply +
      300 * COST.smsInboundSegment +
      400 * COST.smsOutboundSegment;
    expect(estimateCost(u)).toBeCloseTo(expected, 2);
    expect(estimateCost(u)).toBeGreaterThan(COST.phoneNumberMonthly);
  });
});

describe('alertThreshold', () => {
  const original = process.env.JENNY_USAGE_ALERT_THRESHOLD;
  afterEach(() => {
    if (original === undefined) delete process.env.JENNY_USAGE_ALERT_THRESHOLD;
    else process.env.JENNY_USAGE_ALERT_THRESHOLD = original;
  });

  test('defaults when unset, empty, zero or not a number', () => {
    for (const v of [undefined, '', '0', '-5', 'lots']) {
      if (v === undefined) delete process.env.JENNY_USAGE_ALERT_THRESHOLD;
      else process.env.JENNY_USAGE_ALERT_THRESHOLD = v;
      expect(alertThreshold()).toBe(DEFAULT_ALERT_THRESHOLD);
    }
  });

  test('uses the configured number', () => {
    process.env.JENNY_USAGE_ALERT_THRESHOLD = '40';
    expect(alertThreshold()).toBe(40);
  });
});

// ── Fake Supabase ────────────────────────────────────────────────────────────
// Serves jenny_sms_messages in pages via .range() and companies via .in(), and
// records the filters so the tests can check the window that was requested.
function fakeSupabase({ messages = [], companies = [], messagesError = null, companiesError = null }) {
  const calls = { ranges: [], gte: null, lt: null, companyIds: null };
  const toDbRow = (m, i) => ({
    id: `m-${i}`,
    conversation_id: m.conversationId,
    direction: m.direction,
    sender: m.sender,
    body: m.body,
    created_at: m.createdAt,
    twilio_sid: m.viaSms ? `SM${i}` : null,
    jenny_sms_conversations: { company_id: m.companyId, source: m.source },
  });
  const sorted = [...messages].sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt)).map(toDbRow);

  return {
    calls,
    from(table) {
      if (table === 'jenny_sms_messages') {
        const q = {
          select: () => q,
          gte: (_c, v) => { calls.gte = v; return q; },
          lt: (_c, v) => { calls.lt = v; return q; },
          order: () => q,
          range: (a, b) => {
            calls.ranges.push([a, b]);
            if (messagesError) return Promise.resolve({ data: null, error: messagesError });
            const inWindow = sorted.filter((r) => r.created_at >= calls.gte && r.created_at < calls.lt);
            return Promise.resolve({ data: inWindow.slice(a, b + 1), error: null });
          },
        };
        return q;
      }
      if (table === 'companies') {
        const q = {
          select: () => q,
          in: (_c, ids) => {
            calls.companyIds = ids;
            if (companiesError) return Promise.resolve({ data: null, error: companiesError });
            return Promise.resolve({ data: companies.filter((c) => ids.includes(c.id)), error: null });
          },
        };
        return q;
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
}

describe('fetchUsageMessages', () => {
  test('reads past the 1,000-row page limit', async () => {
    const messages = [];
    for (let i = 0; i < 2300; i++) {
      messages.push(msg({ createdAt: new Date(Date.UTC(2026, 11, 5, 0, 0, i)).toISOString() }));
    }
    const supabase = fakeSupabase({ messages });
    const rows = await fetchUsageMessages(supabase, DEC);
    expect(rows).toHaveLength(2300);
    expect(supabase.calls.ranges).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  });

  test('looks back 24 hours before the period so continuations are recognised', async () => {
    const supabase = fakeSupabase({});
    await fetchUsageMessages(supabase, DEC);
    expect(supabase.calls.gte).toBe('2026-11-30T00:00:00.000Z');
    expect(supabase.calls.lt).toBe('2027-01-01T00:00:00.000Z');
  });

  test('a query error throws instead of reading as zero usage', async () => {
    const supabase = fakeSupabase({ messagesError: { message: 'column sender does not exist' } });
    await expect(fetchUsageMessages(supabase, DEC)).rejects.toThrow('column sender does not exist');
  });
});

describe('getJennyUsage', () => {
  test('names each company, estimates cost and sorts busiest first', async () => {
    const supabase = fakeSupabase({
      messages: [
        ...call('v1', '2026-12-05T10:00:00Z', 2, 'co-quiet'),
        ...call('v2', '2026-12-05T10:00:00Z', 2, 'co-busy'),
        ...call('v3', '2026-12-06T10:00:00Z', 2, 'co-busy'),
      ],
      companies: [
        { id: 'co-quiet', name: 'Quiet Plumbing', plan: 'starter', is_test: false },
        { id: 'co-busy', name: 'Busy HVAC', plan: 'elite', is_test: false },
      ],
    });
    const rows = await getJennyUsage(supabase, DEC);
    expect(rows.map((r) => [r.companyName, r.conversations])).toEqual([
      ['Busy HVAC', 2],
      ['Quiet Plumbing', 1],
    ]);
    expect(rows[0].plan).toBe('elite');
    expect(rows[0].estimatedCost).toBeGreaterThan(rows[1].estimatedCost);
  });

  test('a companies query error throws', async () => {
    const supabase = fakeSupabase({
      messages: call('v1', '2026-12-05T10:00:00Z', 1),
      companiesError: { message: 'permission denied' },
    });
    await expect(getJennyUsage(supabase, DEC)).rejects.toThrow('permission denied');
  });

  test('no usage returns an empty list without querying companies', async () => {
    const supabase = fakeSupabase({});
    expect(await getJennyUsage(supabase, DEC)).toEqual([]);
    expect(supabase.calls.companyIds).toBeNull();
  });
});

describe('findThresholdCrossings', () => {
  // n one-turn calls, one per minute, starting at startIso.
  function calls(n, startIso, companyId, prefix) {
    const start = new Date(startIso).getTime();
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(...call(`${prefix}-${i}`, new Date(start + i * 60000).toISOString(), 1, companyId));
    }
    return out;
  }
  const companies = [
    { id: 'co-1', name: 'Acme Landscaping', plan: 'pro', is_test: false },
    { id: 'co-test', name: 'Internal Test', plan: 'elite', is_test: true },
  ];
  const now = new Date('2026-12-11T13:20:00Z'); // "yesterday" is Dec 10 UTC

  test('reports a company that crossed the threshold yesterday', async () => {
    const supabase = fakeSupabase({
      companies,
      messages: [...calls(3, '2026-12-04T10:00:00Z', 'co-1', 'a'), ...calls(2, '2026-12-10T10:00:00Z', 'co-1', 'b')],
    });
    const res = await findThresholdCrossings(supabase, { now, threshold: 5 });
    expect(res.period).toBe('2026-12');
    expect(res.crossed.map((c) => [c.companyName, c.conversations])).toEqual([['Acme Landscaping', 5]]);
  });

  test('does not report again on later days once already over', async () => {
    const supabase = fakeSupabase({
      companies,
      messages: [...calls(5, '2026-12-04T10:00:00Z', 'co-1', 'a'), ...calls(2, '2026-12-10T10:00:00Z', 'co-1', 'b')],
    });
    const res = await findThresholdCrossings(supabase, { now, threshold: 5 });
    expect(res.crossed).toEqual([]);
    expect(res.companiesWithUsage).toBe(1);
  });

  test('does not report a company still under the threshold', async () => {
    const supabase = fakeSupabase({ companies, messages: calls(4, '2026-12-10T10:00:00Z', 'co-1', 'a') });
    const res = await findThresholdCrossings(supabase, { now, threshold: 5 });
    expect(res.crossed).toEqual([]);
  });

  test("today's conversations wait for tomorrow's run", async () => {
    const supabase = fakeSupabase({
      companies,
      messages: [...calls(4, '2026-12-10T10:00:00Z', 'co-1', 'a'), ...calls(1, '2026-12-11T09:00:00Z', 'co-1', 'b')],
    });
    const today = await findThresholdCrossings(supabase, { now, threshold: 5 });
    expect(today.crossed).toEqual([]);
    const tomorrow = await findThresholdCrossings(supabase, { now: new Date('2026-12-12T13:20:00Z'), threshold: 5 });
    expect(tomorrow.crossed).toHaveLength(1);
  });

  test('test companies are never reported', async () => {
    const supabase = fakeSupabase({ companies, messages: calls(6, '2026-12-10T10:00:00Z', 'co-test', 'a') });
    const res = await findThresholdCrossings(supabase, { now, threshold: 5 });
    expect(res.crossed).toEqual([]);
  });

  test('on the 1st it checks the last day of the previous month', async () => {
    const supabase = fakeSupabase({
      companies,
      messages: [...calls(4, '2026-12-20T10:00:00Z', 'co-1', 'a'), ...calls(1, '2026-12-31T22:00:00Z', 'co-1', 'b')],
    });
    const res = await findThresholdCrossings(supabase, { now: new Date('2027-01-01T13:20:00Z'), threshold: 5 });
    expect(res.period).toBe('2026-12');
    expect(res.crossed).toHaveLength(1);
  });
});
