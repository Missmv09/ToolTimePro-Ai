/**
 * Find the language to email a customer in, from the quote or invoice the
 * email is about. Used by routes whose callers only send display data and a
 * link (`/quote/<id>`, `/invoice/<id>`), so no dashboard change is needed for
 * the email to follow the customer's preferred_language.
 *
 * Never throws: if the lookup fails the email still goes out, in the
 * company's language or English.
 */
import { DEFAULT_LANGUAGE, normalizeLanguage, resolveCustomerLanguage } from './languages';

type LanguageRow = { preferred_language?: string | null } | null;
type Embedded = LanguageRow | LanguageRow[] | undefined;

// supabase-js types an embedded to-one relation as object-or-array.
const one = (v: Embedded): LanguageRow => (Array.isArray(v) ? v[0] ?? null : v ?? null);

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** The document id from a body field, or else from its public link. */
export function documentIdFrom(id: unknown, link: unknown, kind: 'quote' | 'invoice'): string | null {
  if (typeof id === 'string' && UUID.test(id)) return id;
  if (typeof link !== 'string') return null;
  const match = link.match(new RegExp(`/${kind}/(${UUID.source})`, 'i'));
  return match ? match[1] : null;
}

// Minimal shape of a supabase-js client: the full generic type is not needed
// (and the routes pass differently-typed clients).
// eslint-disable-next-line
type SupabaseLike = { from: (table: string) => any };

/**
 * resolveCustomerLanguage for the customer on a quote or invoice.
 * @param explicit a `lang` the caller passed — wins when it is supported.
 */
export async function languageForDocument(
  supabase: SupabaseLike | null | undefined,
  kind: 'quote' | 'invoice',
  id: string | null,
  explicit?: unknown,
): Promise<string> {
  const chosen = normalizeLanguage(explicit);
  if (chosen) return chosen;
  if (!supabase || typeof supabase.from !== 'function' || !id) return DEFAULT_LANGUAGE;
  try {
    const { data, error } = await supabase
      .from(kind === 'quote' ? 'quotes' : 'invoices')
      .select('customer:customers(preferred_language), company:companies(preferred_language)')
      .eq('id', id)
      .maybeSingle();
    if (error || !data) return DEFAULT_LANGUAGE;
    return resolveCustomerLanguage(one(data.customer), one(data.company));
  } catch {
    return DEFAULT_LANGUAGE;
  }
}
