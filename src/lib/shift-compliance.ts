// Shift compliance detection: meal periods, rest breaks and overtime.
//
// Pure — no database, no clock. The clock-out route and the safety-net sweep
// (src/lib/shift-compliance-runner.js) load the rows and hand them here; every
// rule lives in this file so it can be tested at each boundary.
//
// What is checked
//   California (Labor Code 226.7 / 512, IWC Wage Orders, Brinker):
//     - 1st meal period of >= 30 min must START by the end of the 5th hour of
//       work when the workday is over 5 hours. Waivable by mutual consent only
//       when the workday is no more than 6 hours.
//     - 2nd meal period must START by the end of the 10th hour when the workday
//       is over 10 hours. Waivable only when the workday is no more than 12
//       hours AND the 1st meal was not waived.
//     - 10-min paid rest break per 4 hours or major fraction: 3.5h-6h -> 1,
//       >6h-10h -> 2, >10h-14h -> 3, and so on.
//     - Daily OT over 8h, double time over 12h, weekly OT over 40 regular
//       hours, 7th consecutive day of the workweek (first 8h at 1.5x, rest 2x).
//     - At most ONE meal premium and ONE rest premium per workday.
//   Every other state: FLSA weekly OT over 40, plus that state's daily OT /
//   double time if src/lib/state-compliance.ts defines one. No meal/rest
//   rules outside California are enforced here.
//
// Conventions / assumptions (see the PR for what needs legal sign-off)
//   - A "workday" is the company-local calendar date of a shift's clock-in; a
//     shift crossing midnight counts wholly to the day it started.
//   - The workweek starts Sunday 00:00 company-local unless weekStartsOn says
//     otherwise.
//   - Rest breaks are paid. A meal break is unpaid only if it is a qualifying
//     (>= 30 min) meal period; a shorter "meal" is counted as paid time, since
//     it is not a bona fide off-duty meal period.
//   - Off-the-clock gaps of >= 30 min between two shifts on the same workday
//     count as meal periods (the worker was relieved of duty).
//   - Durations come from absolute instants, so DST changes never add or
//     remove an hour; the zone only decides which day/week a shift is in.

import { STATE_COMPLIANCE } from './state-compliance';
import { localDateKey, resolveTimezone, workweekStartKey, addDays } from './zoned-time';

const MIN = 60_000;
const HOUR = 60 * MIN;

export type AlertType =
  | 'meal_break_missed'
  | 'second_meal_break_missed'
  | 'meal_break_waived'
  | 'rest_break_missed'
  | 'overtime_warning'
  | 'double_time_warning'
  | 'weekly_overtime'
  | 'seventh_day_overtime'
  | 'shift_open_too_long';

export type Severity = 'info' | 'warning' | 'violation';

export interface BreakInput {
  start: Date | string;
  /** null = still open; it is closed at the shift's clock-out. */
  end: Date | string | null;
  type: string;
}

export interface ShiftInput {
  clockIn: Date | string;
  clockOut: Date | string;
  breaks?: BreakInput[];
}

export interface DetectInput {
  /** The shift being closed. */
  shift: ShiftInput;
  /**
   * The worker's other CLOSED shifts in the same workweek. Shifts that start at
   * or after `shift` are ignored, so passing a wider set is harmless.
   */
  priorShifts?: ShiftInput[];
  state: string | null | undefined;
  timezone: string | null | undefined;
  /** Recorded mutual-consent waivers for this workday. */
  waivers?: { firstMeal?: boolean; secondMeal?: boolean };
  /** Worker's own clock-out attestation. */
  attested?: { missedMeal?: boolean; missedRest?: boolean };
  /** 0 = Sunday. */
  weekStartsOn?: number;
}

export interface Violation {
  type: AlertType;
  severity: Severity;
  title: string;
  description: string;
  /** Hours relevant to the alert (worked hours, OT hours...). */
  hours: number;
  /** Premium hours of pay owed for this item (0 or 1); max 1 meal + 1 rest per workday. */
  premiumHours: number;
}

