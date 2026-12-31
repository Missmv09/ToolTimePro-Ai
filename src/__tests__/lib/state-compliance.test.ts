import {
  STATE_COMPLIANCE,
  getStateRules,
  getEnabledStates,
  isRulesStale,
  getTestDisplayName,
} from '@/lib/state-compliance';

const stateCodes = Object.keys(STATE_COMPLIANCE);

describe('state-compliance data integrity', () => {
  test('ships the expected states, all enabled', () => {
    expect(stateCodes.sort()).toEqual(['CA', 'FL', 'IL', 'NY', 'TX']);
    expect(getEnabledStates().map((s) => s.stateCode).sort()).toEqual(['CA', 'FL', 'IL', 'NY', 'TX']);
  });

  test.each(stateCodes)('%s is well-formed', (code) => {
    const s = STATE_COMPLIANCE[code];

    // The map key matches the record's own code.
    expect(s.stateCode).toBe(code);
    expect(s.stateName.length).toBeGreaterThan(0);
    expect(s.sourceUrl.startsWith('https://')).toBe(true);
    expect(Number.isNaN(Date.parse(s.lastUpdated))).toBe(false);
    expect(Number.isNaN(Date.parse(s.effectiveDate))).toBe(false);

    // Wage rules sane.
    expect(s.wage.minimumWage).toBeGreaterThan(0);
    expect(s.wage.overtimeThresholdWeekly).toBeGreaterThan(0);
    expect(s.wage.overtimeMultiplier).toBeGreaterThanOrEqual(1);
    if (s.wage.overtimeThresholdDaily !== null) {
      expect(s.wage.overtimeThresholdDaily).toBeGreaterThan(0);
    }
    // Daily double-time threshold and multiplier must be set together.
    expect(s.wage.doubleTimeThresholdDaily === null).toBe(s.wage.doubleTimeMultiplier === null);
    if (s.wage.doubleTimeMultiplier !== null) {
      expect(s.wage.doubleTimeMultiplier).toBeGreaterThanOrEqual(s.wage.overtimeMultiplier);
    }

    // Classification test.
    expect(s.classification.prongs.length).toBeGreaterThanOrEqual(3);
    expect(s.classification.defaultClassification).toBe('employee');
    for (const prong of s.classification.prongs) {
      expect(prong.letter.length).toBeGreaterThan(0);
      expect(prong.title.length).toBeGreaterThan(0);
      expect(prong.employeeAnswer.length).toBeGreaterThan(0);
      expect(prong.contractorAnswer.length).toBeGreaterThan(0);
    }

    // Contractor reporting is federal 1099-NEC at $600.
    expect(s.contractor.annualReportingForm).toBe('1099-NEC');
    expect(s.contractor.reportingThreshold).toBe(600);

    // Final pay: every deadline field populated; penalty flags consistent.
    expect(s.finalPay.terminationDeadline.length).toBeGreaterThan(0);
    expect(s.finalPay.quitWithNoticeDeadline.length).toBeGreaterThan(0);
    expect(s.finalPay.quitWithoutNoticeDeadline.length).toBeGreaterThan(0);
    if (s.finalPay.waitingTimePenalty === false) {
      expect(s.finalPay.waitingTimePenaltyMaxDays).toBeNull();
    }

    // Breaks: if a meal break is required, it has an after-hours trigger + duration.
    if (s.breaks.mealBreakRequired) {
      expect(s.breaks.mealBreakAfterHours).toBeGreaterThan(0);
      expect(s.breaks.mealBreakDurationMinutes).toBeGreaterThan(0);
    }
  });

  test('California keeps its known distinctive rules', () => {
    const ca = STATE_COMPLIANCE.CA;
    expect(ca.wage.overtimeThresholdDaily).toBe(8);
    expect(ca.wage.doubleTimeThresholdDaily).toBe(12);
    expect(ca.wage.doubleTimeMultiplier).toBe(2.0);
    expect(ca.finalPay.waitingTimePenalty).toBe(true);
    expect(ca.finalPay.waitingTimePenaltyMaxDays).toBe(30);
    expect(ca.classification.testType).toBe('abc_test');
  });

  test('Texas has no daily OT and no waiting-time penalty', () => {
    const tx = STATE_COMPLIANCE.TX;
    expect(tx.wage.overtimeThresholdDaily).toBeNull();
    expect(tx.wage.doubleTimeThresholdDaily).toBeNull();
    expect(tx.finalPay.waitingTimePenalty).toBe(false);
  });
});

describe('state-compliance helpers', () => {
  test('getStateRules resolves known states and null otherwise', () => {
    expect(getStateRules('CA')?.stateName).toBe('California');
    expect(getStateRules('ZZ')).toBeNull();
  });

  test('getTestDisplayName falls back to the federal test for unknown states', () => {
    expect(getTestDisplayName('CA')).toBe('ABC Test (AB5)');
    expect(getTestDisplayName('ZZ')).toBe('Federal Common Law Test');
  });

  test('isRulesStale: unknown states are always stale; known states return a boolean', () => {
    expect(isRulesStale('ZZ')).toBe(true);
    expect(typeof isRulesStale('CA')).toBe('boolean');
  });

  test('isRulesStale flags rules older than six months', () => {
    const real = STATE_COMPLIANCE.CA.lastUpdated;
    try {
      STATE_COMPLIANCE.CA.lastUpdated = '2000-01-01';
      expect(isRulesStale('CA')).toBe(true);
      const future = new Date();
      future.setMonth(future.getMonth() + 1);
      STATE_COMPLIANCE.CA.lastUpdated = future.toISOString();
      expect(isRulesStale('CA')).toBe(false);
    } finally {
      STATE_COMPLIANCE.CA.lastUpdated = real;
    }
  });
});
