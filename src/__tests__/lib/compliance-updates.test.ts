import {
  REVIEWABLE_FIELDS,
  buildReviewChecklist,
  sanitizeOverride,
  mergeStateRules,
  isVerificationStale,
  type StateOverride,
} from '@/lib/compliance-updates';
import { STATE_COMPLIANCE } from '@/lib/state-compliance';

const CA = STATE_COMPLIANCE.CA;

describe('buildReviewChecklist', () => {
  test('returns one item per reviewable field, pulling current values from the base', () => {
    const items = buildReviewChecklist(CA);
    expect(items).toHaveLength(REVIEWABLE_FIELDS.length);

    const minWage = items.find((i) => i.path === 'wage.minimumWage');
    expect(minWage?.currentValue).toBe(CA.wage.minimumWage);

    const dailyOt = items.find((i) => i.path === 'wage.overtimeThresholdDaily');
    expect(dailyOt?.currentValue).toBe(8); // CA has daily OT
    expect(dailyOt?.nullable).toBe(true);
  });

  test('an existing override wins over the base value in the checklist', () => {
    const override: StateOverride = { 'wage.minimumWage': 17.5 };
    const items = buildReviewChecklist(CA, override);
    expect(items.find((i) => i.path === 'wage.minimumWage')?.currentValue).toBe(17.5);
    // Fields not in the override still show the base value.
    expect(items.find((i) => i.path === 'wage.overtimeMultiplier')?.currentValue).toBe(CA.wage.overtimeMultiplier);
  });

  test('a null override value is distinguished from "not overridden"', () => {
    const override: StateOverride = { 'wage.tippedMinimumWage': null };
    const items = buildReviewChecklist(CA, override);
    expect(items.find((i) => i.path === 'wage.tippedMinimumWage')?.currentValue).toBeNull();
  });
});

describe('sanitizeOverride', () => {
  test('keeps only reviewable paths', () => {
    const dirty: StateOverride = {
      'wage.minimumWage': 17,
      'classification.testType': 'abc_test', // not reviewable here
      'some.random.path': 1,
    };
    expect(sanitizeOverride(dirty)).toEqual({ 'wage.minimumWage': 17 });
  });
});

describe('mergeStateRules', () => {
  test('applies override values without mutating the base', () => {
    const before = CA.wage.minimumWage;
    const merged = mergeStateRules(CA, { 'wage.minimumWage': 18.25 });
    expect(merged.wage.minimumWage).toBe(18.25);
    expect(CA.wage.minimumWage).toBe(before); // base untouched
  });

  test('applies nested final-pay and boolean/null overrides', () => {
    const merged = mergeStateRules(CA, {
      'finalPay.waitingTimePenaltyMaxDays': null,
      'finalPay.waitingTimePenalty': false,
      'finalPay.terminationDeadline': 'Within 24 hours',
    });
    expect(merged.finalPay.waitingTimePenaltyMaxDays).toBeNull();
    expect(merged.finalPay.waitingTimePenalty).toBe(false);
    expect(merged.finalPay.terminationDeadline).toBe('Within 24 hours');
  });

  test('ignores non-reviewable keys in the override', () => {
    const merged = mergeStateRules(CA, { 'classification.testType': 'common_law' } as StateOverride);
    expect(merged.classification.testType).toBe(CA.classification.testType);
  });

  test('sets lastUpdated to the verifiedAt timestamp when given', () => {
    const merged = mergeStateRules(CA, {}, '2026-12-31');
    expect(merged.lastUpdated).toBe('2026-12-31');
  });

  test('no override and no timestamp is a faithful clone', () => {
    const merged = mergeStateRules(CA, null);
    expect(merged).toEqual(CA);
    expect(merged).not.toBe(CA);
  });
});

describe('isVerificationStale', () => {
  const now = new Date('2026-12-31T00:00:00Z');

  test('missing or invalid dates are stale', () => {
    expect(isVerificationStale(null, now)).toBe(true);
    expect(isVerificationStale(undefined, now)).toBe(true);
    expect(isVerificationStale('not-a-date', now)).toBe(true);
  });

  test('older than six months is stale; within six months is fresh', () => {
    expect(isVerificationStale('2026-01-01', now)).toBe(true); // ~12 months old
    expect(isVerificationStale('2026-11-01', now)).toBe(false); // 2 months old
    expect(isVerificationStale('2026-12-31', now)).toBe(false); // same day
  });
});
