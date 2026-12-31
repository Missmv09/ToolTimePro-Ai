// Assisted compliance updates — pure logic.
//
// Labor rules change every year (minimum wage, overtime, penalties). Rather
// than silently auto-applying legal values (dangerous for a compliance
// product) or leaving a stale file (useless), this powers a human-in-the-loop
// flow: we surface exactly which fields to re-verify and where the official
// source is, the owner confirms or corrects each value against that source,
// and the confirmed values are stored as a per-company override that the app
// then treats as the effective rules.
//
// Nothing here fabricates legal numbers. `buildReviewChecklist` only reads the
// current values out of the base rules; the owner supplies the verified value.

import type { StateComplianceRules } from './state-compliance';

/** Re-verify rules at least this often. Matches state-compliance isRulesStale. */
export const VERIFICATION_INTERVAL_MONTHS = 6;

export type ReviewFieldType = 'currency' | 'number' | 'multiplier' | 'text' | 'boolean';

export interface ReviewField {
  /** Dot path into StateComplianceRules, e.g. "wage.minimumWage". */
  path: string;
  label: string;
  type: ReviewFieldType;
  /** Short hint on what to check against the official source. */
  hint?: string;
  /** Whether this field is allowed to be null (e.g. states with no daily OT). */
  nullable?: boolean;
}

/**
 * The fields an owner re-verifies when a state's rules go stale — the ones that
 * actually change year to year and carry real penalty exposure. Descriptive
 * text (prong wording, licensing notes) is intentionally left out of the quick
 * review; it changes rarely and is edited in the data file when it does.
 */
export const REVIEWABLE_FIELDS: ReviewField[] = [
  { path: 'wage.minimumWage', label: 'Minimum wage ($/hr)', type: 'currency', hint: 'State minimum hourly wage in effect now.' },
  { path: 'wage.minimumWageEffectiveDate', label: 'Minimum wage effective date', type: 'text', hint: 'Date the current minimum wage took effect (YYYY-MM-DD).' },
  { path: 'wage.tippedMinimumWage', label: 'Tipped minimum wage ($/hr)', type: 'currency', nullable: true, hint: 'Leave blank if the state has no separate tipped wage.' },
  { path: 'wage.overtimeThresholdDaily', label: 'Daily OT threshold (hours)', type: 'number', nullable: true, hint: 'Blank for most states (no daily overtime).' },
  { path: 'wage.overtimeThresholdWeekly', label: 'Weekly OT threshold (hours)', type: 'number', hint: 'Usually 40.' },
  { path: 'wage.overtimeMultiplier', label: 'Overtime multiplier', type: 'multiplier', hint: 'Usually 1.5.' },
  { path: 'wage.doubleTimeThresholdDaily', label: 'Double-time threshold (hours/day)', type: 'number', nullable: true, hint: 'Blank unless the state requires double time (e.g. CA).' },
  { path: 'wage.doubleTimeMultiplier', label: 'Double-time multiplier', type: 'multiplier', nullable: true, hint: 'Blank if no double time; otherwise usually 2.' },
  { path: 'finalPay.terminationDeadline', label: 'Final pay — fired/terminated', type: 'text', hint: 'When final wages are due after involuntary termination.' },
  { path: 'finalPay.quitWithNoticeDeadline', label: 'Final pay — quit with notice', type: 'text' },
  { path: 'finalPay.quitWithoutNoticeDeadline', label: 'Final pay — quit without notice', type: 'text' },
  { path: 'finalPay.waitingTimePenalty', label: 'Waiting-time penalty applies?', type: 'boolean' },
  { path: 'finalPay.waitingTimePenaltyMaxDays', label: 'Waiting-time penalty cap (days)', type: 'number', nullable: true, hint: 'Blank if no cap or no penalty.' },
];

/** A value an override can carry for one reviewable field. */
export type OverrideValue = string | number | boolean | null;

/** A per-state override: reviewable path -> verified value. */
export type StateOverride = Record<string, OverrideValue>;

export interface ReviewItem {
  path: string;
  label: string;
  type: ReviewFieldType;
  hint?: string;
  nullable: boolean;
  /** The value currently in effect (base, or an existing override if provided). */
  currentValue: OverrideValue;
}

function getPath(obj: unknown, path: string): OverrideValue {
  let cur: unknown = obj;
  for (const key of path.split('.')) {
    if (cur == null || typeof cur !== 'object') return null;
    cur = (cur as Record<string, unknown>)[key];
  }
  if (cur === undefined) return null;
  if (typeof cur === 'string' || typeof cur === 'number' || typeof cur === 'boolean' || cur === null) {
    return cur;
  }
  return null;
}

function setPath(obj: Record<string, unknown>, path: string, value: OverrideValue): void {
  const keys = path.split('.');
  let cur: Record<string, unknown> = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {};
    cur = cur[k] as Record<string, unknown>;
  }
  cur[keys[keys.length - 1]] = value;
}

/**
 * Build the review checklist for a state: every reviewable field with the
 * value currently in effect (an existing override wins over the base). The
 * owner verifies each against `rules.sourceUrl`.
 */
export function buildReviewChecklist(
  rules: StateComplianceRules,
  existingOverride?: StateOverride | null,
): ReviewItem[] {
  return REVIEWABLE_FIELDS.map((f) => {
    const overridden = existingOverride && Object.prototype.hasOwnProperty.call(existingOverride, f.path);
    return {
      path: f.path,
      label: f.label,
      type: f.type,
      hint: f.hint,
      nullable: Boolean(f.nullable),
      currentValue: overridden ? existingOverride![f.path] : getPath(rules, f.path),
    };
  });
}

/** Keep only keys that correspond to a reviewable field (ignore anything else). */
export function sanitizeOverride(override: StateOverride): StateOverride {
  const allowed = new Set(REVIEWABLE_FIELDS.map((f) => f.path));
  const out: StateOverride = {};
  for (const [k, v] of Object.entries(override)) {
    if (allowed.has(k)) out[k] = v;
  }
  return out;
}

/**
 * Apply an owner-verified override onto the base rules, returning a new object.
 * Only reviewable paths are applied; the base is never mutated. When
 * `verifiedAt` is given it becomes the result's `lastUpdated`, which is what
 * clears the stale flag.
 */
export function mergeStateRules(
  base: StateComplianceRules,
  override: StateOverride | null | undefined,
  verifiedAt?: string,
): StateComplianceRules {
  const clone = JSON.parse(JSON.stringify(base)) as StateComplianceRules;
  if (override) {
    for (const [path, value] of Object.entries(sanitizeOverride(override))) {
      setPath(clone as unknown as Record<string, unknown>, path, value);
    }
  }
  if (verifiedAt) clone.lastUpdated = verifiedAt;
  return clone;
}

/**
 * Whether an owner-verified override is itself due for re-verification
 * (older than VERIFICATION_INTERVAL_MONTHS). A missing date is always stale.
 */
export function isVerificationStale(verifiedAtISO: string | null | undefined, now: Date = new Date()): boolean {
  if (!verifiedAtISO) return true;
  const verified = new Date(verifiedAtISO);
  if (Number.isNaN(verified.getTime())) return true;
  const threshold = new Date(now);
  threshold.setMonth(threshold.getMonth() - VERIFICATION_INTERVAL_MONTHS);
  return verified < threshold;
}
