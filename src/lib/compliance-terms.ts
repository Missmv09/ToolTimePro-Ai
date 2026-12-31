/**
 * Compliance feature terms: the text owners and admins accept (clickwrap)
 * before they can use compliance screens.
 *
 * THIS IS A DRAFT pending attorney review (docs/compliance/compliance-terms-draft.md).
 * When the attorney returns final wording:
 *   1. Replace the sections below with it.
 *   2. Change COMPLIANCE_TERMS_VERSION (e.g. '2027-02-01') and set
 *      COMPLIANCE_TERMS_IS_DRAFT to false.
 * Changing the version asks every owner and admin to accept again, and the
 * acceptance log (compliance_terms_acceptances) records which version each
 * person agreed to.
 */

import { STATE_COMPLIANCE } from '@/lib/state-compliance';

export const COMPLIANCE_TERMS_VERSION = '2026-12-31-draft';
export const COMPLIANCE_TERMS_IS_DRAFT = true;

export interface TermsSection {
  title: string;
  body: string[];
}

const stateNames = Object.values(STATE_COMPLIANCE)
  .map((s) => s.stateName)
  .sort();

function listStates(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

export const COMPLIANCE_TERMS_TITLE = 'Compliance Features Terms';

export const COMPLIANCE_TERMS_INTRO =
  'These terms apply to Shield Iguana, Compliance Autopilot, the HR Toolkit, Workforce tools, ' +
  'break and overtime alerts, compliance templates, the free compliance tools and Jenny\'s ' +
  'compliance and HR answers (together, the "Compliance Features"). They add to the Task Iguana ' +
  'Terms of Service.';

export const COMPLIANCE_TERMS_SECTIONS: TermsSection[] = [
  {
    title: '1. What the Compliance Features are',
    body: [
      'The Compliance Features provide general information about employment and labor rules and help you organize your records. They are tools that support your decisions. They do not make decisions for you.',
    ],
  },
  {
    title: '2. Not legal advice',
    body: [
      'Task Iguana is not a law firm and does not provide legal advice. Using the Compliance Features does not create an attorney-client relationship. Nothing in the Compliance Features is a substitute for advice from a licensed attorney about your specific situation.',
    ],
  },
  {
    title: '3. Rules depend on your situation',
    body: [
      'Which laws apply to your business depends on facts Task Iguana may not know, including where your employees work (state, county and city), how many employees you have, your industry or trade, any collective bargaining agreement, how your workers are engaged, and the dates involved.',
      `Task Iguana currently covers selected rules for ${listStates(stateNames)}. Rules for other states, and local rules not shown in the app, may not be reflected.`,
    ],
  },
  {
    title: '4. Accuracy and updates',
    body: [
      'We work to keep the rules and figures in the Compliance Features current and review them periodically. Laws change, often on January 1 and July 1. We cannot guarantee that every rule, rate, deadline or penalty shown is complete, current or correct for your business at every moment. You are responsible for confirming the requirements that apply to you before acting on them.',
    ],
  },
  {
    title: '5. Alerts and calculations',
    body: [
      'Alerts (such as possible missed meal or rest breaks, overtime, expiring licenses or insurance, and classification flags) are based on the information entered into Task Iguana. Calculations (such as waiting-time penalty estimates) are estimates. An alert is not a finding that a violation occurred, and the absence of an alert is not a guarantee that none occurred. Results depend on complete and accurate time records and company settings, including state, city and time zone.',
    ],
  },
  {
    title: '6. AI-generated answers',
    body: [
      'Jenny is an AI assistant. Her answers are generated automatically by artificial intelligence and are not reviewed by a person before you see them. They can be incomplete, out of date or wrong, even when they cite a law. Do not use a Jenny answer as the only basis for a decision about hiring, pay, scheduling, discipline, classification or termination of any worker. Check any rule, figure or deadline against the official source or with an attorney.',
      'If you use AI tools, including Jenny, in making decisions about your workers, you are responsible for any notices, disclosures or other steps that the laws where you operate require of employers who use them.',
    ],
  },
  {
    title: '7. Your responsibilities',
    body: [
      'You remain solely responsible for complying with all employment, wage and hour, tax, licensing and worker classification laws that apply to you; for paying your workers correctly and on time; for keeping required records and giving required notices; and for the accuracy of the information you enter into Task Iguana.',
    ],
  },
  {
    title: '8. No guarantee of outcome',
    body: [
      'Task Iguana does not guarantee that using the Compliance Features will prevent claims, audits, penalties, lawsuits or other liability.',
    ],
  },
  {
    title: '9. Templates and documents',
    body: [
      'Templates such as wage notices, contractor agreements and checklists are starting points. Review them with an attorney before use and adapt them to your business.',
    ],
  },
  {
    title: '10. Limitation of liability',
    body: [
      'To the extent permitted by law, Task Iguana is not liable for wages, penalties, premiums, damages, taxes, fines, attorney fees or other amounts arising from your employment or classification decisions, including decisions made with the help of the Compliance Features. Task Iguana\'s total liability relating to the Compliance Features is limited to the fees you paid for them in the 12 months before the event giving rise to the claim.',
    ],
  },
  {
    title: '11. Indemnity',
    body: [
      'You agree to defend and indemnify Task Iguana against third-party claims, including claims by your current or former workers or by government agencies, to the extent they arise from your employment, pay or classification decisions or from information you entered into Task Iguana. This does not apply to claims caused by Task Iguana\'s gross negligence or willful misconduct.',
    ],
  },
];

export const COMPLIANCE_TERMS_CHECKBOX =
  'I have read and agree to the Compliance Features Terms on behalf of my company.';
