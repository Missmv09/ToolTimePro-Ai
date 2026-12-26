/** The admin's list of people who left their details on the public website. */

import {
  buildWebsiteLeads,
  describeOrigin,
  describeSource,
  fromGrowthLead,
} from '@/lib/website-leads';
import { buildLeadRecord, buildLeadUpdate, validateLeadInput } from '@/lib/growth-leads';

const FIRST = '2026-12-26T17:00:00.000Z';
const LATER = '2026-12-28T17:00:00.000Z';

function submission(overrides = {}) {
  const result = validateLeadInput({
    email: 'Sam@Example.com',
    name: 'Sam Rivera',
    phone: '555-0100',
    trade: 'plumbing',
    source: 'compare',
    sourceDetail: 'jobber',
    page: '/compare/jobber/',
    landingPage: '/blog/',
    referrer: 'https://www.google.com/search?q=jobber',
    language: 'es',
    ...overrides,
  });
  expect(result.valid).toBe(true);
  return result.data;
}

describe('fromGrowthLead', () => {
  it('shows everything the visitor typed and which page they typed it on', () => {
    const lead = fromGrowthLead({ id: '1', ...buildLeadRecord(submission(), FIRST) });
    expect(lead).toMatchObject({
      name: 'Sam Rivera',
      email: 'sam@example.com',
      phone: '555-0100',
      trade: 'plumbing',
      source: 'compare',
      sourceDetail: 'jobber',
      page: '/compare/jobber/',
      landingPage: '/blog/',
      cameFrom: 'google.com',
      language: 'es',
      wantsTips: false,
      timesInTouch: 1,
    });
  });

  it('shows the latest page after a second form, and keeps how they first arrived', () => {
    const first = buildLeadRecord(submission(), FIRST);
    const update = buildLeadUpdate(
      submission({ source: 'demo', sourceDetail: 'estimator_demo', page: '/demo/estimator/', phone: '', referrer: null }),
      first,
      LATER
    );
    const lead = fromGrowthLead({ id: '1', ...first, ...update });
    expect(lead.page).toBe('/demo/estimator/');
    expect(describeSource(lead)).toBe('Demo: estimator');
    expect(lead.cameFrom).toBe('google.com');
    expect(lead.phone).toBe('555-0100');
    expect(lead.timesInTouch).toBe(2);
    expect(lead.lastSeen).toBe(LATER);
  });

  it('does not say tips are OK once they have unsubscribed', () => {
    const row = { id: '1', ...buildLeadRecord(submission({ marketingConsent: true }), FIRST) };
    expect(fromGrowthLead(row).wantsTips).toBe(true);
    expect(fromGrowthLead({ ...row, unsubscribed_at: LATER }).wantsTips).toBe(false);
  });

  it('copes with rows that have no metadata', () => {
    const lead = fromGrowthLead({ id: '1', source: 'pricing', created_at: FIRST, metadata: null });
    expect(lead.source).toBe('pricing');
    expect(lead.page).toBeNull();
    expect(lead.lastSeen).toBe(FIRST);
  });
});

describe('describeOrigin', () => {
  it('prefers the campaign, then the ad, then the site that linked here', () => {
    expect(describeOrigin({ utm_source: 'facebook', utm_campaign: 'plumbers', referrer: 'https://l.facebook.com/' }))
      .toBe('facebook (plumbers)');
    expect(describeOrigin({ gclid: 'abc', referrer: 'https://www.google.com/' })).toBe('Google ad');
    expect(describeOrigin({ referrer: 'https://www.google.com/' })).toBe('google.com');
    expect(describeOrigin({})).toBe('Direct or unknown');
  });
});

describe('buildWebsiteLeads', () => {
  const oldRow = {
    id: '9',
    name: 'Alex',
    email: 'alex@example.com',
    phone: null,
    service_requested: 'Job Scheduling',
    created_at: '2026-10-01T12:00:00.000Z',
  };

  it('includes demo requests saved before the form was fixed, newest first', () => {
    const current = { id: '1', ...buildLeadRecord(submission(), FIRST) };
    const leads = buildWebsiteLeads([current], [oldRow]);
    expect(leads.map((l) => l.name)).toEqual(['Sam Rivera', 'Alex']);
    expect(describeSource(leads[1])).toBe('Demo: Job Scheduling');
  });

  it('lists someone once when they are in both places', () => {
    const current = { id: '1', ...buildLeadRecord(submission({ email: 'alex@example.com' }), FIRST) };
    expect(buildWebsiteLeads([current], [{ ...oldRow, email: 'Alex@Example.com' }])).toHaveLength(1);
  });
});
