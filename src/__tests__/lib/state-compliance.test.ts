import {
  STATE_COMPLIANCE,
  getStateRules,
  getEnabledStates,
  isRulesStale,
  getTestDisplayName,
  getMinimumWage,
  getLocalMinimumWages,
  getUpcomingMinimumWage,
  FEDERAL_MINIMUM_WAGE,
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

    // Contractor reporting is federal 1099-NEC: $2,000 for 2026 payments.
    expect(s.contractor.annualReportingForm).toBe('1099-NEC');
    expect(s.contractor.reportingThreshold).toBe(2000);

    // No state may fall below the federal floor, today or on any scheduled step.
    expect(getMinimumWage(code)).toBeGreaterThanOrEqual(FEDERAL_MINIMUM_WAGE);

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

describe('date-aware minimum wage', () => {
  const at = (iso: string) => new Date(iso);

  test('California switches from $16.90 to $17.40 on 2027-01-01 Pacific time', () => {
    expect(getMinimumWage('CA', at('2026-12-31T12:00:00Z'))).toBe(16.9);
    expect(getMinimumWage('CA', at('2027-01-01T12:00:00Z'))).toBe(17.4);
    // 11pm Dec 31 in Los Angeles is already Jan 1 in UTC: still the old rate there.
    expect(getMinimumWage('CA', at('2027-01-01T07:00:00Z'), 'America/Los_Angeles')).toBe(16.9);
    expect(getMinimumWage('CA', at('2027-01-01T08:00:00Z'), 'America/Los_Angeles')).toBe(17.4);
  });

  test('announces the next California step until it takes effect', () => {
    expect(getUpcomingMinimumWage('CA', at('2026-12-31T12:00:00Z'))).toEqual({ effectiveDate: '2027-01-01', rate: 17.4 });
    expect(getUpcomingMinimumWage('CA', at('2027-01-02T12:00:00Z'))).toBeNull();
  });

  test('San Jose steps to $19.00 on 2027-01-01', () => {
    const sj = (d: string) => getLocalMinimumWages('CA', at(d)).find((o) => o.locality.startsWith('San Jose'));
    expect(sj('2026-12-31T20:00:00Z')?.rate).toBe(18.45);
    expect(sj('2027-01-01T20:00:00Z')?.rate).toBe(19);
  });

  test('unknown states fall back to the federal minimum', () => {
    expect(getMinimumWage('ZZ')).toBe(FEDERAL_MINIMUM_WAGE);
  });
});
