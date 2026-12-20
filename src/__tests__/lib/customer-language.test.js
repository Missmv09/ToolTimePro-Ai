/**
 * @jest-environment node
 *
 * Customer language: the single language list, the customer-message
 * translator, locale formatting, and the guards that keep the translation
 * files and the database constraint in step with the list.
 */

const fs = require('fs');
const path = require('path');

const {
  LANGUAGES,
  LANGUAGE_CODES,
  normalizeLanguage,
  resolveCustomerLanguage,
  defaultLanguageForCompany,
  localeFor,
  localizedField,
} = require('@/lib/languages');
const {
  CUSTOMER_MESSAGES,
  translate,
  getCustomerT,
  formatMoney,
  formatDate,
  formatTime,
} = require('@/lib/customer-i18n');
const { priceBookItemToLine } = require('@/lib/price-book');

const REPO_ROOT = path.join(__dirname, '..', '..', '..');

describe('language list', () => {
  it('offers English and Spanish with US locales', () => {
    expect(LANGUAGES).toEqual([
      { code: 'en', locale: 'en-US', label: 'English' },
      { code: 'es', locale: 'es-US', label: 'Español' },
    ]);
  });

  it('normalizes language-ish values to a supported code or null', () => {
    expect(normalizeLanguage('es')).toBe('es');
    expect(normalizeLanguage('ES')).toBe('es');
    expect(normalizeLanguage('es-MX')).toBe('es');
    expect(normalizeLanguage('en_US')).toBe('en');
    expect(normalizeLanguage('fr')).toBeNull();
    expect(normalizeLanguage('')).toBeNull();
    expect(normalizeLanguage(null)).toBeNull();
    expect(normalizeLanguage(42)).toBeNull();
  });

  it("resolves customer → company → 'en'", () => {
    expect(resolveCustomerLanguage({ preferred_language: 'es' }, { preferred_language: 'en' })).toBe('es');
    expect(resolveCustomerLanguage({ preferred_language: null }, { preferred_language: 'es' })).toBe('es');
    expect(resolveCustomerLanguage({}, {})).toBe('en');
    expect(resolveCustomerLanguage(null, null)).toBe('en');
    // An unsupported stored value never leaks through.
    expect(resolveCustomerLanguage({ preferred_language: 'fr' }, { preferred_language: 'es' })).toBe('es');
  });

  it("new customers start in the company's language, else English", () => {
    expect(defaultLanguageForCompany({ preferred_language: 'es' })).toBe('es');
    expect(defaultLanguageForCompany({ preferred_language: null })).toBe('en');
    expect(defaultLanguageForCompany(null)).toBe('en');
  });

  it('maps languages to locales', () => {
    expect(localeFor('es')).toBe('es-US');
    expect(localeFor('en')).toBe('en-US');
    expect(localeFor('xx')).toBe('en-US');
  });
});

describe('localizedField (price list Spanish names)', () => {
  const service = { name: 'Lawn mowing', name_es: 'Corte de césped', description: 'Mow and edge', description_es: '' };

  it('uses the Spanish text for Spanish customers', () => {
    expect(localizedField(service, 'name', 'es')).toBe('Corte de césped');
  });

  it('falls back to English when the Spanish text is blank or missing', () => {
    expect(localizedField(service, 'description', 'es')).toBe('Mow and edge');
    expect(localizedField({ name: 'Painting' }, 'name', 'es')).toBe('Painting');
    expect(localizedField({ name: 'Painting', name_es: '   ' }, 'name', 'es')).toBe('Painting');
  });

  it('always uses English for English customers', () => {
    expect(localizedField(service, 'name', 'en')).toBe('Lawn mowing');
  });

  it('names a quote line from the price book in the customer language', () => {
    const item = { name: 'Lawn mowing', name_es: 'Corte de césped', default_price: 45, unit: 'each' };
    expect(priceBookItemToLine(item, 1, 'es').description).toBe('Corte de césped');
    expect(priceBookItemToLine(item, 1, 'en').description).toBe('Lawn mowing');
    expect(priceBookItemToLine({ ...item, name_es: null }, 1, 'es').description).toBe('Lawn mowing');
  });
});

