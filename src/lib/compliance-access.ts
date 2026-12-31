/**
 * Who may use the compliance features: one decision shared by the dashboard
 * (nav + page gate), the API routes and the cron jobs, so they cannot drift.
 *
 * Two questions, both must pass:
 *  1. Is the company entitled? Elite plan, the Compliance Autopilot add-on
 *     (`keep_me_legal`), Jenny Exec Admin (sold as "compliance + analytics"),
 *     or a beta tester. See hasFeatureAccess / ADDON_BUNDLED_FEATURES.
 *  2. Is the person an owner or admin? These screens hold pay, classification
 *     and HR data about co-workers.
 */

import { hasFeatureAccess, type FeatureKey } from './plan-features';

export type ComplianceArea = 'compliance' | 'hr_toolkit' | 'shield' | 'workforce';

/** Roles that may open compliance screens and call compliance routes. */
export const COMPLIANCE_ROLES: readonly string[] = ['owner', 'admin'];

/** Feature each area needs. */
export const COMPLIANCE_AREA_FEATURE: Record<ComplianceArea, FeatureKey> = {
  compliance: 'compliance',
  shield: 'compliance',
  workforce: 'compliance',
  hr_toolkit: 'hr_toolkit',
};

const AREA_PREFIXES: [string, ComplianceArea][] = [
  ['/dashboard/compliance', 'compliance'],
  ['/dashboard/hr-toolkit', 'hr_toolkit'],
  ['/dashboard/shield', 'shield'],
  ['/dashboard/workforce', 'workforce'],
];

/** The gated area a dashboard path belongs to, or null if it is not gated here. */
export function complianceAreaForPath(pathname: string | null | undefined): ComplianceArea | null {
  if (!pathname) return null;
  for (const [prefix, area] of AREA_PREFIXES) {
    if (pathname === prefix || pathname.startsWith(prefix + '/')) return area;
  }
  return null;
}

/** The parts of a `companies` row the decision reads. */
export interface EntitlementCompany {
  plan?: string | null;
  addons?: string[] | null;
  is_beta_tester?: boolean | null;
}

/** Does the company's plan or add-ons include this feature? */
export function companyHasFeature(
  company: EntitlementCompany | null | undefined,
  feature: FeatureKey
): boolean {
  if (!company) return false;
  return hasFeatureAccess(
    company.plan || 'starter',
    Array.isArray(company.addons) ? company.addons : [],
    !!company.is_beta_tester,
    feature
  );
}

export type ComplianceDenial = 'plan' | 'role' | null;

/**
 * Why this person cannot use the area, or null if they can.
 * 'plan' is checked first: an admin at a Starter company should see the
 * upgrade prompt, not "ask your owner".
 */
export function complianceAccessDenial(
  area: ComplianceArea,
  company: EntitlementCompany | null | undefined,
  role: string | null | undefined
): ComplianceDenial {
  if (!companyHasFeature(company, COMPLIANCE_AREA_FEATURE[area])) return 'plan';
  if (!role || !COMPLIANCE_ROLES.includes(role)) return 'role';
  return null;
}

export function canUseComplianceArea(
  area: ComplianceArea,
  company: EntitlementCompany | null | undefined,
  role: string | null | undefined
): boolean {
  return complianceAccessDenial(area, company, role) === null;
}

/**
 * Jenny autonomous actions that are part of Compliance Autopilot. The
 * dispatcher skips them for companies not entitled to 'compliance', whatever
 * their jenny_action_configs row says (several default on for every plan).
 */
export const COMPLIANCE_ACTION_TYPES: ReadonlySet<string> = new Set([
  'cert_expiration',
  'insurance_expiry',
  'w9_compliance',
  'classification_review',
  'contract_end_date',
  'compliance_escalation',
]);

/** May Jenny run this action type for this company? Non-compliance actions: always. */
export function isJennyActionEntitled(
  actionType: string,
  company: EntitlementCompany | null | undefined
): boolean {
  if (!COMPLIANCE_ACTION_TYPES.has(actionType)) return true;
  return companyHasFeature(company, 'compliance');
}
