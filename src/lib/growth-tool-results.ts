/**
 * Free tool result emails — content assembly.
 *
 * The capture form promises "we'll email you this result", so the email has to
 * contain the actual numbers the visitor just saw, not a generic "thanks for
 * your interest". That means the result travels from the tool through the
 * capture form to the API, and this module turns it into structured content.
 *
 * Structure rather than HTML: the rendering lives in src/lib/email.ts with the
 * rest of the branded templates, and keeping the two apart means the content
 * rules (which numbers, what wording, which tools even get an email) are unit
 * testable without asserting on markup.
 *
 * Everything here treats its input as untrusted — the result payload is posted
 * by the browser, so values are coerced and bounded rather than believed.
 */

import type { LeadSource } from './growth-leads';
import { COMPLIANCE_DISCLAIMER } from './compliance-disclaimer';
import { dailyWageFromHourly, dailyWageFromSalary, waitingTimePenalty } from './compliance-calc';

export interface ResultRow {
  label: string;
  value: string;
}

export interface ToolResultEmail {
  subject: string;
  heading: string;
  intro: string;
  rows: ResultRow[];
  /** Optional caveat shown under the result, e.g. a legal disclaimer. */
  note?: string;
  ctaText: string;
  ctaPath: string;
}

/** Coerce to a finite, non-negative number, or null. */
function num(value: unknown): number | null {
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return null;
  return parsed;
}

function money(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function plural(count: number, singular: string): string {
  return `${count.toLocaleString('en-US')} ${count === 1 ? singular : `${singular}s`}`;
}

/**
 * One result email per address per window. The lead endpoint is public, so
 * without this anyone could make us mail a stranger's inbox over and over.
 */
export const RESULT_EMAIL_COOLDOWN_MS = 10 * 60 * 1000;

export function canSendResultEmail(metadata: unknown, nowMs: number): boolean {
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) return true;
  const last = (metadata as Record<string, unknown>).last_result_email_at;
  if (typeof last !== 'string') return true;
  const lastMs = Date.parse(last);
  if (!Number.isFinite(lastMs)) return true;
  return nowMs - lastMs >= RESULT_EMAIL_COOLDOWN_MS;
}

// Same wording as the app and the tool pages (src/lib/compliance-disclaimer.ts).
const LEGAL_NOTE = COMPLIANCE_DISCLAIMER.en;

/**
 * Build the email for a completed tool, or null when this source has no result
 * worth emailing.
 *
 * Returning null is meaningful: the API route uses it to decide whether to send
 * at all, so a lead captured from the pricing page never triggers a "here are
 * your results" email about results that don't exist.
 */
export function buildToolResultEmail(source: LeadSource, data: unknown): ToolResultEmail | null {
  const result = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;

  switch (source) {
    case 'tool_calculator':
      return buildCalculatorEmail(result);
    case 'tool_classification':
      return buildClassificationEmail(result);
    case 'tool_checklist':
      return buildChecklistEmail(result);
    case 'tool_final_wage':
      return buildFinalWageEmail();
    default:
      return null;
  }
}

/** Upper bounds for calculator inputs; anything above is treated as bad input. */
const MAX_HOURLY_RATE = 1000;
const MAX_ANNUAL_SALARY = 2_000_000;
const MAX_DAYS_LATE = 999;

function buildCalculatorEmail(result: Record<string, unknown>): ToolResultEmail | null {
  // The browser sends only the visitor's inputs. Every figure in the email is
  // recomputed here with the same formulas as the page, so a crafted request
  // cannot get us to mail an arbitrary "penalty" from our domain.
  const rateType = result.rateType === 'salary' ? 'salary' : 'hourly';
  const daysRaw = num(result.daysEntered);
  if (daysRaw === null || daysRaw > MAX_DAYS_LATE) return null;
  const daysEntered = Math.ceil(daysRaw);

  let dailyWage: number;
  if (rateType === 'hourly') {
    const rate = num(result.hourlyRate);
    const hours = num(result.hoursPerDay ?? 8);
    if (rate === null || rate <= 0 || rate > MAX_HOURLY_RATE) return null;
    if (hours === null || hours <= 0 || hours > 24) return null;
    dailyWage = dailyWageFromHourly(rate, hours);
  } else {
    const salary = num(result.annualSalary);
    if (salary === null || salary <= 0 || salary > MAX_ANNUAL_SALARY) return null;
    dailyWage = dailyWageFromSalary(salary);
  }

  const { effectiveDays, penalty } = waitingTimePenalty(dailyWage, daysEntered);

  const rows: ResultRow[] = [
    { label: 'Daily wage rate', value: `${money(dailyWage)} per day` },
    { label: 'Days late', value: plural(daysEntered, 'day') },
    {
      label: 'Waiting-time days applied',
      value: `${plural(effectiveDays, 'day')} (capped at 30)`,
    },
    { label: 'Estimated penalty', value: money(penalty) },
  ];

  return {
    subject: `Your waiting-time penalty estimate: ${money(penalty)}`,
    heading: 'Your final pay penalty estimate',
    intro:
      'Here is the estimate you ran on the Task Iguana waiting-time penalty calculator. ' +
      'Under California Labor Code section 203, if an employer willfully fails to pay final wages on time, ' +
      'the worker\'s daily wage continues as a penalty for each day late, for up to 30 days.',
    rows,
    note: LEGAL_NOTE,
    ctaText: 'Run another estimate',
    ctaPath: '/tools/calculator',
  };
}

