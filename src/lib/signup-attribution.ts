/**
 * How a new account arrived, saved on companies.signup_attribution.
 *
 * Leads already carry this (growth_leads), but a visitor who clicks "Start
 * free trial" without filling in a form never becomes a lead, so until now
 * their signup had no source at all and the growth report could only ever say
 * "Signups: N". This is the same first-touch data the lead forms send, kept on
 * the company so every signup can be counted by the page that brought it in.
 *
 * The browser half lives in snapshotSignupAttribution(): it is taken on the
 * signup page, because the confirmation link often opens in a new tab or on
 * another device, where the visit's landing page is no longer known.
 */

import type { AttributionParams } from '@/lib/analytics';
import { cleanClickId, cleanText, cleanUrl } from '@/lib/growth-leads';
import { getIndustryBySlug } from '@/lib/industries';

const MAX_UTM_LENGTH = 200;

export interface SignupAttribution {
  landing_page: string | null;
  signup_page: string | null;
  referrer: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_term: string | null;
  utm_content: string | null;
  gclid: string | null;
  gbraid: string | null;
  wbraid: string | null;
  /** Industry slug when they landed on /industries/<slug>, else null. */
  trade: string | null;
  /** Label for the daily snapshot, see signupSourceKey(). */
  source: string;
  captured_at: string;
}

/** Path without query string, hash or trailing slash ('/' stays '/'). */
function pathOf(value: string | null): string | null {
  if (!value) return null;
  let path = value;
  if (/^https?:\/\//i.test(path)) {
    try {
      path = new URL(path).pathname;
    } catch {
      return null;
    }
  }
  path = path.split(/[?#]/)[0];
  if (path.length > 1) path = path.replace(/\/+$/, '');
  return path || '/';
}

/** Industry slug for a landing page under /industries/, if it is a real one. */
export function tradeFromLandingPage(landingPage: string | null): string | null {
  const path = pathOf(landingPage);
  const match = path?.match(/^\/industries\/([a-z0-9-]+)$/);
  if (!match) return null;
  return getIndustryBySlug(match[1]) ? match[1] : null;
}

/**
 * The label a signup is counted under in growth_metrics_daily.signups_by_source.
 *
 * It names the page that brought them in, in the same terms as lead sources
 * (compare, industry, tools, ...), plus which one: 'compare:jobber',
 * 'industry:plumbing', 'tools:checklist'. A paid or tagged campaign wins over
 * the page, because then the campaign is the thing being measured.
 */
export function signupSourceKey(attr: {
  landing_page: string | null;
  referrer: string | null;
  utm_source: string | null;
  gclid?: string | null;
  gbraid?: string | null;
  wbraid?: string | null;
}): string {
  if (attr.utm_source) return `utm:${attr.utm_source.toLowerCase()}`;
  if (attr.gclid || attr.gbraid || attr.wbraid) return 'utm:google-ads';

  const path = pathOf(attr.landing_page);
  if (path) {
    const [, section, detail] = path.split('/');
    switch (section) {
      case '':
        return 'home';
      case 'compare':
        return detail ? `compare:${detail}` : 'compare';
      case 'industries':
        return detail ? `industry:${detail}` : 'industry';
      case 'tools':
        return detail ? `tools:${detail}` : 'tools';
      case 'blog':
        return 'blog';
      case 'pricing':
        return 'pricing';
      case 'demo':
        return 'demo';
      case 'es':
        return 'home:es';
      default:
        break;
    }
  }

  if (attr.referrer) {
    try {
      return `referrer:${new URL(attr.referrer).hostname.replace(/^www\./, '')}`;
    } catch {
      // fall through
    }
  }
  return path && path !== '/auth/signup' ? `page:${path}` : 'direct';
}

/**
 * Validate what a browser sent. Returns null when there is nothing worth
 * keeping, so a signup with no information does not lock out a better record.
 */
export function cleanSignupAttribution(value: unknown, now: string): SignupAttribution | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;

  const landing_page = cleanUrl(raw.landingPage);
  const signup_page = cleanUrl(raw.page);
  const referrer = cleanUrl(raw.referrer);
  const utm = (key: string) => cleanText(raw[key], MAX_UTM_LENGTH);

  const base = {
    landing_page,
    signup_page,
    referrer: referrer && /^https?:\/\//i.test(referrer) ? referrer : null,
    utm_source: utm('utmSource'),
    utm_medium: utm('utmMedium'),
    utm_campaign: utm('utmCampaign'),
    utm_term: utm('utmTerm'),
    utm_content: utm('utmContent'),
    gclid: cleanClickId(raw.gclid),
    gbraid: cleanClickId(raw.gbraid),
    wbraid: cleanClickId(raw.wbraid),
  };

  const hasAnything = Object.values(base).some((v) => v !== null);
  if (!hasAnything) return null;

  return {
    ...base,
    trade: tradeFromLandingPage(landing_page),
    source: signupSourceKey(base),
    captured_at: now,
  };
}

// ---- Browser side ------------------------------------------------------

const SNAPSHOT_KEY = 'ti_signup_attribution';

/**
 * Remember how this visitor arrived, at the moment they start signing up.
 * localStorage, not sessionStorage: the confirmation link usually opens a new
 * tab, and Google sign-in leaves and comes back.
 */
export function snapshotSignupAttribution(attribution: AttributionParams): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(attribution));
  } catch {
    // Private mode or storage full: the signup itself still goes ahead.
  }
}

export function readSignupSnapshot(): AttributionParams | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(SNAPSHOT_KEY);
    return value ? (JSON.parse(value) as AttributionParams) : null;
  } catch {
    return null;
  }
}

export function clearSignupSnapshot(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    // ignore
  }
}
