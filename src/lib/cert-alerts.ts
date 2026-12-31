/**
 * When to tell an owner that a worker's certification is running out.
 *
 * Jenny's cron runs every 15 minutes. Without stages, a cert inside the
 * warning window was announced once a day, and an expired cert was announced
 * every day forever. Now each cert is announced once per stage: when it
 * crosses each threshold (default 30, 14 and 7 days out, plus any extra days
 * the company configured) and once when it expires. Renewing the cert (a new
 * expiration_date) starts the stages over.
 */

/** Always alerted, whatever the company configured. */
export const DEFAULT_CERT_THRESHOLDS = [30, 14, 7] as const;

/** Stage 0 means "expired" (expiry date is today or past). */
export const EXPIRED_STAGE = 0;

/** Sorted, de-duplicated positive thresholds: configured days ∪ defaults. */
export function certAlertThresholds(configured: unknown): number[] {
  const extra = Array.isArray(configured)
    ? configured.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n > 0)
    : [];
  return [...new Set([...DEFAULT_CERT_THRESHOLDS, ...extra].map((n) => Math.floor(n)))].sort((a, b) => b - a);
}

/** Whole days from `now`'s UTC date to a YYYY-MM-DD (or ISO) date. Negative = past. */
export function daysUntilDate(dateStr: string, now: Date): number {
  const target = Date.parse(dateStr.slice(0, 10) + 'T00:00:00Z');
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / 86_400_000);
}

/**
 * The stage a cert is in: EXPIRED_STAGE when expired (0 days or fewer left),
 * otherwise the smallest threshold it is within, or null when it is further
 * out than every threshold.
 */
export function certAlertStage(daysUntilExpiry: number, thresholds: number[]): number | null {
  if (daysUntilExpiry <= 0) return EXPIRED_STAGE;
  let stage: number | null = null;
  for (const t of thresholds) {
    if (daysUntilExpiry <= t && (stage === null || t < stage)) stage = t;
  }
  return stage;
}

/** Dedupe key for one alert. */
export function certStageKey(certId: string, expirationDate: string, stage: number): string {
  return `${certId}|${String(expirationDate).slice(0, 10)}|${stage}`;
}

/** What a jenny_action_log row for a cert alert carries in `metadata`. */
export interface CertAlertLogRow {
  target_id: string | null;
  metadata?: {
    alert_stage?: number | null;
    expiration_date?: string | null;
    days_until_expiry?: number | null;
  } | null;
}

/**
 * Keys already alerted, from earlier log rows. Rows written before stages
 * existed carry only days_until_expiry; their stage is derived from it, so an
 * expired cert that was announced daily under the old code is not announced
 * again.
 */
export function alertedCertKeys(rows: CertAlertLogRow[], thresholds: number[]): Set<string> {
  const keys = new Set<string>();
  for (const row of rows) {
    const m = row.metadata || {};
    if (!row.target_id || !m.expiration_date) continue;
    const stage =
      typeof m.alert_stage === 'number'
        ? m.alert_stage
        : typeof m.days_until_expiry === 'number'
          ? certAlertStage(m.days_until_expiry, thresholds)
          : null;
    if (stage === null) continue;
    keys.add(certStageKey(row.target_id, m.expiration_date, stage));
  }
  return keys;
}

export interface CertForAlert {
  id: string;
  expiration_date: string;
}

/**
 * The certs to announce now and the stage each is in. A cert is announced at
 * most once per (expiration date, stage).
 */
export function certsToAlert<T extends CertForAlert>(
  certs: T[],
  alreadyAlerted: Set<string>,
  thresholds: number[],
  now: Date
): { cert: T; stage: number; daysUntilExpiry: number }[] {
  const out: { cert: T; stage: number; daysUntilExpiry: number }[] = [];
  for (const cert of certs) {
    const days = daysUntilDate(cert.expiration_date, now);
    const stage = certAlertStage(days, thresholds);
    if (stage === null) continue;
    if (alreadyAlerted.has(certStageKey(cert.id, cert.expiration_date, stage))) continue;
    out.push({ cert, stage, daysUntilExpiry: days });
  }
  return out;
}
