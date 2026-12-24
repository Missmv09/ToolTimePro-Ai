import { pickCustomerPageLocale } from '@/lib/customer-page-locale';

const flatKeys = (o: Record<string, unknown>, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' ? flatKeys(v as Record<string, unknown>, `${prefix}${k}.`) : [`${prefix}${k}`]
  );

describe('pickCustomerPageLocale', () => {
  it('uses an explicit, supported ?lang= first', () => {
    expect(
      pickCustomerPageLocale({ queryLang: 'en', customer: { preferred_language: 'es' }, cookieLocale: 'es' })
    ).toBe('en');
    expect(pickCustomerPageLocale({ queryLang: 'ES-mx', cookieLocale: 'en' })).toBe('es');
  });

  it('ignores an unsupported ?lang=', () => {
    expect(pickCustomerPageLocale({ queryLang: 'fr', customer: { preferred_language: 'es' } })).toBe('es');
  });

  it("renders in the customer's language over the visitor cookie", () => {
    expect(pickCustomerPageLocale({ customer: { preferred_language: 'es' }, cookieLocale: 'en' })).toBe('es');
  });

  it("falls back to the company's language when the customer has none", () => {
    expect(
      pickCustomerPageLocale({ customer: { preferred_language: null }, company: { preferred_language: 'es' }, cookieLocale: 'en' })
    ).toBe('es');
  });

  it('uses the cookie when neither customer nor company has a language', () => {
    expect(
      pickCustomerPageLocale({ customer: { preferred_language: null }, company: { preferred_language: null }, cookieLocale: 'es' })
    ).toBe('es');
    expect(pickCustomerPageLocale({ customer: null, company: null, cookieLocale: 'es' })).toBe('es');
  });

  it('defaults to English', () => {
    expect(pickCustomerPageLocale({})).toBe('en');
    expect(pickCustomerPageLocale({ cookieLocale: 'xx' })).toBe('en');
  });
});

describe('customer page messages', () => {
  // A key in one language but not the other shows a raw key (or English) on a
  // customer's quote, invoice or portal.
  it.each(['misc', 'portal'])('%s.json has the same keys in English and Spanish', (ns) => {
    const en = require(`../../../messages/en/${ns}.json`);
    const es = require(`../../../messages/es/${ns}.json`);
    expect(flatKeys(es).sort()).toEqual(flatKeys(en).sort());
  });

  it('Spanish quote and invoice pages use accented words', () => {
    const es = require('../../../messages/es/misc.json').misc;
    expect(es.quote.quoteNumber).toBe('Cotización #');
    expect(es.quote.validUntil).toBe('Válida hasta');
    expect(es.invoice.balanceDue).toBe('Saldo pendiente');
  });
});
