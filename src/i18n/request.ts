import { getRequestConfig } from 'next-intl/server';
import { cookies } from 'next/headers';
import { defaultLocale, locales, type Locale } from './config';
import { loadMessages } from './messages';

export default getRequestConfig(async () => {
  let locale: Locale = defaultLocale;
  try {
    const cookieStore = await cookies();
    const localeCookie = cookieStore?.get('NEXT_LOCALE')?.value;
    if (localeCookie && locales.includes(localeCookie as Locale)) {
      locale = localeCookie as Locale;
    }
  } catch {
    // cookies() can throw during edge-case renders (e.g. static generation
    // or serverless cold-start timing issues). Fall back to default locale.
  }

  return {
    locale,
    messages: await loadMessages(locale),
  };
});
