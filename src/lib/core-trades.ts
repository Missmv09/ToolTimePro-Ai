/**
 * The trades the marketing site leads with, in order. Every other trade keeps
 * its own /industries/<slug> page and stays findable from the full list there.
 *
 * `labelKey` is a message key that exists in both the `home` and `industries`
 * namespaces of messages/<locale>/marketing.json.
 */
export const CORE_TRADES = [
  { slug: 'plumbing', icon: '🔧', labelKey: 'tradePlumbing' },
  { slug: 'electrical', icon: '⚡', labelKey: 'tradeElectrical' },
  { slug: 'hvac', icon: '❄️', labelKey: 'tradeHvac' },
  { slug: 'painting', icon: '🎨', labelKey: 'tradePainting' },
] as const;
