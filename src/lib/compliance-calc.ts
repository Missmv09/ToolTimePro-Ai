// Pure, testable compliance calculation logic.
//
// This module holds the math and decision logic behind the Shield compliance
// tools so it can be unit-tested in isolation (the pages that render it are
// thin wrappers around these functions). Nothing here touches React, the
// network, or the DOM.
//
// NOTE: these helpers encode California rules (Labor Code 201–203 and the AB5
// ABC test), which is what the Shield calculators present. State-by-state
// reference data lives in `state-compliance.ts`.

// ---------------------------------------------------------------------------
// Waiting-time penalty (CA Labor Code 203)
// ---------------------------------------------------------------------------

/**
 * Daily wage for an hourly worker who usually works `hoursPerDay`.
 *
 * Labor Code 203 continues "the wages of the employee" for each day late, so
 * the day rate is what the worker normally earns in a day, including the
 * daily overtime they regularly work (CA: 1.5x after 8 hours, 2x after 12).
 * A crew on 10-hour days is owed 10 hours' pay per day, not 8.
 */
export function dailyWageFromHourly(hourlyRate: number, hoursPerDay = 8): number {
  const hours = Math.max(0, hoursPerDay);
  const straight = Math.min(hours, 8);
  const overtime = Math.max(0, Math.min(hours, 12) - 8);
  const doubleTime = Math.max(0, hours - 12);
  return hourlyRate * (straight + overtime * 1.5 + doubleTime * 2);
}

/** Workdays in a year for a 5-day week (52 x 5). */
export const WORKDAYS_PER_YEAR = 260;

/**
 * Daily wage for a salaried worker: annual salary over the days they normally
 * work, not over 365 calendar days (which understates the day rate by ~29%).
 * Mamika v. Barca (1998) bases the penalty on the employee's daily rate of pay.
 */
export function dailyWageFromSalary(annualSalary: number, workdaysPerYear = WORKDAYS_PER_YEAR): number {
  return annualSalary / workdaysPerYear;
}

/**
 * Parse the "days late" field. Returns null for anything that isn't a
 * non-negative number. A part of a day counts as a full day (2.5 -> 3),
 * since the penalty runs for each day, or part of one, that pay is late.
 */
export function parseDaysLate(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  if (!Number.isFinite(value) || value < 0) return null;
  return Math.ceil(value);
}

export interface WaitingTimePenalty {
  /** Days actually used in the penalty, after clamping to [0, maxDays]. */
  effectiveDays: number;
  /** dailyWage * effectiveDays. */
  penalty: number;
}

/**
 * Waiting-time penalty: one day's wages for each day final pay is late, capped
 * at `maxDays` (30 under CA Labor Code 203). Negative `daysLate` clamps to 0.
 */
export function waitingTimePenalty(
  dailyWage: number,
  daysLate: number,
  maxDays = 30,
): WaitingTimePenalty {
  const effectiveDays = Math.min(Math.max(0, daysLate), maxDays);
  return { effectiveDays, penalty: dailyWage * effectiveDays };
}

// ---------------------------------------------------------------------------
// Final-pay deadline (CA Labor Code 201–202)
// ---------------------------------------------------------------------------

export type TerminationType = 'fired' | 'quit72' | 'quitless72' | 'layoff';

/**
 * The date final wages are due, given the last day worked (YYYY-MM-DD).
 * - fired / layoff / quit-with-72h-notice: due the last day worked.
 * - quit without 72h notice: due within 72 hours (last day + 3 days).
 * Anchored at local noon so a date-only input doesn't drift across a timezone.
 */
export function finalPayDeadline(type: TerminationType, lastDayISO: string): Date {
  const d = new Date(lastDayISO + 'T12:00:00');
  if (type === 'quitless72') {
    d.setDate(d.getDate() + 3);
  }
  return d;
}

// ---------------------------------------------------------------------------
// Worker classification — CA AB5 ABC test (interactive flowchart)
// ---------------------------------------------------------------------------

export type ClassificationResult = 'employee' | 'contractor' | null;

export interface ClassificationQuestion {
  id: string;
  text: string;
  subtext: string;
  yesLeadsTo: string | ClassificationResult;
  noLeadsTo: string | ClassificationResult;
}

/**
 * The ABC-test decision graph. A worker is an employee unless the hiring
 * entity clears every prong:
 *   A — no control over how / when / where the work is done
 *   B — the work is outside the company's usual business
 *   C — the worker runs an independent business (own entity, tools, insurance)
 * Any failed prong routes straight to 'employee'; only passing all of them
 * reaches 'contractor'.
 */
export const CLASSIFICATION_QUESTIONS: Record<string, ClassificationQuestion> = {
  start: {
    id: 'start',
    text: 'Do you control HOW the work is done?',
    subtext:
      'Do you provide training, set specific methods/procedures, require approval of work methods, or supervise how tasks are performed?',
    yesLeadsTo: 'employee',
    noLeadsTo: 'q2',
  },
  q2: {
    id: 'q2',
    text: 'Do you control WHEN the work is done?',
    subtext:
      "Do you set the worker's schedule, require specific hours, or dictate when work must be performed?",
    yesLeadsTo: 'employee',
    noLeadsTo: 'q3',
  },
  q3: {
    id: 'q3',
    text: 'Do you control WHERE the work is done?',
    subtext:
      'Do you require work to be done at specific locations you designate, or does the worker choose their own work locations?',
    yesLeadsTo: 'employee',
    noLeadsTo: 'q4',
  },
  q4: {
    id: 'q4',
    text: 'Is the work part of your regular business offering?',
    subtext:
      'For example: A landscaping company using landscapers = YES. A landscaping company using an accountant = NO.',
    yesLeadsTo: 'employee',
    noLeadsTo: 'q5',
  },
  q5: {
    id: 'q5',
    text: 'Does the worker have their own established business?',
    subtext:
      'Do they have their own LLC/business entity, business license, website, business cards, and work for other clients?',
    yesLeadsTo: 'q6',
    noLeadsTo: 'employee',
  },
  q6: {
    id: 'q6',
    text: 'Does the worker provide their own tools and equipment?',
    subtext:
      'Do they use their own vehicles, tools, supplies, and equipment - not provided by you?',
    yesLeadsTo: 'q7',
    noLeadsTo: 'employee',
  },
  q7: {
    id: 'q7',
    text: 'Does the worker have their own liability insurance?',
    subtext: 'Do they carry their own business insurance and workers comp (if applicable)?',
    yesLeadsTo: 'contractor',
    noLeadsTo: 'employee',
  },
};

/** The node the flowchart starts on. */
export const CLASSIFICATION_START = 'start';

/** The one yes/no path through the graph that reaches 'contractor'. */
export function nextClassificationStep(
  currentId: string,
  answer: 'yes' | 'no',
): string | ClassificationResult {
  const q = CLASSIFICATION_QUESTIONS[currentId];
  if (!q) return null;
  return answer === 'yes' ? q.yesLeadsTo : q.noLeadsTo;
}

/**
 * Walk the flowchart from the start, applying answers in order until a result
 * is reached. Returns the result (or null if the answers run out before one).
 */
export function traverseClassification(answers: Array<'yes' | 'no'>): ClassificationResult {
  let current: string | ClassificationResult = CLASSIFICATION_START;
  for (const answer of answers) {
    if (current === 'employee' || current === 'contractor' || current === null) break;
    current = nextClassificationStep(current, answer);
  }
  return current === 'employee' || current === 'contractor' ? current : null;
}
