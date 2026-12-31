/**
 * @jest-environment node
 */
import {
  detectShiftViolations,
  requiredRestBreaks,
  shiftMetrics,
  type BreakInput,
  type DetectInput,
} from '@/lib/shift-compliance';
import {
  localDateKey,
  startOfLocalDay,
  rangeStart,
  workweekStartKey,
  addMonths,
  resolveTimezone,
} from '@/lib/zoned-time';

const TZ = 'America/Los_Angeles';
const MIN = 60_000;
const HOUR = 60 * MIN;

// Wednesday 2026-03-04, 08:00 PST (UTC-8) — before the Mar 8 DST change.
const WED_8AM = Date.parse('2026-03-04T16:00:00Z');

const iso = (ms: number) => new Date(ms).toISOString();
/** Instant `h` hours (fractional ok) after `base`. */
const at = (h: number, base = WED_8AM) => iso(base + h * HOUR);
const brk = (type: string, startH: number, minutes: number, base = WED_8AM): BreakInput => ({
  type,
  start: at(startH, base),
  end: iso(base + startH * HOUR + minutes * MIN),
});
/** Rest breaks of 10 min each at the given offsets. */
const rests = (...hs: number[]) => hs.map((h) => brk('rest', h, 10));

function run(partial: Partial<DetectInput> & { hours: number; breaks?: BreakInput[] }) {
  const { hours, breaks, ...rest } = partial;
  return detectShiftViolations({
    shift: { clockIn: at(0), clockOut: at(hours), breaks: breaks || [] },
    state: 'CA',
    timezone: TZ,
    ...rest,
  });
}
const types = (r: ReturnType<typeof run>) => r.violations.map((v) => v.type).sort();
const find = (r: ReturnType<typeof run>, t: string) => r.violations.find((v) => v.type === t);

describe('CA first meal period', () => {
  test('exactly 5:00 worked needs no meal', () => {
    const r = run({ hours: 5, breaks: rests(2) });
    expect(find(r, 'meal_break_missed')).toBeUndefined();
    expect(r.missedMealBreak).toBe(false);
  });

  test('5:01 worked with no meal is a violation with one premium hour', () => {
    const r = run({ hours: 5 + 1 / 60, breaks: rests(2) });
    const v = find(r, 'meal_break_missed');
    expect(v).toBeDefined();
    expect(v!.severity).toBe('violation');
    expect(v!.premiumHours).toBe(1);
    expect(v!.description).toMatch(/no meal period/);
    expect(r.missedMealBreak).toBe(true);
    expect(r.workday.mealPremiumHours).toBe(1);
  });

  test('meal starting at exactly the end of the 5th hour is on time', () => {
    const r = run({ hours: 8.5, breaks: [...rests(2, 6.5), brk('meal', 5, 30)] });
    expect(find(r, 'meal_break_missed')).toBeUndefined();
  });

  test('meal starting at 5:01 of work is late', () => {
    const r = run({ hours: 8.5, breaks: [...rests(2, 6.5), brk('meal', 5 + 1 / 60, 30)] });
    const v = find(r, 'meal_break_missed');
    expect(v).toBeDefined();
    expect(v!.description).toMatch(/started after 5h 1m/);
  });

  test('rest breaks before the meal count as worked time for the 5-hour clock', () => {
    // 10-min rest at 2h is paid, so a meal at clock +5h is at worked 5:00.
    const r = run({ hours: 8.5, breaks: [brk('rest', 2, 10), brk('meal', 5, 30), brk('rest', 7, 10)] });
    expect(find(r, 'meal_break_missed')).toBeUndefined();
  });

  test('a meal after an earlier meal resets nothing: worked time before it is net of the first', () => {
    // Meal 1 at 1h (30m) then work; worked time at clock 5.5h is 5.0h.
    const r = run({ hours: 6, breaks: [brk('meal', 1, 30), ...rests(3)] });
    expect(find(r, 'meal_break_missed')).toBeUndefined();
  });

  test('29-minute meal does not qualify and is counted as paid time', () => {
    const r = run({ hours: 8, breaks: [...rests(2, 6), brk('meal', 4, 29)] });
    const v = find(r, 'meal_break_missed');
    expect(v).toBeDefined();
    expect(v!.description).toMatch(/29-minute/);
    expect(r.shift.unpaidBreakMinutes).toBe(0);
    expect(r.shift.workedMinutes).toBe(480);
  });

  test('30-minute meal qualifies and is unpaid', () => {
    const r = run({ hours: 8.5, breaks: [...rests(2, 6.5), brk('meal', 4, 30)] });
    expect(find(r, 'meal_break_missed')).toBeUndefined();
    expect(r.shift.unpaidBreakMinutes).toBe(30);
    expect(r.shift.workedMinutes).toBe(480);
    expect(r.workday.workedHours).toBe(8);
    expect(find(r, 'overtime_warning')).toBeUndefined();
  });

  test('an open meal break is closed at clock-out', () => {
    const r = run({ hours: 6, breaks: [...rests(2), { type: 'meal', start: at(4.5), end: null }] });
    expect(r.shift.unpaidBreakMinutes).toBe(90);
    expect(r.shift.workedMinutes).toBe(270);
    // 4.5h worked: no meal needed.
    expect(find(r, 'meal_break_missed')).toBeUndefined();
  });
});

