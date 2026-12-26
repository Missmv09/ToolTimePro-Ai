/**
 * The marketing pages lead with four trades. Everything else stays reachable
 * from /industries, so each core trade needs a label in both languages.
 */
import { CORE_TRADES } from '@/lib/core-trades';
import en from '../../../messages/en/marketing.json';
import es from '../../../messages/es/marketing.json';

describe('core trades', () => {
  it('leads with plumbing, electrical, HVAC and painting, in that order', () => {
    expect(CORE_TRADES.map((t) => t.slug)).toEqual(['plumbing', 'electrical', 'hvac', 'painting']);
  });

  it.each([['en', en], ['es', es]])('has a label for every trade in %s', (_locale, messages) => {
    for (const trade of CORE_TRADES) {
      expect(messages.home[trade.labelKey]).toBeTruthy();
    }
  });
});
