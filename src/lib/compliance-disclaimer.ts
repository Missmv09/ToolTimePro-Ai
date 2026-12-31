/**
 * The one compliance disclaimer, shown wherever Task Iguana states a labor
 * rule: the compliance dashboard and Shield/Workforce pages, the free tools,
 * their result emails, Jenny's compliance answers and the static HR page.
 *
 * Tone is deliberate: state what we do (keep the rules current), then what can
 * change the answer for a given business, then where to go for a decision
 * about a specific worker. The formal limitation of liability lives in the
 * terms of service, which an attorney should write.
 *
 * Keep the English and Spanish in step, and keep the static copy in
 * tooltimepro/hr-compliance.html matching COMPLIANCE_DISCLAIMER.en.
 */

export type DisclaimerLanguage = 'en' | 'es';

export const COMPLIANCE_DISCLAIMER: Record<DisclaimerLanguage, string> = {
  en:
    'We keep these rules current, but what applies to you depends on where your employees work, ' +
    'how many you have, your trade and any union contract. This is general information, not legal ' +
    'advice. For a decision about a specific worker, check with an employment attorney or your state labor agency.',
  es:
    'Mantenemos estas reglas al día, pero lo que le aplica depende de dónde trabajan sus empleados, ' +
    'cuántos tiene, su oficio y cualquier contrato sindical. Esta es información general, no asesoría ' +
    'legal. Para una decisión sobre un trabajador en particular, consulte a un abogado laboral o a la ' +
    'agencia laboral de su estado.',
};

/** Shorter footer for chat answers, where the full paragraph would repeat on every reply. */
export const COMPLIANCE_ANSWER_FOOTER: Record<DisclaimerLanguage, string> = {
  en:
    'AI-generated answer, not reviewed by a person. General information, not legal advice. Your location, ' +
    'headcount and trade can change what applies; check with an employment attorney before acting on a specific worker.',
  es:
    'Respuesta generada por IA, no revisada por una persona. Información general, no asesoría legal. Su ' +
    'ubicación, número de empleados y oficio pueden cambiar lo que aplica; consulte a un abogado laboral antes ' +
    'de actuar sobre un trabajador en particular.',
};

export function complianceDisclaimer(language?: string | null): string {
  return COMPLIANCE_DISCLAIMER[language === 'es' ? 'es' : 'en'];
}

/** Append the footer to a compliance answer once (history is resent with each turn). */
export function withComplianceFooter(answer: string, language?: string | null): string {
  const footer = COMPLIANCE_ANSWER_FOOTER[language === 'es' ? 'es' : 'en'];
  const text = (answer || '').trimEnd();
  if (text.includes(footer)) return text;
  return `${text}\n\n_${footer}_`;
}