describe('CA meal waivers', () => {
  test('waiver on a 5.5h workday is recorded as info, not a violation', () => {
    const r = run({ hours: 5.5, breaks: rests(2), waivers: { firstMeal: true } });
    expect(find(r, 'meal_break_missed')).toBeUndefined();
    const w = find(r, 'meal_break_waived');
    expect(w!.severity).toBe('info');
    expect(w!.premiumHours).toBe(0);
    expect(r.missedMealBreak).toBe(false);
  });

  test('waiver is valid at exactly 6:00', () => {
    const r = run({ hours: 6, breaks: rests(2), waivers: { firstMeal: true } });
    expect(types(r)).toEqual(['meal_break_waived']);
  });

  test('waiver is not valid at 6:01 — still a violation', () => {
    const r = run({ hours: 6 + 1 / 60, breaks: rests(2, 4), waivers: { firstMeal: true } });
    const v = find(r, 'meal_break_missed');
    expect(v).toBeDefined();
    expect(v!.description).toMatch(/not valid for workdays over 6 hours/);
    expect(find(r, 'meal_break_waived')).toBeUndefined();
  });

  test('no waiver means a 5.5h day without a meal is a violation', () => {
    const r = run({ hours: 5.5, breaks: rests(2) });
    expect(find(r, 'meal_break_missed')).toBeDefined();
  });
});

describe('CA second meal period', () => {
  const firstMealAndRests = [brk('meal', 4, 30), ...rests(2, 6.5, 9)];

  test('exactly 10:00 worked needs no second meal', () => {
    const r = run({ hours: 10.5, breaks: firstMealAndRests });
    expect(r.workday.workedHours).toBe(10);
    expect(find(r, 'second_meal_break_missed')).toBeUndefined();
  });

  test('over 10h worked without a second meal is a violation', () => {
    const r = run({ hours: 11, breaks: firstMealAndRests });
    const v = find(r, 'second_meal_break_missed');
    expect(v).toBeDefined();
    expect(v!.premiumHours).toBe(1);
  });

  test('second meal starting by the end of the 10th hour satisfies it', () => {
    // worked at clock 10h = 10 - 0.5 = 9.5h
    const r = run({ hours: 12, breaks: [...firstMealAndRests, brk('meal', 10, 30)] });
    expect(find(r, 'second_meal_break_missed')).toBeUndefined();
    expect(r.shift.unpaidBreakMinutes).toBe(60);
  });

  test('second-meal waiver valid when <=12h and the first meal was taken', () => {
    const r = run({ hours: 12.5, breaks: firstMealAndRests, waivers: { secondMeal: true } });
    expect(r.workday.workedHours).toBe(12);
    expect(find(r, 'second_meal_break_missed')).toBeUndefined();
    expect(find(r, 'meal_break_waived')).toBeDefined();
  });

  test('second-meal waiver not valid over 12h', () => {
    const r = run({ hours: 13, breaks: firstMealAndRests, waivers: { secondMeal: true } });
    const v = find(r, 'second_meal_break_missed');
    expect(v!.description).toMatch(/not valid for workdays over 12 hours/);
  });

  test('both meals missed: two alerts but only ONE meal premium for the workday', () => {
    const r = run({ hours: 11, breaks: rests(2, 6, 9) });
    expect(find(r, 'meal_break_missed')!.premiumHours).toBe(1);
    expect(find(r, 'second_meal_break_missed')!.premiumHours).toBe(0);
    expect(r.workday.mealPremiumHours).toBe(1);
  });
});