export interface DetectionResult {
  violations: Violation[];
  shift: {
    grossMinutes: number;
    unpaidBreakMinutes: number;
    paidBreakMinutes: number;
    workedMinutes: number;
  };
  workday: {
    date: string;
    workedHours: number;
    regularHours: number;
    overtimeHours: number;
    doubleTimeHours: number;
    weeklyOvertimeHours: number;
    seventhConsecutiveDay: boolean;
    mealPremiumHours: number;
    restPremiumHours: number;
  };
  missedMealBreak: boolean;
  missedRestBreak: boolean;
  /** Rules applied: 'CA' or 'FLSA'. */
  ruleSet: 'CA' | 'FLSA';
}

const toMs = (v: Date | string): number => new Date(v).getTime();
const round2 = (n: number): number => Math.round(n * 100) / 100;

interface Interval { start: number; end: number }

interface ShiftMetrics {
  start: number;
  end: number;
  grossMs: number;
  workedMs: number;
  unpaidMs: number;
  paidBreakMs: number;
  /** Qualifying (>=30 min) meal periods, clamped to the shift. */
  meals: Interval[];
  /** Short (<30 min) meal-type breaks, for the violation description. */
  shortMeals: Interval[];
  /** Rest breaks of >= 10 minutes. */
  qualifyingRests: number;
  restCount: number;
}

/** Break/hour figures for one shift. Exported for the route's totals. */
export function shiftMetrics(shift: ShiftInput): ShiftMetrics {
  const start = toMs(shift.clockIn);
  const end = Math.max(start, toMs(shift.clockOut));
  const clamped = (shift.breaks || [])
    .map((b) => {
      const s = Math.max(start, Math.min(end, toMs(b.start)));
      const e = Math.max(s, Math.min(end, b.end == null ? end : toMs(b.end)));
      return { start: s, end: e, type: String(b.type || '').toLowerCase() };
    })
    .filter((b) => Number.isFinite(b.start) && Number.isFinite(b.end) && b.end > b.start)
    .sort((a, b) => a.start - b.start);

  // Overlapping records would double-count; trim each to begin after the last.
  let cursor = start;
  const breaks = clamped
    .map((b) => {
      const s = Math.max(b.start, cursor);
      cursor = Math.max(cursor, b.end);
      return { ...b, start: s };
    })
    .filter((b) => b.end > b.start);

  const meals: Interval[] = [];
  const shortMeals: Interval[] = [];
  let unpaidMs = 0;
  let paidBreakMs = 0;
  let qualifyingRests = 0;
  let restCount = 0;
  for (const b of breaks) {
    const dur = b.end - b.start;
    if (b.type === 'meal' && dur >= 30 * MIN) {
      meals.push({ start: b.start, end: b.end });
      unpaidMs += dur;
    } else {
      if (b.type === 'meal') shortMeals.push({ start: b.start, end: b.end });
      if (b.type === 'rest') {
        restCount += 1;
        if (dur >= 10 * MIN) qualifyingRests += 1;
      }
      paidBreakMs += dur;
    }
  }

  const grossMs = end - start;
  return {
    start,
    end,
    grossMs,
    workedMs: grossMs - unpaidMs,
    unpaidMs,
    paidBreakMs,
    meals,
    shortMeals,
    qualifyingRests,
    restCount,
  };
}

/** CA rest breaks owed for a workday of `workedMs`. */
export function requiredRestBreaks(workedMs: number): number {
  if (workedMs < 3.5 * HOUR) return 0;
  if (workedMs <= 6 * HOUR) return 1;
  if (workedMs <= 10 * HOUR) return 2;
  return 3 + Math.ceil(Math.max(0, workedMs - 14 * HOUR) / (4 * HOUR));
}

interface DayRules {
  dailyOt: number | null;
  doubleTime: number | null;
  weekly: number;
  seventhDay: boolean;
}

function rulesFor(state: string | null | undefined): { ruleSet: 'CA' | 'FLSA'; day: DayRules } {
  const code = String(state || '').trim().toUpperCase();
  const rules = STATE_COMPLIANCE[code];
  if (code === 'CA') {
    const w = rules?.wage;
    return {
      ruleSet: 'CA',
      day: {
        dailyOt: w?.overtimeThresholdDaily ?? 8,
        doubleTime: w?.doubleTimeThresholdDaily ?? 12,
        weekly: w?.overtimeThresholdWeekly ?? 40,
        seventhDay: true,
      },
    };
  }
  return {
    ruleSet: 'FLSA',
    day: {
      dailyOt: rules?.wage.overtimeThresholdDaily ?? null,
      doubleTime: rules?.wage.doubleTimeThresholdDaily ?? null,
      weekly: rules?.wage.overtimeThresholdWeekly ?? 40,
      seventhDay: false,
    },
  };
}

