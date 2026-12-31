import {
  alertedCertKeys,
  certAlertStage,
  certAlertThresholds,
  certStageKey,
  certsToAlert,
  daysUntilDate,
  EXPIRED_STAGE,
} from '@/lib/cert-alerts';

const NOW = new Date('2027-03-01T15:30:00Z');
const plus = (days: number) => new Date(Date.UTC(2027, 2, 1 + days)).toISOString().slice(0, 10);

describe('certAlertThresholds', () => {
  test('defaults are 30/14/7', () => {
    expect(certAlertThresholds(undefined)).toEqual([30, 14, 7]);
  });
  test('configured days are added, junk ignored', () => {
    expect(certAlertThresholds([60, 30, 14])).toEqual([60, 30, 14, 7]);
    expect(certAlertThresholds([0, -3, 'x', 3])).toEqual([30, 14, 7, 3]);
  });
});

describe('daysUntilDate / certAlertStage', () => {
  test('counts calendar days, not hours', () => {
    expect(daysUntilDate(plus(0), NOW)).toBe(0);
    expect(daysUntilDate(plus(1), NOW)).toBe(1);
    expect(daysUntilDate(plus(-1), NOW)).toBe(-1);
  });

  const t = [30, 14, 7];
  test.each([
    [45, null],
    [31, null],
    [30, 30],
    [20, 30],
    [14, 14],
    [8, 14],
    [7, 7],
    [1, 7],
    [0, EXPIRED_STAGE],
    [-1, EXPIRED_STAGE],
    [-400, EXPIRED_STAGE],
  ])('%i days out -> stage %p', (days, stage) => {
    expect(certAlertStage(days, t)).toBe(stage);
  });
});

describe('certsToAlert dedupe', () => {
  const thresholds = certAlertThresholds(undefined);

  test('announces a cert once per stage', () => {
    const cert = { id: 'c1', expiration_date: plus(20) };
    const first = certsToAlert([cert], new Set(), thresholds, NOW);
    expect(first).toHaveLength(1);
    expect(first[0].stage).toBe(30);

    // Same stage again (next cron run): nothing.
    const seen = new Set([certStageKey('c1', cert.expiration_date, 30)]);
    expect(certsToAlert([cert], seen, thresholds, NOW)).toHaveLength(0);

    // Crossing into the 14-day stage alerts again.
    const later = new Date(Date.UTC(2027, 2, 8));
    const next = certsToAlert([cert], seen, thresholds, later);
    expect(next).toHaveLength(1);
    expect(next[0].stage).toBe(14);
  });

  test('an expired cert is announced once, not every day', () => {
    const cert = { id: 'c2', expiration_date: plus(-10) };
    const first = certsToAlert([cert], new Set(), thresholds, NOW);
    expect(first.map((a) => a.stage)).toEqual([EXPIRED_STAGE]);
    const seen = new Set([certStageKey('c2', cert.expiration_date, EXPIRED_STAGE)]);
    for (let d = 1; d <= 30; d++) {
      const day = new Date(NOW.getTime() + d * 86_400_000);
      expect(certsToAlert([cert], seen, thresholds, day)).toHaveLength(0);
    }
  });

  test('a renewed cert (new expiration date) starts over', () => {
    const seen = new Set([certStageKey('c3', plus(-10), EXPIRED_STAGE)]);
    const renewed = { id: 'c3', expiration_date: plus(5) };
    expect(certsToAlert([renewed], seen, thresholds, NOW).map((a) => a.stage)).toEqual([7]);
  });

  test('legacy log rows without alert_stage still dedupe (derived from days_until_expiry)', () => {
    const rows = [
      { target_id: 'c4', metadata: { expiration_date: plus(-3), days_until_expiry: -1, is_expired: true } },
      { target_id: 'c5', metadata: { expiration_date: plus(10), alert_stage: 14 } },
      { target_id: null, metadata: { expiration_date: plus(10), alert_stage: 14 } },
      { target_id: 'c6', metadata: null },
    ];
    const keys = alertedCertKeys(rows, thresholds);
    expect(keys.has(certStageKey('c4', plus(-3), EXPIRED_STAGE))).toBe(true);
    expect(keys.has(certStageKey('c5', plus(10), 14))).toBe(true);
    expect(keys.size).toBe(2);

    const certs = [
      { id: 'c4', expiration_date: plus(-3) },
      { id: 'c5', expiration_date: plus(10) },
    ];
    expect(certsToAlert(certs, keys, thresholds, NOW)).toHaveLength(0);
  });
});