function buildClassificationEmail(result: Record<string, unknown>): ToolResultEmail | null {
  const outcome = result.outcome === 'contractor' ? 'contractor' : 'employee';

  const rows: ResultRow[] = [
    {
      label: 'ABC test result',
      value:
        outcome === 'contractor'
          ? 'May qualify as an independent contractor'
          : 'Likely an employee',
    },
  ];

  return {
    subject:
      outcome === 'contractor'
        ? 'Your worker classification result: may qualify as a contractor'
        : 'Your worker classification result: likely an employee',
    heading: 'Your worker classification result',
    intro:
      outcome === 'contractor'
        ? 'Based on your answers, this worker may meet all three prongs of the ABC test. ' +
          'Keep documentation of each prong on file — the burden of proof sits with you, not the worker. ' +
          'For construction work, an unlicensed worker doing work that needs a CSLB license is presumed an employee (Labor Code 2750.5).'
        : 'Based on your answers, this worker fails at least one prong of the ABC test, ' +
          'which means they should most likely be classified as an employee. ' +
          'Willful misclassification in California carries penalties of $5,000 to $15,000 per violation, or $10,000 to $25,000 for a pattern (Labor Code 226.8), on top of back wages and taxes.',
    rows,
    note: LEGAL_NOTE,
    ctaText: 'Re-run the test',
    ctaPath: '/tools/classification',
  };
}

function buildChecklistEmail(result: Record<string, unknown>): ToolResultEmail | null {
  const completed = num(result.completed);
  const total = num(result.total);
  if (completed === null || total === null || total === 0) return null;

  const remaining = Math.max(0, Math.round(total) - Math.round(completed));
  const percent = Math.round((completed / total) * 100);

  return {
    subject: `Your compliance checklist: ${percent}% complete`,
    heading: 'Your compliance checklist progress',
    intro:
      'Here is where you left off on the AB5 compliance checklist. ' +
      'Open it again any time to pick up where you stopped.',
    rows: [
      { label: 'Completed', value: `${Math.round(completed)} of ${Math.round(total)} items` },
      { label: 'Progress', value: `${percent}%` },
      {
        label: 'Still to do',
        value: remaining === 0 ? 'Nothing — all items covered' : plural(remaining, 'item'),
      },
    ],
    note: LEGAL_NOTE,
    ctaText: 'Open the checklist',
    ctaPath: '/tools/checklist',
  };
}

function buildFinalWageEmail(): ToolResultEmail {
  // This page is a reference guide, not a calculator, so there is no per-visitor
  // result. The deadlines are the thing worth having in an inbox.
  return {
    subject: 'Your California final pay deadlines guide',
    heading: 'California final pay deadlines',
    intro:
      'Here are the final paycheck deadlines by termination type, so you have them ' +
      'on hand when you need them.',
    rows: [
      { label: 'Fired or laid off', value: 'Immediately, on the last day' },
      { label: 'Quit with no notice', value: 'Within 72 hours' },
      { label: 'Quit with 72+ hours notice', value: 'On the last day worked' },
      { label: 'End of a project or layoff', value: 'Immediately, on the last day' },
      { label: 'Penalty if willfully late', value: 'Daily wage x days late, up to 30 days' },
    ],
    note: LEGAL_NOTE,
    ctaText: 'Estimate a penalty',
    ctaPath: '/tools/calculator',
  };
}
