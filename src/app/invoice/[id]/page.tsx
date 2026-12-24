import InvoiceViewClient from './InvoiceViewClient';
import CustomerLocaleProvider from '@/components/CustomerLocaleProvider';

// Force dynamic rendering — the root layout uses cookies() for i18n,
// which is incompatible with ISR/SSG on Netlify and throws a
// static-to-dynamic 500 on the public invoice link (matches the quote page).
export const dynamic = 'force-dynamic';

export default async function InvoicePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { id } = await params;
  const { lang } = await searchParams;
  // Rendered in the customer's language (?lang= overrides); this is also the
  // printable receipt/"PDF" view.
  return (
    <CustomerLocaleProvider source={{ table: 'invoices', id }} queryLang={lang}>
      <InvoiceViewClient params={{ id }} />
    </CustomerLocaleProvider>
  );
}