describe('CA rest breaks', () => {
  test('required counts at each boundary', () => {
    expect(requiredRestBreaks(3.5 * HOUR - MIN)).toBe(0);
    expect(requiredRestBreaks(3.5 * HOUR)).toBe(1);
    expect(requiredRestBreaks(6 * HOUR)).toBe(1);
    expect(requiredRestBreaks(6 * HOUR + MIN)).toBe(2);
    expect(requiredRestBreaks(10 * HOUR)).toBe(2);
    expect(requiredRestBreaks(10 * HOUR + MIN)).toBe(3);
    expect(requiredRestBreaks(14 * HOUR)).toBe(3);
    expect(requiredRestBreaks(14 * HOUR + MIN)).toBe(4);
  });

  test('3h29m with no rest is fine', () => {
    const r = run({ hours: 3.5 - 1 / 60 });
    expect(r.violations).toEqual([]);
  });

  test('3.5h with no rest is a violation', () => {
    const r = run({ hours: 3.5 });
    const v = find(r, 'rest_break_missed');
    expect(v!.premiumHours).toBe(1);
    expect(v!.description).toMatch(/requires 1/);
    expect(r.missedRestBreak).toBe(true);
  });

  test('a 10-minute rest satisfies 3.5h; a 9-minute one does not', () => {
    expect(find(run({ hours: 3.5, breaks: [brk('rest', 2, 10)] }), 'rest_break_missed')).toBeUndefined();
    const short = find(run({ hours: 3.5, breaks: [brk('rest', 2, 9)] }), 'rest_break_missed');
    expect(short!.description).toMatch(/under 10 minutes/);
  });

  test('rest breaks are paid time', () => {
    const r = run({ hours: 4, breaks: [brk('rest', 2, 10)] });
    expect(r.shift.workedMinutes).toBe(240);
    expect(r.shift.paidBreakMinutes).toBe(10);
  });

  test('6:01 needs two rest breaks', () => {
    const r = run({ hours: 6.5 + 1 / 60, breaks: [brk('meal', 3, 30), ...rests(2)] });
    expect(find(r, 'rest_break_missed')!.description).toMatch(/requires 2.*1 recorded/);
  });

  test('premium cap: rest and meal both missed -> one of each', () => {
    const r = run({ hours: 11 });
    expect(r.workday.mealPremiumHours).toBe(1);
    expect(r.workday.restPremiumHours).toBe(1);
    const premiums = r.violations.reduce((s, v) => s + v.premiumHours, 0);
    expect(premiums).toBe(2);
  });
});