/** Splits a day's worked hours into regular / OT / DT. */
function splitDay(hours: number, rules: DayRules, seventh: boolean) {
  if (seventh) {
    return { regular: 0, ot: Math.min(hours, 8), dt: Math.max(0, hours - 8) };
  }
  if (rules.dailyOt == null) return { regular: hours, ot: 0, dt: 0 };
  const dtAt = rules.doubleTime ?? Infinity;
  return {
    regular: Math.min(hours, rules.dailyOt),
    ot: Math.max(0, Math.min(hours, dtAt) - rules.dailyOt),
    dt: Math.max(0, hours - dtAt),
  };
}

const fmtH = (ms: number): string => {
  const totalMin = Math.round(ms / MIN);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
};

export function detectShiftViolations(input: DetectInput): DetectionResult {
  const tz = resolveTimezone(input.timezone);
  const { ruleSet, day: dayRules } = rulesFor(input.state);
  const weekStartsOn = input.weekStartsOn ?? 0;

  const current = shiftMetrics(input.shift);
  const dayKey = localDateKey(new Date(current.start), tz);
  const weekStart = workweekStartKey(dayKey, weekStartsOn);

  const prior = (input.priorShifts || [])
    .map((s) => ({ metrics: shiftMetrics(s), key: localDateKey(s.clockIn, tz) }))
    .filter((p) => p.metrics.start < current.start && p.key >= weekStart && p.key <= dayKey);

  // ── Workday timeline ────────────────────────────────────────────────────────
  const dayShifts = [...prior.filter((p) => p.key === dayKey).map((p) => p.metrics), current]
    .sort((a, b) => a.start - b.start);

  // Meal periods measured in worked time at their start.
  const mealsAt: { workedAtStart: number; dur: number }[] = [];
  const shortMealsDur: number[] = [];
  let workedSoFar = 0;
  let qualifyingRests = 0;
  let restCount = 0;
  let prevEnd: number | null = null;
  for (const s of dayShifts) {
    if (prevEnd != null && s.start - prevEnd >= 30 * MIN) {
      mealsAt.push({ workedAtStart: workedSoFar, dur: s.start - prevEnd });
    }
    // Worked time accrues between meals; rest and short breaks are paid.
    let t = s.start;
    for (const m of s.meals) {
      workedSoFar += m.start - t;
      mealsAt.push({ workedAtStart: workedSoFar, dur: m.end - m.start });
      t = m.end;
    }
    workedSoFar += s.end - t;
    for (const m of s.shortMeals) shortMealsDur.push(m.end - m.start);
    qualifyingRests += s.qualifyingRests;
    restCount += s.restCount;
    prevEnd = s.end;
  }
  const dayWorkedMs = workedSoFar;
  const dayHours = dayWorkedMs / HOUR;

  const violations: Violation[] = [];
  let mealPremium = 0;
  let restPremium = 0;
  const pushMeal = (v: Omit<Violation, 'premiumHours'>) => {
    const premium = v.severity === 'violation' && mealPremium === 0 ? 1 : 0;
    mealPremium += premium;
    violations.push({ ...v, premiumHours: premium });
  };
  const pushRest = (v: Omit<Violation, 'premiumHours'>) => {
    const premium = v.severity === 'violation' && restPremium === 0 ? 1 : 0;
    restPremium += premium;
    violations.push({ ...v, premiumHours: premium });
  };

  const hoursR = round2(dayHours);

  if (ruleSet === 'CA') {
    const waivers = input.waivers || {};
    // ── 1st meal ──────────────────────────────────────────────────────────────
    let firstWaived = false;
    if (dayWorkedMs > 5 * HOUR) {
      const first = mealsAt[0];
      const onTime = first != null && first.workedAtStart <= 5 * HOUR;
      if (!onTime) {
        if (waivers.firstMeal && dayWorkedMs <= 6 * HOUR) {
          firstWaived = true;
          violations.push({
            type: 'meal_break_waived',
            severity: 'info',
            title: 'Meal period waived',
            description: `Workday of ${fmtH(dayWorkedMs)} with no meal period; a mutual-consent waiver was recorded (allowed only for workdays of 6 hours or less).`,
            hours: hoursR,
            premiumHours: 0,
          });
        } else {
          let why: string;
          if (first) {
            why = `the first meal period started after ${fmtH(first.workedAtStart)} of work (must start by the end of the 5th hour)`;
          } else if (shortMealsDur.length) {
            why = `only ${shortMealsDur.map((d) => `${Math.floor(d / MIN)}-minute`).join(', ')} meal break(s) were recorded (a meal period must be at least 30 minutes)`;
          } else {
            why = 'no meal period of 30+ minutes was recorded';
          }
          if (waivers.firstMeal && dayWorkedMs > 6 * HOUR) {
            why += '; a meal waiver was recorded but is not valid for workdays over 6 hours';
          }
          pushMeal({
            type: 'meal_break_missed',
            severity: 'violation',
            title: 'Meal period missed or late',
            description: `Workday of ${fmtH(dayWorkedMs)}: ${why}.`,
            hours: hoursR,
          });
        }
      }
    }

    // ── 2nd meal ──────────────────────────────────────────────────────────────
    if (dayWorkedMs > 10 * HOUR) {
      const second = mealsAt[1];
      const onTime = second != null && second.workedAtStart <= 10 * HOUR;
      if (!onTime) {
        const firstWasWaived = firstWaived;
        if (waivers.secondMeal && dayWorkedMs <= 12 * HOUR && !firstWasWaived) {
          violations.push({
            type: 'meal_break_waived',
            severity: 'info',
            title: 'Second meal period waived',
            description: `Workday of ${fmtH(dayWorkedMs)} with no second meal period; a mutual-consent waiver was recorded (allowed only for workdays of 12 hours or less when the first meal was taken).`,
            hours: hoursR,
            premiumHours: 0,
          });
        } else {
          let why = second
            ? `the second meal period started after ${fmtH(second.workedAtStart)} of work (must start by the end of the 10th hour)`
            : 'no second meal period of 30+ minutes was recorded';
          if (waivers.secondMeal) {
            why += dayWorkedMs > 12 * HOUR
              ? '; a second-meal waiver was recorded but is not valid for workdays over 12 hours'
              : '; a second-meal waiver was recorded but is not valid when the first meal was waived';
          }
          pushMeal({
            type: 'second_meal_break_missed',
            severity: 'violation',
            title: 'Second meal period missed or late',
            description: `Workday of ${fmtH(dayWorkedMs)}: ${why}.`,
            hours: hoursR,
          });
        }
      }
    }

    if (input.attested?.missedMeal && dayWorkedMs > 5 * HOUR
      && !violations.some((v) => v.type === 'meal_break_missed' || v.type === 'second_meal_break_missed')) {
      pushMeal({
        type: 'meal_break_missed',
        severity: 'violation',
        title: 'Meal period missed (worker reported)',
        description: `Workday of ${fmtH(dayWorkedMs)}: the worker attested at clock-out that a meal period was missed, late or interrupted.`,
        hours: hoursR,
      });
    }

    // ── Rest breaks ───────────────────────────────────────────────────────────
    const required = requiredRestBreaks(dayWorkedMs);
    if (required > 0 && qualifyingRests < required) {
      const short = restCount - qualifyingRests;
      pushRest({
        type: 'rest_break_missed',
        severity: 'violation',
        title: 'Rest break missed',
        description: `Workday of ${fmtH(dayWorkedMs)} requires ${required} paid 10-minute rest break(s); ${qualifyingRests} recorded${short > 0 ? ` (${short} more were under 10 minutes)` : ''}.`,
        hours: hoursR,
      });
    } else if (required > 0 && input.attested?.missedRest) {
      pushRest({
        type: 'rest_break_missed',
        severity: 'violation',
        title: 'Rest break missed (worker reported)',
        description: `Workday of ${fmtH(dayWorkedMs)}: the worker attested at clock-out that a rest break was missed or interrupted.`,
        hours: hoursR,
      });
    }
  }

  // ── Overtime ────────────────────────────────────────────────────────────────
  const hoursByDay = new Map<string, number>();
  for (const p of prior) hoursByDay.set(p.key, (hoursByDay.get(p.key) || 0) + p.metrics.workedMs / HOUR);
  hoursByDay.set(dayKey, dayHours);

  const dayIndex = (() => {
    let i = 0;
    while (addDays(weekStart, i) !== dayKey && i < 7) i += 1;
    return i;
  })();
  let seventh = false;
  if (dayRules.seventhDay && dayIndex === 6) {
    seventh = [0, 1, 2, 3, 4, 5].every((i) => (hoursByDay.get(addDays(weekStart, i)) || 0) > 0);
  }

  let priorRegular = 0;
  for (let i = 0; i < dayIndex; i += 1) {
    priorRegular += splitDay(hoursByDay.get(addDays(weekStart, i)) || 0, dayRules, false).regular;
  }
  const today = splitDay(dayHours, dayRules, seventh);
  const weeklyOt = Math.max(0, Math.min(today.regular, priorRegular + today.regular - dayRules.weekly));
  const regular = today.regular - weeklyOt;

  if (seventh) {
    violations.push({
      type: 'seventh_day_overtime',
      severity: 'warning',
      title: '7th consecutive day worked',
      description: `Worked all 7 days of the workweek. On the 7th day the first 8 hours are overtime (1.5x) and hours over 8 are double time: ${round2(today.ot)}h OT, ${round2(today.dt)}h double time.`,
      hours: round2(today.ot + today.dt),
      premiumHours: 0,
    });
  } else {
    if (today.ot > 0) {
      violations.push({
        type: 'overtime_warning',
        severity: 'warning',
        title: 'Daily overtime',
        description: `Worked ${fmtH(dayWorkedMs)} on ${dayKey}; ${round2(today.ot)}h is daily overtime (over ${dayRules.dailyOt}h) at 1.5x.`,
        hours: round2(today.ot),
        premiumHours: 0,
      });
    }
    if (today.dt > 0) {
      violations.push({
        type: 'double_time_warning',
        severity: 'warning',
        title: 'Double time',
        description: `Worked ${fmtH(dayWorkedMs)} on ${dayKey}; ${round2(today.dt)}h is over ${dayRules.doubleTime}h and owed at 2x.`,
        hours: round2(today.dt),
        premiumHours: 0,
      });
    }
  }
  if (weeklyOt > 0) {
    violations.push({
      type: 'weekly_overtime',
      severity: 'warning',
      title: 'Weekly overtime',
      description: `More than ${dayRules.weekly} regular hours in the workweek starting ${weekStart}; ${round2(weeklyOt)}h on ${dayKey} is weekly overtime at 1.5x.`,
      hours: round2(weeklyOt),
      premiumHours: 0,
    });
  }

  return {
    violations,
    shift: {
      grossMinutes: round2(current.grossMs / MIN),
      unpaidBreakMinutes: round2(current.unpaidMs / MIN),
      paidBreakMinutes: round2(current.paidBreakMs / MIN),
      workedMinutes: round2(current.workedMs / MIN),
    },
    workday: {
      date: dayKey,
      workedHours: hoursR,
      regularHours: round2(regular),
      overtimeHours: round2(today.ot + weeklyOt),
      doubleTimeHours: round2(today.dt),
      weeklyOvertimeHours: round2(weeklyOt),
      seventhConsecutiveDay: seventh,
      mealPremiumHours: mealPremium,
      restPremiumHours: restPremium,
    },
    missedMealBreak: mealPremium > 0,
    missedRestBreak: restPremium > 0,
    ruleSet,
  };
}

/** Alert types that describe the whole workday, so one row per workday is enough. */
export const WORKDAY_ALERT_TYPES: ReadonlySet<AlertType> = new Set<AlertType>([
  'meal_break_missed',
  'second_meal_break_missed',
  'meal_break_waived',
  'rest_break_missed',
  'overtime_warning',
  'double_time_warning',
  'weekly_overtime',
  'seventh_day_overtime',
]);

/** A shift still open after this long is flagged by the sweep. */
export const OPEN_SHIFT_ALERT_HOURS = 16;
