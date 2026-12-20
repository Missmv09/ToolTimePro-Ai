'use client';

import { useLocale } from 'next-intl';

/**
 * @param useQueryParam  On pages that render in the customer's saved language
 *   (public quote/invoice), the cookie alone can't override that choice, so
 *   switching also sets `?lang=` on the URL, which those pages honor first.
 */
export default function LanguageSwitcher({ useQueryParam = false }: { useQueryParam?: boolean } = {}) {
  const locale = useLocale();

  function switchLocale(newLocale: string) {
    if (newLocale === locale) return;
    document.cookie = `NEXT_LOCALE=${newLocale};path=/;max-age=31536000`;
    if (useQueryParam) {
      const url = new URL(window.location.href);
      url.searchParams.set('lang', newLocale);
      window.location.assign(url.toString());
      return;
    }
    window.location.reload();
  }

  return (
    <div className="flex items-center border border-gray-200 rounded-lg">
      <button
        onClick={() => switchLocale('en')}
        className={`min-w-[40px] px-3 py-2 text-sm font-medium transition-colors rounded-l-lg ${
          locale === 'en' ? 'bg-[#0A0C11] text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
        }`}
      >
        US
      </button>
      <button
        onClick={() => switchLocale('es')}
        className={`min-w-[40px] px-3 py-2 text-sm font-medium transition-colors rounded-r-lg border-l border-gray-200 ${
          locale === 'es' ? 'bg-[#0A0C11] text-white' : 'bg-white text-gray-600 hover:bg-gray-50'
        }`}
      >
        ES
      </button>
    </div>
  );
}
