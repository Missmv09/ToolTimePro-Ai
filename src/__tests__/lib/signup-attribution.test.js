/**
 * Tests for signup attribution.
 *
 * These numbers go straight into the growth planner, so what matters is that a
 * signup is counted under the page that actually brought it in, that junk is
 * dropped rather than stored, and that an empty record is never written (it
 * would block a real one, since the column is write-once).
 */

import {
  cleanSignupAttribution,
  signupSourceKey,
  tradeFromLandingPage,
} from '@/lib/signup-attribution';

const NOW = '2026-12-28T12:00:00.000Z';

describe('signupSourceKey', () => {
  const base = { landing_page: null, referrer: null, utm_source: null };

  it('names the page type and which page', () => {
    expect(signupSourceKey({ ...base, landing_page: '/compare/jobber' })).toBe('compare:jobber');
    expect(signupSourceKey({ ...base, landing_page: '/industries/plumbing/' })).toBe('industry:plumbing');
    expect(signupSourceKey({ ...base, landing_page: '/tools/checklist?x=1' })).toBe('tools:checklist');
    expect(signupSourceKey({ ...base, landing_page: '/' })).toBe('home');
    expect(signupSourceKey({ ...base, landing_page: '/pricing' })).toBe('pricing');
    expect(signupSourceKey({ ...base, landing_page: '/blog/some-post' })).toBe('blog');
  });

  it('lets a tagged campaign win over the page', () => {
    expect(
      signupSourceKey({ ...base, landing_page: '/compare/jobber', utm_source: 'Facebook' })
    ).toBe('utm:facebook');
  });

  it('counts a Google ad click without UTM tags as Google Ads', () => {
    expect(signupSourceKey({ ...base, landing_page: '/', gclid: 'abc123' })).toBe('utm:google-ads');
  });

  it('falls back to the referring site, then direct', () => {
    expect(
      signupSourceKey({ ...base, landing_page: '/auth/signup', referrer: 'https://www.reddit.com/r/hvac' })
    ).toBe('referrer:reddit.com');
    expect(signupSourceKey({ ...base, landing_page: '/auth/signup' })).toBe('direct');
    expect(signupSourceKey(base)).toBe('direct');
  });
});

describe('tradeFromLandingPage', () => {
  it('returns the industry slug for a real industry page', () => {
    expect(tradeFromLandingPage('/industries/hvac')).toBe('hvac');
    expect(tradeFromLandingPage('https://taskiguana.com/industries/painting/')).toBe('painting');
  });

  it('ignores unknown slugs and other pages', () => {
    expect(tradeFromLandingPage('/industries/not-a-trade')).toBeNull();
    expect(tradeFromLandingPage('/compare/jobber')).toBeNull();
    expect(tradeFromLandingPage(null)).toBeNull();
  });
});

describe('cleanSignupAttribution', () => {
  it('maps the browser fields and derives source and trade', () => {
    const result = cleanSignupAttribution(
      {
        page: '/auth/signup',
        landingPage: '/industries/plumbing',
        referrer: 'https://www.google.com/',
        utmSource: undefined,
      },
      NOW
    );
    expect(result).toMatchObject({
      landing_page: '/industries/plumbing',
      signup_page: '/auth/signup',
      referrer: 'https://www.google.com/',
      utm_source: null,
      trade: 'plumbing',
      source: 'industry:plumbing',
      captured_at: NOW,
    });
  });

  it('returns null when there is nothing to keep', () => {
    expect(cleanSignupAttribution({}, NOW)).toBeNull();
    expect(cleanSignupAttribution(null, NOW)).toBeNull();
    expect(cleanSignupAttribution('nope', NOW)).toBeNull();
    expect(cleanSignupAttribution([], NOW)).toBeNull();
    expect(cleanSignupAttribution({ landingPage: 'javascript:alert(1)' }, NOW)).toBeNull();
  });

  it('drops junk values instead of storing them', () => {
    const result = cleanSignupAttribution(
      {
        landingPage: '/pricing',
        referrer: '/not-absolute',
        gclid: 'has spaces <script>',
        utmSource: 'x'.repeat(500),
      },
      NOW
    );
    expect(result.referrer).toBeNull();
    expect(result.gclid).toBeNull();
    expect(result.utm_source).toHaveLength(200);
  });
});
