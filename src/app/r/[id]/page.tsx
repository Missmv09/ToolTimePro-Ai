import CustomerLocaleProvider from '@/components/CustomerLocaleProvider';
import ReviewRedirectClient from './ReviewRedirectClient';

// Dynamic: renders in the language of the customer the review link was sent to.
export const dynamic = 'force-dynamic';

export default async function ReviewRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ lang?: string }>;
}) {
  const { id } = await params;
  const { lang } = await searchParams;
  return (
    <CustomerLocaleProvider source={{ table: 'review_requests', trackingToken: id }} queryLang={lang}>
      <ReviewRedirectClient trackingId={id} />
    </CustomerLocaleProvider>
  );
}