describe('customer message translator', () => {
  it('translates and interpolates', () => {
    expect(
      translate('es', 'customerSms.jobComplete', { name: 'Rosa', company: 'Verde Co' })
    ).toBe('¡Hola Rosa! Gracias por elegir a Verde Co. ¡Esperamos que estés satisfecho con nuestro servicio!');
    const t = getCustomerT('en');
    expect(t('customerSms.jobComplete', { name: 'Sam', company: 'Green Co' })).toMatch(/^Hi Sam! Thanks for choosing Green Co/);
  });

  it('falls back to English for an unsupported language, then to the key', () => {
    expect(translate('fr', 'customerSms.jobComplete', { name: 'A', company: 'B' })).toMatch(/^Hi A!/);
    expect(translate('es', 'customerSms.noSuchKey')).toBe('customerSms.noSuchKey');
  });

  it('leaves a placeholder visible rather than printing "undefined"', () => {
    expect(translate('en', 'customerSms.jobComplete', { name: 'A' })).toContain('{company}');
  });

  it('does not double the period after a Spanish time ("2:30 p.m.")', () => {
    const text = translate('es', 'customerSms.bookingReminder', {
      service: 'Limpieza',
      company: 'Acme',
      date: 'jueves, 5 de marzo',
      time: formatTime('14:30', 'es'),
    });
    expect(text).toContain('a las 2:30 p.m. ¡Te esperamos!');
    expect(text).not.toContain('p.m..');
  });
});

describe('locale formatting', () => {
  it('formats money for each locale and never throws on a missing amount', () => {
    expect(formatMoney(1234.5, 'en')).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'es')).toBe('$1,234.50');
    expect(formatMoney(undefined, 'es')).toBe('$0.00');
  });

  it('formats dates in English and Spanish', () => {
    expect(formatDate('2026-03-05', 'en')).toBe('March 5, 2026');
    expect(formatDate('2026-03-05', 'es')).toBe('5 de marzo de 2026');
    expect(formatDate('2026-03-05', 'es', { style: 'weekday' })).toBe('jueves, 5 de marzo');
  });

  it('keeps a bare calendar date on its own day in any timezone', () => {
    // 2026-03-05 must not render as March 4 in a US timezone.
    expect(formatDate('2026-03-05', 'en', { timeZone: 'America/Los_Angeles' })).toBe('March 5, 2026');
  });

  it('formats instants in a timezone', () => {
    expect(formatDate('2026-03-06T03:00:00Z', 'en', { timeZone: 'America/Los_Angeles' })).toBe('March 5, 2026');
    expect(formatTime('2026-03-05T17:30:00Z', 'es', { timeZone: 'America/Los_Angeles' })).toBe('9:30 a.m.');
  });

  it('formats wall-clock times', () => {
    expect(formatTime('14:30', 'en')).toBe('2:30 PM');
    expect(formatTime('14:30:00', 'es')).toBe('2:30 p.m.');
    expect(formatTime('9:05', 'en')).toBe('9:05 AM');
  });

  it('returns empty text for empty or invalid values', () => {
    expect(formatDate(null, 'en')).toBe('');
    expect(formatDate('not a date', 'en')).toBe('');
    expect(formatTime('', 'es')).toBe('');
  });
});

describe('translation files stay in step with the language list', () => {
  const flatKeys = (obj, prefix = '') =>
    Object.entries(obj).flatMap(([k, v]) =>
      v && typeof v === 'object' ? flatKeys(v, `${prefix}${k}.`) : [`${prefix}${k}`]
    );
  const placeholders = (text) => (String(text).match(/\{\w+\}/g) || []).sort();
  const lookup = (obj, key) => key.split('.').reduce((o, k) => (o ? o[k] : undefined), obj);

  it('registers customer messages for every configured language', () => {
    expect(Object.keys(CUSTOMER_MESSAGES).sort()).toEqual([...LANGUAGE_CODES].sort());
  });

  const enDir = path.join(REPO_ROOT, 'messages', 'en');
  const customerFiles = fs.readdirSync(enDir).filter((f) => f.startsWith('customer-'));

  it.each(LANGUAGE_CODES.filter((c) => c !== 'en'))(
    '%s has every customer message key English has, with the same placeholders',
    (code) => {
      for (const file of customerFiles) {
        const en = JSON.parse(fs.readFileSync(path.join(enDir, file), 'utf8'));
        const other = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'messages', code, file), 'utf8'));
        expect({ file, keys: flatKeys(other).sort() }).toEqual({ file, keys: flatKeys(en).sort() });
        for (const key of flatKeys(en)) {
          expect({ file, key, vars: placeholders(lookup(other, key)) }).toEqual({
            file,
            key,
            vars: placeholders(lookup(en, key)),
          });
        }
      }
    }
  );
});

describe('database constraint matches the language list', () => {
  // A CHECK constraint does not exist in a mocked Supabase, so read the SQL.
  const sql = fs.readFileSync(
    path.join(REPO_ROOT, 'supabase/migrations/20261220000000_customer_preferred_language.sql'),
    'utf8'
  );

  it.each(['customers_preferred_language_check', 'users_preferred_language_check'])(
    '%s allows exactly LANGUAGE_CODES',
    (name) => {
      const start = sql.indexOf(`ADD CONSTRAINT ${name}`);
      expect(start).toBeGreaterThan(-1);
      const inList = sql.slice(start).match(/IN \(([^)]*)\)/)[1];
      const values = [...inList.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort();
      expect(values).toEqual([...LANGUAGE_CODES].sort());
    }
  );
});
