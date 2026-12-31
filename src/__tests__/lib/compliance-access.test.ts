import {
  canUseComplianceArea,
  complianceAccessDenial,
  complianceAreaForPath,
  companyHasFeature,
  isJennyActionEntitled,
  COMPLIANCE_ACTION_TYPES,
  type ComplianceArea,
} from '@/lib/compliance-access';
import { hasFeatureAccess } from '@/lib/plan-features';

type Co = { plan: string; addons?: string[]; is_beta_tester?: boolean };

const STARTER: Co = { plan: 'starter', addons: [] };
const PRO: Co = { plan: 'pro', addons: [] };
const ELITE: Co = { plan: 'elite', addons: [] };
const STARTER_KEEP_ME_LEGAL: Co = { plan: 'starter', addons: ['keep_me_legal'] };
const PRO_KEEP_ME_LEGAL: Co = { plan: 'pro', addons: ['keep_me_legal'] };
const STARTER_EXEC: Co = { plan: 'starter', addons: ['jenny_exec_admin'] };
const STARTER_JENNY_PRO: Co = { plan: 'starter', addons: ['jenny_pro'] };
const BETA: Co = { plan: 'starter', addons: [], is_beta_tester: true };
const BOOKING_ONLY: Co = { plan: 'booking_only', addons: [] };

describe('compliance access matrix (owner)', () => {
  // [company, compliance/shield/workforce, hr_toolkit]
  const cases: [string, Co, boolean, boolean][] = [
    ['Starter', STARTER, false, false],
    ['Pro', PRO, false, false],
    ['Booking Only', BOOKING_ONLY, false, false],
    ['Starter + Jenny Pro', STARTER_JENNY_PRO, false, false],
    ['Elite', ELITE, true, true],
    ['Starter + Compliance Autopilot', STARTER_KEEP_ME_LEGAL, true, false],
    ['Pro + Compliance Autopilot', PRO_KEEP_ME_LEGAL, true, false],
    ['Starter + Jenny Exec Admin', STARTER_EXEC, true, true],
    ['Beta tester', BETA, true, true],
  ];

  test.each(cases)('%s', (_label, company, compliance, hr) => {
    for (const area of ['compliance', 'shield', 'workforce'] as ComplianceArea[]) {
      expect(canUseComplianceArea(area, company, 'owner')).toBe(compliance);
    }
    expect(canUseComplianceArea('hr_toolkit', company, 'owner')).toBe(hr);
  });
});

describe('roles', () => {
  test.each([
    ['owner', true],
    ['admin', true],
    ['worker_admin', false],
    ['worker', false],
    [undefined, false],
  ])('%s at an Elite company', (role, allowed) => {
    expect(canUseComplianceArea('compliance', ELITE, role as string | undefined)).toBe(allowed);
  });

  test('plan is reported before role so admins at Starter see the upgrade prompt', () => {
    expect(complianceAccessDenial('compliance', STARTER, 'worker')).toBe('plan');
    expect(complianceAccessDenial('compliance', ELITE, 'worker')).toBe('role');
    expect(complianceAccessDenial('compliance', ELITE, 'admin')).toBeNull();
  });

  test('no company means no access', () => {
    expect(canUseComplianceArea('compliance', null, 'owner')).toBe(false);
    expect(companyHasFeature(undefined, 'compliance')).toBe(false);
  });

  test('null addons are tolerated', () => {
    expect(companyHasFeature({ plan: 'elite', addons: null }, 'compliance')).toBe(true);
    expect(companyHasFeature({ plan: 'starter', addons: null }, 'compliance')).toBe(false);
  });
});

describe('plan-features: Jenny Exec Admin keeps compliance + HR toolkit', () => {
  test('hasFeatureAccess', () => {
    expect(hasFeatureAccess('starter', ['jenny_exec_admin'], false, 'compliance')).toBe(true);
    expect(hasFeatureAccess('starter', ['jenny_exec_admin'], false, 'hr_toolkit')).toBe(true);
    expect(hasFeatureAccess('starter', ['jenny_exec_admin'], false, 'jenny_exec_admin')).toBe(true);
    expect(hasFeatureAccess('starter', ['keep_me_legal'], false, 'hr_toolkit')).toBe(false);
  });
});

describe('complianceAreaForPath', () => {
  test.each([
    ['/dashboard/compliance', 'compliance'],
    ['/dashboard/compliance/', 'compliance'],
    ['/dashboard/hr-toolkit', 'hr_toolkit'],
    ['/dashboard/shield', 'shield'],
    ['/dashboard/shield/final-pay', 'shield'],
    ['/dashboard/workforce/guardrails', 'workforce'],
    ['/dashboard/workforce/onboard/', 'workforce'],
    ['/dashboard', null],
    ['/dashboard/jobs', null],
    ['/dashboard/compliance-history', null],
    [null, null],
  ])('%s -> %s', (path, area) => {
    expect(complianceAreaForPath(path as string | null)).toBe(area);
  });
});

describe('isJennyActionEntitled', () => {
  test('compliance actions need the compliance feature', () => {
    for (const type of COMPLIANCE_ACTION_TYPES) {
      expect(isJennyActionEntitled(type, STARTER)).toBe(false);
      expect(isJennyActionEntitled(type, ELITE)).toBe(true);
      expect(isJennyActionEntitled(type, STARTER_KEEP_ME_LEGAL)).toBe(true);
      expect(isJennyActionEntitled(type, STARTER_EXEC)).toBe(true);
      expect(isJennyActionEntitled(type, BETA)).toBe(true);
    }
  });

  test('other actions run for every plan', () => {
    for (const type of ['lead_follow_up', 'quote_follow_up', 'auto_dispatch', 'contractor_payment']) {
      expect(isJennyActionEntitled(type, STARTER)).toBe(true);
      expect(isJennyActionEntitled(type, null)).toBe(true);
    }
  });

  test('covers the five checks plus escalation', () => {
    expect([...COMPLIANCE_ACTION_TYPES].sort()).toEqual(
      ['cert_expiration', 'classification_review', 'compliance_escalation', 'contract_end_date', 'insurance_expiry', 'w9_compliance'].sort()
    );
  });
});
