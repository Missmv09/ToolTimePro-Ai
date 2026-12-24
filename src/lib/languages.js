// The languages customers can choose for quotes, invoices, emails and texts.
//
// THIS IS THE ONE LIST. Everything that offers or validates a language — the
// customer form dropdown, the server-side translator, date/money formatting,
// the next-intl locale list (src/i18n/config.ts) — reads it from here.
//
// To add a language (say Portuguese):
//   1. Add an entry below: { code: 'pt', locale: 'pt-BR', label: 'Português' }.
//   2. Copy messages/en/*.json to messages/pt/ and translate them.
//   3. Register messages/pt/customer.json in CUSTOMER_MESSAGES in
//      src/lib/customer-i18n.js (a test fails until you do).
//   4. Widen the `*_preferred_language_check` constraints on customers/users
//      with a new migration (the database cannot read this file).
//
// CommonJS on purpose: it is required from CommonJS libraries (Jenny) and
// imported from TypeScript/React alike.

/** @typedef {{ code: string, locale: string, label: string }} Language */

/** @type {Language[]} */
const LANGUAGES = [
  { code: 'en', locale: 'en-US', label: 'English' },
  { code: 'es', locale: 'es-US', label: 'Español' },
];

const DEFAULT_LANGUAGE = 'en';

const LANGUAGE_CODES = LANGUAGES.map((l) => l.code);

/**
 * Normalize any language-ish value ('es', 'ES', 'es-MX', 'es_US') to a
 * supported code, or null when it is empty or unsupported.
 * @param {unknown} value
 * @returns {string | null}
 */
function normalizeLanguage(value) {
  if (typeof value !== 'string') return null;
  const base = value.trim().toLowerCase().split(/[-_]/)[0];
  return LANGUAGE_CODES.includes(base) ? base : null;
}

function isSupportedLanguage(value) {
  return typeof value === 'string' && LANGUAGE_CODES.includes(value);
}

/**
 * The language to talk to a customer in: their own choice, else the
 * company's language setting, else English.
 * @param {{ preferred_language?: string | null } | null | undefined} customer
 * @param {{ preferred_language?: string | null } | null | undefined} [company]
 * @returns {string}
 */
function resolveCustomerLanguage(customer, company) {
  return (
    normalizeLanguage(customer && customer.preferred_language) ||
    normalizeLanguage(company && company.preferred_language) ||
    DEFAULT_LANGUAGE
  );
}

/**
 * The language a NEW customer starts with: the company's setting if it has
 * one, otherwise English.
 * @param {{ preferred_language?: string | null } | null | undefined} company
 */
function defaultLanguageForCompany(company) {
  return normalizeLanguage(company && company.preferred_language) || DEFAULT_LANGUAGE;
}

/** BCP-47 locale used for Intl formatting ('es' -> 'es-US'). */
function localeFor(lang) {
  const code = normalizeLanguage(lang) || DEFAULT_LANGUAGE;
  return LANGUAGES.find((l) => l.code === code).locale;
}

/**
 * A translatable column in the customer's language, falling back to English:
 * localizedField(service, 'name', 'es') → service.name_es, or service.name
 * when the Spanish name is blank. English lives in the unsuffixed column.
 * @param {Record<string, any> | null | undefined} row
 * @param {string} field
 * @param {string} lang
 * @returns {string}
 */
function localizedField(row, field, lang) {
  if (!row) return '';
  const code = normalizeLanguage(lang) || DEFAULT_LANGUAGE;
  if (code !== DEFAULT_LANGUAGE) {
    const translated = row[`${field}_${code}`];
    if (typeof translated === 'string' && translated.trim()) return translated.trim();
  }
  return row[field] == null ? '' : String(row[field]);
}

module.exports = {
  localizedField,
  LANGUAGES,
  LANGUAGE_CODES,
  DEFAULT_LANGUAGE,
  normalizeLanguage,
  isSupportedLanguage,
  resolveCustomerLanguage,
  defaultLanguageForCompany,
  localeFor,
};
