/**
 * Tests for free tool result email content.
 *
 * The capture form promises "we'll email you this result", so the cases that
 * matter are the ones where that promise could be broken quietly: an email
 * containing the wrong numbers, an email with no numbers at all, or an email
 * sent for a source that has no result to report.
 */

import { buildToolResultEmail } from '@/lib/growth-tool-results';

describe('calculator results', () => {
  // The browser sends only the inputs; the server recomputes every figure.
  const validResult = {
    rateType: 'hourly',
    hourlyRate: 25,
    hoursPerDay: 8,
    daysEntered: 45,
  };

  it('puts the recomputed penalty in the subject line', () => {
    const email = buildToolResultEmail('tool_calculator', validResult);
    // $25 x 8 = $200/day, capped at 30 days.
    expect(email.subject).toContain('$6,000.00');
  });

  it('reports every figure the visitor saw on screen', () => {
    const email = buildToolResultEmail('tool_calculator', validResult);
    const values = email.rows.map((r) => r.value);
    expect(values).toContain('$200.00 per day');
    expect(values).toContain('$6,000.00');
    expect(email.rows.some((r) => r.value.includes('45 days'))).toBe(true);
  });

  it('makes the 30-day statutory cap visible when it applied', () => {
    const email = buildToolResultEmail('tool_calculator', validResult);
    expect(email.rows.some((r) => r.value.includes('capped at 30'))).toBe(true);
  });

  it('ignores a penalty figure supplied by the browser', () => {
    const email = buildToolResultEmail('tool_calculator', {
      ...validResult,
      penalty: 9999999,
      dailyWage: 50000,
    });
    expect(email.subject).toContain('$6,000.00');
    expect(email.subject).not.toContain('9,999,999');
  });

  it('includes daily overtime for longer days', () => {
    // 10-hour day: 8 x $20 + 2 x $30 = $220/day.
    const email = buildToolResultEmail('tool_calculator', {
      rateType: 'hourly',
      hourlyRate: 20,
      hoursPerDay: 10,
      daysEntered: 5,
    });
    expect(email.rows.map((r) => r.value)).toContain('$220.00 per day');
    expect(email.subject).toContain('$1,100.00');
  });

  it('divides salary by 260 workdays and keeps the cents', () => {
    const email = buildToolResultEmail('tool_calculator', {
      rateType: 'salary',
      annualSalary: 60000,
      daysEntered: 30,
    });
    expect(email.rows.map((r) => r.value)).toContain('$230.77 per day');
    expect(email.subject).toContain('$6,923.08');
  });

  it('counts a part of a day as a full day', () => {
    const email = buildToolResultEmail('tool_calculator', { ...validResult, daysEntered: 2.5 });
    expect(email.subject).toContain('$600.00');
  });

  it('defaults to an 8-hour day when hours are missing', () => {
    const email = buildToolResultEmail('tool_calculator', {
      rateType: 'hourly',
      hourlyRate: 25,
      daysEntered: 1,
    });
    expect(email.subject).toContain('$200.00');
  });

  // An email headed "here is your result" with no result is worse than none.
  it.each([
    ['no data at all', {}],
    ['a missing rate', { rateType: 'hourly', daysEntered: 5 }],
    ['a non-numeric rate', { rateType: 'hourly', hourlyRate: 'lots', daysEntered: 5 }],
    ['a negative rate', { rateType: 'hourly', hourlyRate: -5, daysEntered: 5 }],
    ['an absurd rate', { rateType: 'hourly', hourlyRate: 50000, daysEntered: 5 }],
    ['an absurd salary', { rateType: 'salary', annualSalary: 1e9, daysEntered: 5 }],
    ['more than 24 hours a day', { rateType: 'hourly', hourlyRate: 25, hoursPerDay: 30, daysEntered: 5 }],
    ['missing days', { rateType: 'hourly', hourlyRate: 25 }],
    ['negative days', { rateType: 'hourly', hourlyRate: 25, daysEntered: -1 }],
  ])('sends nothing given %s', (_label, data) => {
    expect(buildToolResultEmail('tool_calculator', data)).toBeNull();
  });

  it('says the penalty depends on willfulness', () => {
    const email = buildToolResultEmail('tool_calculator', validResult);
    expect(email.intro).toContain('willfully');
  });
});

