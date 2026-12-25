/**
 * Spanish for the sample data and long lists that marketing pages keep in code
 * (demo jobs, trade pages, comparison tables). Interface text lives in
 * messages/<locale>/*.json; these dictionaries map the exact English string to
 * its translation, so the data stays in one place. A string that has no entry
 * is shown in English.
 */
export type TextDictionary = Record<string, string>;

/** Prefix for short labels that are also used as values in code. */
const LABEL_PREFIX = 'status:';

const caches = new WeakMap<TextDictionary, WeakMap<object, unknown>>();

/**
 * Translate a string, or every string inside an array or object. The same
 * input object always returns the same output object, so it is safe in state
 * and in effect dependencies.
 */
export function localize<T>(value: T, dictionary: TextDictionary | null): T {
  if (typeof value === 'string') {
    const translated = dictionary && Object.hasOwn(dictionary, value) ? dictionary[value] : null;
    const fallback = value.startsWith(LABEL_PREFIX) ? value.slice(LABEL_PREFIX.length) : value;
    return (translated ?? fallback) as T;
  }
  // React elements and components are left alone.
  if (!dictionary || value === null || typeof value !== 'object' || '$$typeof' in value) return value;

  let cache = caches.get(dictionary);
  if (!cache) {
    cache = new WeakMap();
    caches.set(dictionary, cache);
  }
  const known = cache.get(value);
  if (known) return known as T;

  const result = Array.isArray(value)
    ? value.map((item) => localize(item, dictionary))
    : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, localize(item, dictionary)]));
  cache.set(value, result);
  return result as T;
}

const PRICE_WORDS: [RegExp, string][] = [
  [/\bunlimited users\b/g, 'usuarios ilimitados'],
  [/\bbilled monthly\b/g, 'pago mensual'],
  [/\bbilled annually\b/g, 'pago anual'],
  [/\bup to (\d+) users\b/g, 'hasta $1 usuarios'],
  [/\bper added route\b/g, 'por ruta adicional'],
  [/\bmore per route\b/g, 'más por cada ruta'],
  [/\bAll plans\b/g, 'Todos los planes'],
  [/\bdispatch board on\b/g, 'tablero de despacho en'],
  [/\bworker app\b/gi, 'App para trabajadores'],
  [/\bAutomated receptionist\b/g, 'Recepcionista automatizada'],
  [/\bElite plan\b/g, 'Plan Elite'],
  [/, or (\$[\d,]+)\/mo add-on/g, ', o complemento de $1/mes'],
  [/^(\$[\d,]+)\/mo add-on$/g, 'Complemento de $1/mes'],
  [/\bquote only\b/gi, 'solo por cotización'],
  [/\bhidden pricing\b/g, 'precios ocultos'],
  [/\bestimated\b/g, 'estimado'],
  [/\breported\b/g, 'según reportes'],
  [/\bby plan\b/g, 'según el plan'],
  [/\broutes?\b/g, 'ruta'],
  [/\busers\b/g, 'usuarios'],
  [/\buser\b/g, 'usuario'],
  [/\btech\b/g, 'técnico'],
  [/\band\b/g, 'y'],
  [/^From\b/g, 'Desde'],
  [/\/mo\b/g, '/mes'],
  [/\/(year|yr)\b/g, '/año'],
];

/** For labels built from live plan prices, like "$79/mo (15 users)". */
export function localizePriceLabel(text: string, dictionary: TextDictionary | null): string {
  if (!dictionary) return text;
  if (Object.hasOwn(dictionary, text)) return dictionary[text];
  return PRICE_WORDS.reduce((result, [pattern, word]) => result.replace(pattern, word), text);
}
