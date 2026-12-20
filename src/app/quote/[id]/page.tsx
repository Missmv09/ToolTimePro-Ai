import QuoteViewClient from './QuoteViewClient';
import CustomerLocaleProvider from '@/components/CustomerLocaleProvider';

// Force dynamic rendering — the root layout uses cookies() for i18n,
// which is incompatible with ISR/SSG on Netlify and causes 5xx errors.
export const dynamic = 'force-dynamic';

export default async function QuotePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ preview?: string; lang?: string }>;
}) {
  const { id } = await params;
  const { preview, lang } = await searchParams;
  // Rendered in the customer's language (?lang= overrides).
  return (
    <CustomerLocaleProvider source={{ table: 'quotes', id }} queryLang={lang}>
      <QuoteViewClient quoteId={id} preview={preview === '1'} />
    </CustomerLocaleProvider>
  );
}
