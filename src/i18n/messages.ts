import { defaultLocale, locales, type Locale } from './config';

// Every namespace file under messages/<locale>/. `customer` holds the text
// that goes out to customers (emails, texts, PDFs) — see src/lib/customer-i18n.js.
const NAMESPACES = [
  'common',
  'marketing',
  'interest',
  'tools',
  'demo',
  'auth',
  'portal',
  'worker',
  'legal',
  'blog',
  'misc',
  'customer',
] as const;

/** Load and merge every message file for a locale (unsupported → default). */
export async function loadMessages(locale: Locale): Promise<Record<string, unknown>> {
  const safe = locales.includes(locale) ? locale : defaultLocale;
  const parts = await Promise.all(
    NAMESPACES.map((ns) =>
      import(`../../messages/${safe}/${ns}.json`).then((m) => m.default).catch(() => ({}))
    )
  );
  return Object.assign({}, ...parts);
}