describe('CA overtime', () => {
  // A compliant day of `worked` hours: meal at 4h, rests every ~3h.
  const compliantDay = (worked: number) => {
    const breaks = [brk('meal', 4, 30), ...rests(2, 6, 9, 12)].filter((b) => Date.parse(String(b.start)) < WED_8AM + (worked + 0.5) * HOUR);
    return { hours: worked + 0.5, breaks };
  };

  test('8h is not overtime', () => {
    const r = run(compliantDay(8));
    expect(find(r, 'overtime_warning')).toBeUndefined();
    expect(r.workday.regularHours).toBe(8);
  });

  test('8.5h -> 0.5h daily OT', () => {
    const r = run(compliantDay(8.5));
    expect(find(r, 'overtime_warning')!.hours).toBe(0.5);
    expect(r.workday.overtimeHours).toBe(0.5);
  });

  test('12h -> 4h OT, no double time', () => {
    const r = run({ ...compliantDay(12), waivers: { secondMeal: true } });
    expect(find(r, 'overtime_warning')!.hours).toBe(4);
    expect(find(r, 'double_time_warning')).toBeUndefined();
  });

  test('13h -> 4h OT and 1h double time', () => {
    const r = run(compliantDay(13));
    expect(find(r, 'overtime_warning')!.hours).toBe(4);
    expect(find(r, 'double_time_warning')!.hours).toBe(1);
    expect(r.workday.doubleTimeHours).toBe(1);
  });

  test('two shifts on the same company-local day add up (evening shift past UTC midnight)', () => {
    // 09:00-13:00 PST and 17:00-22:00 PST; the second starts 01:00Z on Mar 5.
    const morning = { clockIn: at(1), clockOut: at(5), breaks: rests(2) };
    const r = detectShiftViolations({
      shift: { clockIn: at(9), clockOut: at(14), breaks: rests(11) },
      priorShifts: [morning],
      state: 'CA',
      timezone: TZ,
    });
    expect(r.workday.date).toBe('2026-03-04');
    expect(r.workday.workedHours).toBe(9);
    expect(find(r, 'overtime_warning')!.hours).toBe(1);
    // The 4h gap between shifts is an off-duty meal period.
    expect(find(r, 'meal_break_missed')).toBeUndefined();
  });

  test('a gap under 30 min between shifts is not a meal', () => {
    const first = { clockIn: at(0), clockOut: at(4), breaks: rests(2) };
    const r = detectShiftViolations({
      shift: { clockIn: at(4 + 20 / 60), clockOut: at(8 + 20 / 60), breaks: rests(6) },
      priorShifts: [first],
      state: 'CA',
      timezone: TZ,
    });
    expect(find(r, 'meal_break_missed')).toBeDefined();
  });

  test('prior shifts that start after the current one are ignored', () => {
    const later = { clockIn: at(10), clockOut: at(14), breaks: [] };
    const r = run({ ...compliantDay(8), priorShifts: [later] });
    expect(r.workday.workedHours).toBe(8);
  });
});

describe('weekly overtime and 7th day', () => {
  // Workweek Sun 2026-03-01 .. Sat 2026-03-07 (PST throughout).
  const SUN_8AM = Date.parse('2026-03-01T16:00:00Z');
  const dayShift = (dayIndex: number, hours: number) => ({
    clockIn: iso(SUN_8AM + dayIndex * 24 * HOUR),
    clockOut: iso(SUN_8AM + dayIndex * 24 * HOUR + hours * HOUR),
    breaks: [] as BreakInput[],
  });

  test('FLSA (TX): 40h by Thursday, 2h Friday -> 2h weekly OT', () => {
    const prior = [0, 1, 2, 3, 4].map((d) => dayShift(d, 8));
    const r = detectShiftViolations({ shift: dayShift(5, 2), priorShifts: prior, state: 'TX', timezone: TZ });
    expect(r.ruleSet).toBe('FLSA');
    expect(find(r, 'weekly_overtime')!.hours).toBe(2);
    expect(r.violations.map((v) => v.type)).toEqual(['weekly_overtime']);
  });

  test('FLSA: exactly 40h is not overtime; a 12h day is not daily OT outside CA', () => {
    const prior = [0, 1, 2].map((d) => dayShift(d, 12));
    const r = detectShiftViolations({ shift: dayShift(3, 4), priorShifts: prior, state: 'TX', timezone: TZ });
    expect(r.violations).toEqual([]);
  });

  test('CA: weekly OT counts only regular (non-daily-OT) hours', () => {
    // 4 x 10h = 32 regular + 8 daily OT; a 10h 5th day reaches 40 regular, not more.
    const prior = [0, 1, 2, 3].map((d) => dayShift(d, 10));
    const r = detectShiftViolations({
      shift: dayShift(4, 10), priorShifts: prior, state: 'CA', timezone: TZ,
    });
    expect(find(r, 'weekly_overtime')).toBeUndefined();
    expect(find(r, 'overtime_warning')!.hours).toBe(2);
  });

  test('CA: 5 x 8h then 3h on Friday -> 3h weekly OT', () => {
    const prior = [0, 1, 2, 3, 4].map((d) => dayShift(d, 8));
    const r = detectShiftViolations({ shift: dayShift(5, 3), priorShifts: prior, state: 'CA', timezone: TZ });
    expect(find(r, 'weekly_overtime')!.hours).toBe(3);
    expect(r.workday.regularHours).toBe(0);
  });

  test('CA: 7th consecutive day -> first 8h OT, rest double time', () => {
    const prior = [0, 1, 2, 3, 4, 5].map((d) => dayShift(d, 4));
    const r = detectShiftViolations({ shift: dayShift(6, 9), priorShifts: prior, state: 'CA', timezone: TZ });
    const v = find(r, 'seventh_day_overtime');
    expect(v).toBeDefined();
    expect(r.workday.seventhConsecutiveDay).toBe(true);
    expect(r.workday.overtimeHours).toBe(8);
    expect(r.workday.doubleTimeHours).toBe(1);
    expect(find(r, 'overtime_warning')).toBeUndefined();
  });

  test('CA: Saturday with a day off earlier in the week is not a 7th day', () => {
    const prior = [0, 1, 2, 4, 5].map((d) => dayShift(d, 4));
    const r = detectShiftViolations({ shift: dayShift(6, 4), priorShifts: prior, state: 'CA', timezone: TZ });
    expect(find(r, 'seventh_day_overtime')).toBeUndefined();
  });

  test('non-CA: no 7th-day rule', () => {
    const prior = [0, 1, 2, 3, 4, 5].map((d) => dayShift(d, 4));
    const r = detectShiftViolations({ shift: dayShift(6, 9), priorShifts: prior, state: 'NY', timezone: 'America/New_York' });
    expect(r.violations).toEqual([]);
  });

  test('shifts from the previous workweek are ignored', () => {
    const lastWeek = [-6, -5, -4, -3, -2, -1].map((d) => dayShift(d, 8));
    const r = detectShiftViolations({ shift: dayShift(0, 8), priorShifts: lastWeek, state: 'TX', timezone: TZ });
    expect(r.violations).toEqual([]);
  });
});