describe('classification results', () => {
  it('reports a contractor outcome', () => {
    const email = buildToolResultEmail('tool_classification', { outcome: 'contractor' });
    expect(email.subject).toContain('contractor');
    expect(email.rows[0].value).toBe('May qualify as an independent contractor');
  });

  it('reports an employee outcome with the misclassification stakes', () => {
    const email = buildToolResultEmail('tool_classification', { outcome: 'employee' });
    expect(email.subject).toContain('employee');
    expect(email.intro).toContain('$5,000');
  });

  // Defaulting an unknown value to "contractor" would tell someone their worker
  // passed a test they never took. Employee is both the safer default and the
  // legal presumption under AB5.
  it.each([['missing', {}], ['unrecognized', { outcome: 'maybe' }], ['null', null]])(
    'defaults a %s outcome to employee',
    (_label, data) => {
      const email = buildToolResultEmail('tool_classification', data);
      expect(email.rows[0].value).toBe('Likely an employee');
    }
  );
});

describe('checklist results', () => {
  it('reports progress and what is left', () => {
    const email = buildToolResultEmail('tool_checklist', { completed: 4, total: 16 });
    expect(email.subject).toContain('25%');
    expect(email.rows.map((r) => r.value)).toContain('4 of 16 items');
    expect(email.rows.map((r) => r.value)).toContain('12 items');
  });

  it('says so plainly when everything is done', () => {
    const email = buildToolResultEmail('tool_checklist', { completed: 16, total: 16 });
    expect(email.subject).toContain('100%');
    expect(email.rows.map((r) => r.value)).toContain('Nothing — all items covered');
  });

  it('uses the singular for a single remaining item', () => {
    const email = buildToolResultEmail('tool_checklist', { completed: 15, total: 16 });
    expect(email.rows.map((r) => r.value)).toContain('1 item');
  });

  it('sends nothing rather than dividing by zero', () => {
    expect(buildToolResultEmail('tool_checklist', { completed: 0, total: 0 })).toBeNull();
    expect(buildToolResultEmail('tool_checklist', {})).toBeNull();
  });
});

describe('final wage guide', () => {
  it('sends the deadlines even though the page has no per-visitor result', () => {
    const email = buildToolResultEmail('tool_final_wage', null);
    expect(email).not.toBeNull();
    expect(email.rows.map((r) => r.label)).toContain('Fired or laid off');
    expect(email.rows.map((r) => r.value)).toContain('Within 72 hours');
  });

  // A finished project or layoff is a discharge (Labor Code 201): pay is due
  // that day, not within 72 hours.
  it('treats the end of a project as due immediately', () => {
    const email = buildToolResultEmail('tool_final_wage', null);
    const row = email.rows.find((r) => r.label === 'End of a project or layoff');
    expect(row.value).toBe('Immediately, on the last day');
    expect(email.rows.some((r) => /seasonal/i.test(r.label))).toBe(false);
  });
});

describe('sources with no result', () => {
  // These capture an email without producing anything to report, so they must
  // not trigger a "here are your results" email about nothing.
  it.each(['pricing', 'blog', 'compare', 'demo', 'newsletter'])(
    'sends nothing for %s',
    (source) => {
      expect(buildToolResultEmail(source, { penalty: 100 })).toBeNull();
    }
  );
});

describe('untrusted input', () => {
  it('ignores non-object payloads instead of throwing', () => {
    expect(() => buildToolResultEmail('tool_calculator', 'not an object')).not.toThrow();
    expect(buildToolResultEmail('tool_calculator', 'not an object')).toBeNull();
    expect(buildToolResultEmail('tool_calculator', [1, 2, 3])).toBeNull();
  });

  it('coerces numeric strings, since form values arrive as text', () => {
    const email = buildToolResultEmail('tool_calculator', {
      rateType: 'hourly',
      hourlyRate: '25',
      hoursPerDay: '8',
      daysEntered: '30',
    });
    expect(email.subject).toContain('$6,000.00');
  });

  it('every tool email carries the legal disclaimer', () => {
    for (const source of [
      'tool_classification',
      'tool_final_wage',
    ]) {
      expect(buildToolResultEmail(source, {}).note).toContain('not legal advice');
    }
  });
});

describe('result email cooldown', () => {
  // eslint-disable-next-line global-require
  const { canSendResultEmail, RESULT_EMAIL_COOLDOWN_MS } = require('@/lib/growth-tool-results');
  const now = Date.parse('2026-12-31T12:00:00Z');

  it('allows a first email', () => {
    expect(canSendResultEmail({}, now)).toBe(true);
    expect(canSendResultEmail(null, now)).toBe(true);
  });

  it('blocks a repeat inside the window', () => {
    const recent = new Date(now - 60_000).toISOString();
    expect(canSendResultEmail({ last_result_email_at: recent }, now)).toBe(false);
  });

  it('allows again after the window', () => {
    const old = new Date(now - RESULT_EMAIL_COOLDOWN_MS - 1).toISOString();
    expect(canSendResultEmail({ last_result_email_at: old }, now)).toBe(true);
  });

  it('treats a garbled timestamp as no previous email', () => {
    expect(canSendResultEmail({ last_result_email_at: 'yesterday-ish' }, now)).toBe(true);
  });
});
