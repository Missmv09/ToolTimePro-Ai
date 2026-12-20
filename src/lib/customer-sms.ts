// Owner-editable customer text templates, in the customer's language.
//
// Jenny's automatic texts (quote follow-ups, lead follow-ups, win-back) use a
// template the owner can edit in Jenny Actions, stored in English as
// `sms_template`. For a customer who reads another language we use, in order:
//   1. the owner's own translation, `sms_template_<lang>` (e.g. sms_template_es)
//   2. our translation of the default template (customerSms.templates.<key>)
// We never send an English custom template to a Spanish customer: an
// automatic text in the wrong language is worse than our standard wording.
// Placeholders ({customer_name}, {company_name}, …) are the same in every language.

import { DEFAULT_LANGUAGE, normalizeLanguage } from '@/lib/languages';
import { translate } from '@/lib/customer-i18n';

export type CustomerTemplateKey =
  | 'quoteFollowUp'
  | 'customerReactivation'
  | 'leadFollowUp1'
  | 'leadFollowUp2'
  | 'leadFollowUp3'
  | 'leadFollowUpGeneric';

/**
 * @param source   object holding `sms_template` (and maybe `sms_template_es`)
 * @param lang     customer language
 * @param key      which built-in template to fall back to
 * @param fallback English to use when the owner left `sms_template` blank
 */
export function localizedSmsTemplate(
  source: Record<string, unknown> | null | undefined,
  lang: string | null | undefined,
  key: CustomerTemplateKey,
  fallback?: string,
): string {
  const code = normalizeLanguage(lang) || DEFAULT_LANGUAGE;
  const field = (name: string) => {
    const v = source?.[name];
    return typeof v === 'string' && v.trim() ? v : '';
  };
  if (code === DEFAULT_LANGUAGE) {
    return field('sms_template') || fallback || translate(code, `customerSms.templates.${key}`);
  }
  return field(`sms_template_${code}`) || translate(code, `customerSms.templates.${key}`);
}

/** Replace {placeholder} tokens. Unknown tokens are left as they are. */
export function fillTemplate(template: string, vars: Record<string, string>): string {
  return Object.entries(vars).reduce(
    (out, [name, value]) => out.replace(new RegExp(`\\{${name}\\}`, 'g'), value),
    template,
  );
}