describe('other states', () => {
  test('non-CA states get no meal or rest alerts', () => {
    const r = run({ hours: 11, state: 'TX' });
    expect(r.violations).toEqual([]);
    expect(r.missedMealBreak).toBe(false);
  });

  test('missing state falls back to FLSA only', () => {
    const r = run({ hours: 11, state: null });
    expect(r.ruleSet).toBe('FLSA');
    expect(r.violations).toEqual([]);
  });

  test('state code is case-insensitive', () => {
    expect(run({ hours: 6, state: 'ca' }).ruleSet).toBe('CA');
  });
});

describe('DST in America/Los_Angeles', () => {
  test('spring forward: 00:30 PST to 08:30 PDT is 7 real hours, not 8', () => {
    const r = detectShiftViolations({
      shift: {
        clockIn: '2026-03-08T08:30:00Z', // 00:30 PST
        clockOut: '2026-03-08T15:30:00Z', // 08:30 PDT
        breaks: [
          { type: 'meal', start: '2026-03-08T12:00:00Z', end: '2026-03-08T12:30:00Z' },
          { type: 'rest', start: '2026-03-08T10:00:00Z', end: '2026-03-08T10:10:00Z' },
          { type: 'rest', start: '2026-03-08T14:00:00Z', end: '2026-03-08T14:10:00Z' },
        ],
      },
      state: 'CA',
      timezone: TZ,
    });
    expect(r.workday.date).toBe('2026-03-08');
    expect(r.shift.grossMinutes).toBe(420);
    expect(r.workday.workedHours).toBe(6.5);
    expect(r.violations).toEqual([]);
  });

  test('fall back: 00:30 PDT to 08:00 PST is 8.5 real hours -> 0.5h OT', () => {
    const r = detectShiftViolations({
      shift: {
        clockIn: '2026-11-01T07:30:00Z', // 00:30 PDT
        clockOut: '2026-11-01T16:00:00Z', // 08:00 PST
        breaks: [
          { type: 'meal', start: '2026-11-01T11:00:00Z', end: '2026-11-01T11:30:00Z' },
          { type: 'rest', start: '2026-11-01T09:00:00Z', end: '2026-11-01T09:10:00Z' },
          { type: 'rest', start: '2026-11-01T14:00:00Z', end: '2026-11-01T14:10:00Z' },
        ],
      },
      state: 'CA',
      timezone: TZ,
    });
    expect(r.workday.date).toBe('2026-11-01');
    expect(r.workday.workedHours).toBe(8);
    expect(find(r, 'overtime_warning')).toBeUndefined();
  });

  test('fall back without a meal: 9 real hours -> 1h OT', () => {
    const r = detectShiftViolations({
      shift: { clockIn: '2026-11-01T07:00:00Z', clockOut: '2026-11-01T16:00:00Z', breaks: [] },
      state: 'CA',
      timezone: TZ,
    });
    expect(find(r, 'overtime_warning')!.hours).toBe(1);
  });
});

