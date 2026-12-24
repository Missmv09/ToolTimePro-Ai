'use client'

import { LANGUAGES, normalizeLanguage } from '@/lib/languages'

/** "Español" for 'es', "English" for 'en'/unknown — from the single language list. */
export function languageLabel(code: string | null | undefined): string {
  const lang = normalizeLanguage(code)
  return LANGUAGES.find((l) => l.code === lang)?.label || LANGUAGES[0].label
}

/**
 * "Language / Idioma" dropdown for the customer form. Quotes, invoices,
 * emails and texts go out in the chosen language. Options come from
 * LANGUAGES in src/lib/languages.js, so a new language appears here by itself.
 */
export default function CustomerLanguageSelect({
  value,
  onChange,
  id = 'customer-preferred-language',
}: {
  value: string
  onChange: (code: string) => void
  id?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 mb-1">
        Language / Idioma
      </label>
      <select
        id={id}
        name="preferred_language"
        data-testid="customer-language"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
      <p className="text-xs text-gray-500 mt-1">
        Quotes, invoices, emails and texts go out in this language.
      </p>
    </div>
  )
}
