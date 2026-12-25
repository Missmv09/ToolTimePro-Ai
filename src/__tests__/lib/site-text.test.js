/**
 * Pages that keep their content in code (trade pages, comparisons) are shown
 * in Spanish through src/lib/site-text. If someone adds or edits an English
 * string there without its translation, visitors would see mixed languages.
 */
import { COMPETITORS } from '@/lib/competitor-data';
import { localize, localizePriceLabel } from '@/lib/site-text/localize';
import compareEs from '@/lib/site-text/compare.es.json';

describe('localize', () => {
  const es = { 'Leak Repair': 'Reparación de fuga', 'status:paid': 'pagada' };

  it('translates nested strings and leaves everything else alone', () => {
    const job = { id: 1, service: 'Leak Repair', status: 'paid', tags: ['Leak Repair', 'Other'] };
    expect(localize(job, es)).toEqual({
      id: 1, service: 'Reparación de fuga', status: 'paid', tags: ['Reparación de fuga', 'Other'],
    });
  });

  it('returns the same object for the same input', () => {
    const jobs = [{ service: 'Leak Repair' }];
    expect(localize(jobs, es)).toBe(localize(jobs, es));
  });

  it('drops the label prefix when there is no translation', () => {
    expect(localize('status:paid', es)).toBe('pagada');
    expect(localize('status:paid', null)).toBe('paid');
  });

  it('translates labels built from live plan prices', () => {
    expect(localizePriceLabel('$129/mo (unlimited users)', compareEs)).toBe('$129/mes (usuarios ilimitados)');
    expect(localizePriceLabel('Elite, or $24/mo add-on', compareEs)).toBe('Elite, o complemento de $24/mes');
    expect(localizePriceLabel('$129/mo (unlimited users)', null)).toBe('$129/mo (unlimited users)');
  });
});

describe('Spanish comparison pages', () => {
  it.each(Object.values(COMPETITORS).map((c) => [c.slug, c]))('has every sentence for %s', (_slug, c) => {
    const sentences = [
      c.heroSubtitle,
      ...c.painPoints,
      ...c.features.map((f) => f.name),
      ...c.costExamples.map((e) => e.scenario),
      ...c.switchReasons.flatMap((r) => [r.title, r.description]),
      ...c.faqs.flatMap((f) => [f.question, f.answer]),
    ];
    expect(sentences.filter((text) => !Object.hasOwn(compareEs, text))).toEqual([]);
  });
});
