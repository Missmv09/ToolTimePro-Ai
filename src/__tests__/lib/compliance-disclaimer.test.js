/**
 * The compliance disclaimer is copied into a static page that cannot import
 * it, and appended to chat answers that are resent as history. These tests
 * keep the copies in step and the footer from stacking up.
 */
import fs from 'fs';
import path from 'path';
import {
  COMPLIANCE_DISCLAIMER,
  COMPLIANCE_ANSWER_FOOTER,
  complianceDisclaimer,
  withComplianceFooter,
} from '@/lib/compliance-disclaimer';
import { buildToolResultEmail } from '@/lib/growth-tool-results';

describe('compliance disclaimer', () => {
  it('names the factors that change what applies', () => {
    for (const lang of ['en']) {
      const text = COMPLIANCE_DISCLAIMER[lang];
      expect(text).toMatch(/where your employees work/);
      expect(text).toMatch(/how many you have/);
      expect(text).toMatch(/trade/);
      expect(text).toMatch(/not legal\s+advice/);
    }
  });

  it('falls back to English for unknown languages', () => {
    expect(complianceDisclaimer('fr')).toBe(COMPLIANCE_DISCLAIMER.en);
    expect(complianceDisclaimer(null)).toBe(COMPLIANCE_DISCLAIMER.en);
    expect(complianceDisclaimer('es')).toBe(COMPLIANCE_DISCLAIMER.es);
  });

  it('adds the chat footer once, even when the answer is resent', () => {
    const once = withComplianceFooter('Final pay is due today.', 'en');
    expect(once).toContain(COMPLIANCE_ANSWER_FOOTER.en);
    expect(withComplianceFooter(once, 'en')).toBe(once);
  });

  it('is the note on every tool result email', () => {
    const email = buildToolResultEmail('tool_final_wage', null);
    expect(email.note).toBe(COMPLIANCE_DISCLAIMER.en);
  });

  it('matches the copy on the static HR page', () => {
    const html = fs.readFileSync(path.join(process.cwd(), 'tooltimepro/hr-compliance.html'), 'utf8');
    expect(html).toContain(COMPLIANCE_DISCLAIMER.en);
  });
});
