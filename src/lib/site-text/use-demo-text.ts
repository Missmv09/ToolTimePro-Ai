'use client';

import { useCallback } from 'react';
import { useLocale } from 'next-intl';
import { localize, type TextDictionary } from './localize';
import demoEs from './demo.es.json';

const DICTIONARIES: Record<string, TextDictionary> = { es: demoEs };

/** Translates the demos' sample data into the visitor's language. */
export function useDemoText() {
  const locale = useLocale();
  return useCallback(<T,>(value: T): T => localize(value, DICTIONARIES[locale] ?? null), [locale]);
}
