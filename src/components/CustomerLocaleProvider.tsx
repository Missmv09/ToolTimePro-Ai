import { NextIntlClientProvider } from 'next-intl';
import { cookies } from 'next/headers';
import type { ReactNode } from 'react';
import { loadMessages } from '@/i18n/messages';
import { lookupPageLanguages, pickCustomerPageLocale, type CustomerPageSource } from '@/lib/customer-page-locale';

/**
 * Server component: renders a public customer page (quote, invoice, tracking
 * link, review link) in the language of the customer it was sent to (see
 * pickCustomerPageLocale for precedence).
 */
export default async function CustomerLocaleProvider({
  source,
  queryLang,
  children,
}: {
  source: CustomerPageSource;
  queryLang?: string | null;
  children: ReactNode;
}) {
  let cookieLocale: string | undefined;
  try {
    cookieLocale = (await cookies()).get('NEXT_LOCALE')?.value;
  } catch {
    cookieLocale = undefined;
  }
  const { customer, company } = await lookupPageLanguages(source);
  const locale = pickCustomerPageLocale({ queryLang, customer, company, cookieLocale });
  const messages = await loadMessages(locale);
  return (
    <NextIntlClientProvider locale={locale} messages={messages as never}>
      <div lang={locale}>{children}</div>
    </NextIntlClientProvider>
  );
}