describe('worker attestation', () => {
  test('attested missed meal on a compliant record still raises one violation', () => {
    const r = run({ hours: 8.5, breaks: [brk('meal', 4, 30), ...rests(2, 6.5)], attested: { missedMeal: true } });
    const v = find(r, 'meal_break_missed');
    expect(v!.title).toMatch(/worker reported/);
    expect(v!.premiumHours).toBe(1);
  });

  test('attested missed meal on a 4h day raises nothing (no meal owed)', () => {
    const r = run({ hours: 4, breaks: rests(2), attested: { missedMeal: true } });
    expect(find(r, 'meal_break_missed')).toBeUndefined();
  });

  test('attested missed rest when the record looks fine', () => {
    const r = run({ hours: 4, breaks: rests(2), attested: { missedRest: true } });
    expect(find(r, 'rest_break_missed')!.premiumHours).toBe(1);
  });
});

describe('shiftMetrics', () => {
  test('clamps breaks to the shift and ignores overlap', () => {
    const m = shiftMetrics({
      clockIn: at(0),
      clockOut: at(8),
      breaks: [
        { type: 'meal', start: at(-1), end: at(0.25) }, // starts before clock-in: 15 min, short
        { type: 'meal', start: at(4), end: at(4.75) }, // 45 min
        { type: 'meal', start: at(4.5), end: at(5) }, // overlaps: 15 min left, short
      ],
    });
    expect(m.unpaidMs).toBe(45 * MIN);
    expect(m.workedMs).toBe(8 * HOUR - 45 * MIN);
  });
});

describe('zoned-time', () => {
  test('local date key and workweek start', () => {
    expect(localDateKey('2026-03-05T01:00:00Z', TZ)).toBe('2026-03-04');
    expect(localDateKey('2026-03-05T01:00:00Z', 'UTC')).toBe('2026-03-05');
    expect(workweekStartKey('2026-03-04')).toBe('2026-03-01');
    expect(workweekStartKey('2026-03-01')).toBe('2026-03-01');
    expect(workweekStartKey('2026-03-07')).toBe('2026-03-01');
  });

  test('start of local day across DST', () => {
    expect(startOfLocalDay('2026-03-08', TZ).toISOString()).toBe('2026-03-08T08:00:00.000Z');
    expect(startOfLocalDay('2026-03-09', TZ).toISOString()).toBe('2026-03-09T07:00:00.000Z');
    expect(startOfLocalDay('2026-11-01', TZ).toISOString()).toBe('2026-11-01T07:00:00.000Z');
    expect(startOfLocalDay('2026-11-02', TZ).toISOString()).toBe('2026-11-02T08:00:00.000Z');
    expect(startOfLocalDay('2026-06-01', 'America/New_York').toISOString()).toBe('2026-06-01T04:00:00.000Z');
  });

  test('dashboard ranges start at company-local midnight', () => {
    // 4:30pm PST on Mar 4 is already Mar 5 in UTC.
    const now = new Date('2026-03-05T00:30:00Z');
    expect(rangeStart('today', TZ, now).toISOString()).toBe('2026-03-04T08:00:00.000Z');
    expect(rangeStart('week', TZ, now).toISOString()).toBe('2026-02-25T08:00:00.000Z');
    expect(rangeStart('month', TZ, now).toISOString()).toBe('2026-02-04T08:00:00.000Z');
  });

  test('addMonths clamps to month end; invalid zones fall back', () => {
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
    expect(resolveTimezone('Not/AZone')).toBe('America/Los_Angeles');
    expect(resolveTimezone('')).toBe('America/Los_Angeles');
    expect(resolveTimezone('America/Chicago')).toBe('America/Chicago');
  });
});
