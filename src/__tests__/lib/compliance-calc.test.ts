import {
  dailyWageFromHourly,
  dailyWageFromSalary,
  waitingTimePenalty,
  parseDaysLate,
  finalPayDeadline,
  nextClassificationStep,
  traverseClassification,
  CLASSIFICATION_QUESTIONS,
} from '@/lib/compliance-calc';

describe('waiting-time penalty (CA Labor Code 203)', () => {
  test('daily wage from hourly assumes an 8-hour day', () => {
    expect(dailyWageFromHourly(20)).toBe(160);
    expect(dailyWageFromHourly(25)).toBe(200);
  });

  test('daily wage from salary spreads over 260 workdays, not 365 calendar days', () => {
    expect(dailyWageFromSalary(60000)).toBeCloseTo(230.77, 2);
    expect(dailyWageFromSalary(52000)).toBeCloseTo(200, 2);
  });

  test('daily wage from hourly includes the daily overtime they usually work', () => {
    expect(dailyWageFromHourly(20, 8)).toBe(160);
    // 8 straight + 2 at 1.5x
    expect(dailyWageFromHourly(20, 10)).toBe(220);
    // 8 straight + 4 at 1.5x + 1 at 2x
    expect(dailyWageFromHourly(20, 13)).toBe(160 + 120 + 40);
    expect(dailyWageFromHourly(20, 6)).toBe(120);
  });

  test('parses days late strictly and rounds part days up', () => {
    expect(parseDaysLate('10')).toBe(10);
    expect(parseDaysLate(' 2.5 ')).toBe(3);
    expect(parseDaysLate('0')).toBe(0);
    expect(parseDaysLate('-1')).toBeNull();
    expect(parseDaysLate('10abc')).toBeNull();
    expect(parseDaysLate('')).toBeNull();
    expect(parseDaysLate('1e3')).toBeNull();
  });

  test('matches the examples shown on the calculator page', () => {
    // $20/hr, 10 days late -> $1,600
    expect(waitingTimePenalty(dailyWageFromHourly(20), 10)).toEqual({ effectiveDays: 10, penalty: 1600 });
    // $25/hr, 5 days late -> $1,000
    expect(waitingTimePenalty(dailyWageFromHourly(25), 5)).toEqual({ effectiveDays: 5, penalty: 1000 });
    // $60k/yr, 30 days late -> $6,923.08
    const mgr = waitingTimePenalty(dailyWageFromSalary(60000), 30);
    expect(mgr.effectiveDays).toBe(30);
    expect(mgr.penalty).toBeCloseTo(6923.08, 2);
  });

  test('caps at 30 days per statute', () => {
    expect(waitingTimePenalty(100, 45)).toEqual({ effectiveDays: 30, penalty: 3000 });
    expect(waitingTimePenalty(100, 30)).toEqual({ effectiveDays: 30, penalty: 3000 });
    expect(waitingTimePenalty(100, 31)).toEqual({ effectiveDays: 30, penalty: 3000 });
  });

  test('clamps non-positive days to zero', () => {
    expect(waitingTimePenalty(100, 0)).toEqual({ effectiveDays: 0, penalty: 0 });
    expect(waitingTimePenalty(100, -5)).toEqual({ effectiveDays: 0, penalty: 0 });
  });

  test('honors a custom cap', () => {
    expect(waitingTimePenalty(100, 45, 10)).toEqual({ effectiveDays: 10, penalty: 1000 });
  });
});

describe('final-pay deadline (CA Labor Code 201-202)', () => {
  const parts = (d: Date) => [d.getFullYear(), d.getMonth(), d.getDate()];

  test('fired, layoff, and quit-with-notice are due the last day worked', () => {
    for (const type of ['fired', 'layoff', 'quit72'] as const) {
      expect(parts(finalPayDeadline(type, '2026-01-10'))).toEqual([2026, 0, 10]);
    }
  });

  test('quit without 72h notice is due 3 days later', () => {
    expect(parts(finalPayDeadline('quitless72', '2026-01-10'))).toEqual([2026, 0, 13]);
  });

  test('rolls over a month boundary correctly', () => {
    expect(parts(finalPayDeadline('quitless72', '2026-01-30'))).toEqual([2026, 1, 2]);
  });
});

describe('worker classification — AB5 ABC test flowchart', () => {
  test('the only path to contractor is clearing every prong', () => {
    // no control (how/when/where), outside usual business, own business+tools+insurance
    expect(traverseClassification(['no', 'no', 'no', 'no', 'yes', 'yes', 'yes'])).toBe('contractor');
  });

  test('any control answer -> employee immediately', () => {
    expect(traverseClassification(['yes'])).toBe('employee'); // controls HOW
    expect(traverseClassification(['no', 'yes'])).toBe('employee'); // controls WHEN
    expect(traverseClassification(['no', 'no', 'yes'])).toBe('employee'); // controls WHERE
  });

  test('work inside the usual business (prong B fails) -> employee', () => {
    expect(traverseClassification(['no', 'no', 'no', 'yes'])).toBe('employee');
  });

  test('not an independent business (prong C fails) -> employee', () => {
    expect(traverseClassification(['no', 'no', 'no', 'no', 'no'])).toBe('employee'); // no own business
    expect(traverseClassification(['no', 'no', 'no', 'no', 'yes', 'no'])).toBe('employee'); // no own tools
    expect(traverseClassification(['no', 'no', 'no', 'no', 'yes', 'yes', 'no'])).toBe('employee'); // no insurance
  });

  test('incomplete answers yield no result yet', () => {
    expect(traverseClassification([])).toBeNull();
    expect(traverseClassification(['no', 'no'])).toBeNull();
  });

  test('step transitions are wired correctly', () => {
    expect(nextClassificationStep('start', 'yes')).toBe('employee');
    expect(nextClassificationStep('start', 'no')).toBe('q2');
    expect(nextClassificationStep('q7', 'yes')).toBe('contractor');
    expect(nextClassificationStep('q7', 'no')).toBe('employee');
    expect(nextClassificationStep('nope', 'yes')).toBeNull();
  });

  test('every non-terminal target points at a real question or a result', () => {
    const valid = new Set(['employee', 'contractor']);
    for (const q of Object.values(CLASSIFICATION_QUESTIONS)) {
      for (const target of [q.yesLeadsTo, q.noLeadsTo]) {
        const ok = target != null && (valid.has(target) || target in CLASSIFICATION_QUESTIONS);
        expect(ok).toBe(true);
      }
    }
  });
});
