import CustomerLocaleProvider from '@/components/CustomerLocaleProvider'
import TrackingClient from './TrackingClient'

// Dynamic: renders in the language of the customer the link was sent to.
export const dynamic = 'force-dynamic'

export default async function TrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>
  searchParams: Promise<{ lang?: string }>
}) {
  const { token } = await params
  const { lang } = await searchParams
  return (
    <CustomerLocaleProvider source={{ table: 'jobs', trackingToken: token }} queryLang={lang}>
      <TrackingClient token={token} />
    </CustomerLocaleProvider>
  )
}
