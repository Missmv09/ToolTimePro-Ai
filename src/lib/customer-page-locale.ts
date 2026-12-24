/**
 * Which language a customer-facing page (public quote, invoice, receipt)
 * renders in. Order of precedence:
 *   1. an explicit, supported `?lang=` on the link (lets anyone switch),
 *   2. the customer's preferred_language (then the company's — see
 *      resolveCustomerLanguage) when the document's customer is known,
 *   3. the visitor's NEXT_LOCALE cookie,
 *   4. the default language.
 */
import { DEFAULT_LANGUAGE, normalizeLanguage, resolveCustomerLanguage } from '@/lib/languages';

type LangRow = { preferred_language?: string | null } | null | undefined;

export function pickCustomerPageLocale({
  queryLang,
  customer,
  company,
  cookieLocale,
}: {
  queryLang?: string | null;
  customer?: LangRow;
  company?: LangRow;
  cookieLocale?: string | null;
}): string {
  const fromQuery = normalizeLanguage(queryLang);
  if (fromQuery) return fromQuery;
  if (customer || company) {
    // Only trust the document's own language when one is actually set.
    if (normalizeLanguage(customer?.preferred_language) || normalizeLanguage(company?.preferred_language)) {
      return resolveCustomerLanguage(customer, company);
    }
  }
  return normalizeLanguage(cookieLocale) || DEFAULT_LANGUAGE;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TOKEN = /^[A-Za-z0-9_-]{8,128}$/;

/** The public pages whose language follows the customer they were sent to. */
export type CustomerPageSource =
  | { table: 'quotes' | 'invoices'; id: string }
  | { table: 'jobs' | 'review_requests'; trackingToken: string };

/**
 * Server-only: the customer + company language behind a quote, invoice,
 * tracking link or review link. Reads only the two language columns, with
 * the service key, which never leaves the server. Returns nulls (never
 * throws) so a lookup failure just falls back to the cookie locale.
 */
export async function lookupPageLanguages(
  source: CustomerPageSource
): Promise<{ customer: LangRow; company: LangRow }> {
  const empty = { customer: null, company: null };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return empty;
  const [column, value] = 'id' in source ? ['id', source.id] : ['tracking_token', source.trackingToken];
  if (!(column === 'id' ? UUID : TOKEN).test(value)) return empty;
  try {
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data, error } = await supabase
      .from(source.table)
      .select('customer:customers(preferred_language), company:companies(preferred_language)')
      .eq(column, value)
      .maybeSingle();
    if (error || !data) return empty;
    const row = data as unknown as { customer: LangRow | LangRow[]; company: LangRow | LangRow[] };
    const one = (v: LangRow | LangRow[]) => (Array.isArray(v) ? v[0] : v) || null;
    return { customer: one(row.customer), company: one(row.company) };
  } catch (err) {
    console.error('[customer-page-locale] language lookup failed:', err);
    return empty;
  }
}
