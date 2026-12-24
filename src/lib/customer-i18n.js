// Customer-facing text and formatting, in the customer's language.
//
// Everything that goes OUT to a customer — emails, texts, receipts, PDFs —
// gets its words from messages/<lang>/customer-*.json through `getCustomerT`,
// and its dates and money through the formatters below, so a Spanish customer
// sees "5 de marzo de 2026" and "Cotización" while an English one sees
// "March 5, 2026" and "Quote".
//
// Pick the language with resolveCustomerLanguage(customer, company) from
// ./languages — it applies the customer → company → 'en' fallback.
//
// No next-intl here on purpose: this runs in API routes, Netlify functions and
// CommonJS libraries alike. The message files use the same `{name}` placeholder
// syntax as next-intl, so pages can load them through the normal provider too.

const { DEFAULT_LANGUAGE, LANGUAGE_CODES, normalizeLanguage, localeFor } = require('./languages');

// One entry per language in LANGUAGES (src/lib/languages.js). A test checks
// that every configured language is registered here with the same keys as
// English, so a new language cannot ship half-translated.
const CUSTOMER_MESSAGES = {
  en: {
    ...require('../../messages/en/customer-email.json'),
    ...require('../../messages/en/customer-sms.json'),
  },
  es: {
    ...require('../../messages/es/customer-email.json'),
    ...require('../../messages/es/customer-sms.json'),
  },
};

function lookup(messages, key) {
  let node = messages;
  for (const part of key.split('.')) {
    if (node && typeof node === 'object' && part in node) node = node[part];
    else return undefined;
  }
  return typeof node === 'string' ? node : undefined;
}

function interpolate(template, vars) {
  if (!vars) return template;
  return (
    template
      .replace(/\{(\w+)\}/g, (match, name) =>
        vars[name] === undefined || vars[name] === null ? match : String(vars[name])
      )
      // Spanish times end in a period ("2:30 p.m."): don't double it when the
      // sentence ends right after the time.
      .replace(/(\b[ap]\.\s?m\.)\./gi, '$1')
  );
}

/**
 * Translate one key into a language, falling back to English (then the key
 * itself) so a missing translation never blanks a customer message.
 * @param {string} lang
 * @param {string} key   e.g. 'customerEmail.invoice.subject'
 * @param {Record<string, unknown>} [vars]
 */
function translate(lang, key, vars) {
  const code = normalizeLanguage(lang) || DEFAULT_LANGUAGE;
  const template =
    lookup(CUSTOMER_MESSAGES[code] || {}, key) ??
    lookup(CUSTOMER_MESSAGES[DEFAULT_LANGUAGE], key) ??
    key;
  return interpolate(template, vars);
}

/**
 * A translator bound to one language: `const t = getCustomerT('es');
 * t('customerSms.reminder.dayBefore', { name })`.
 * @param {string} lang
 * @returns {(key: string, vars?: Record<string, unknown>) => string}
 */
function getCustomerT(lang) {
  return (key, vars) => translate(lang, key, vars);
}

/** All customer messages for a language (for tests and page providers). */
function getCustomerMessages(lang) {
  return CUSTOMER_MESSAGES[normalizeLanguage(lang) || DEFAULT_LANGUAGE];
}

// --- Formatting -------------------------------------------------------------

/**
 * Money in the customer's locale. Never throws: a missing amount is $0.00.
 * @param {unknown} amount
 * @param {string} lang
 * @param {string} [currency]
 */
function formatMoney(amount, lang, currency = 'USD') {
  return new Intl.NumberFormat(localeFor(lang), {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount) || 0);
}

// A bare 'YYYY-MM-DD' is a calendar date, not an instant: format it in UTC so
// it never slides to the previous day in a US timezone.
const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;

function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'string' && DATE_ONLY.test(value)) return new Date(`${value}T00:00:00Z`);
  return new Date(value);
}

const DATE_STYLES = {
  long: { year: 'numeric', month: 'long', day: 'numeric' }, // March 5, 2026 / 5 de marzo de 2026
  medium: { year: 'numeric', month: 'short', day: 'numeric' }, // Mar 5, 2026
  weekday: { weekday: 'long', month: 'long', day: 'numeric' }, // Thursday, March 5
  short: { month: 'short', day: 'numeric' }, // Mar 5
};

/**
 * A date in the customer's locale. Returns '' for an empty/invalid value.
 * @param {string | Date | null | undefined} value
 * @param {string} lang
 * @param {{ style?: keyof typeof DATE_STYLES, timeZone?: string }} [opts]
 */
function formatDate(value, lang, opts = {}) {
  if (value === null || value === undefined || value === '') return '';
  const date = toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  const dateOnly = typeof value === 'string' && DATE_ONLY.test(value);
  return date.toLocaleDateString(localeFor(lang), {
    ...DATE_STYLES[opts.style || 'long'],
    ...(dateOnly ? { timeZone: 'UTC' } : opts.timeZone ? { timeZone: opts.timeZone } : {}),
  });
}

/**
 * A clock time in the customer's locale ('9:30 AM' / '9:30 a.m.').
 * Accepts a Date/ISO instant, or a bare 'HH:MM[:SS]' wall-clock time.
 * @param {string | Date | null | undefined} value
 * @param {string} lang
 * @param {{ timeZone?: string }} [opts]
 */
function formatTime(value, lang, opts = {}) {
  if (value === null || value === undefined || value === '') return '';
  const wallClock = typeof value === 'string' && /^\d{1,2}:\d{2}(:\d{2})?$/.test(value);
  const date = wallClock ? new Date(`1970-01-01T${value.length === 4 ? '0' + value : value.slice(0, 5)}:00Z`) : toDate(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString(localeFor(lang), {
    hour: 'numeric',
    minute: '2-digit',
    ...(wallClock ? { timeZone: 'UTC' } : opts.timeZone ? { timeZone: opts.timeZone } : {}),
  });
}

module.exports = {
  CUSTOMER_MESSAGES,
  SUPPORTED_CODES: LANGUAGE_CODES,
  getCustomerT,
  getCustomerMessages,
  translate,
  formatMoney,
  formatDate,
  formatTime,
};
