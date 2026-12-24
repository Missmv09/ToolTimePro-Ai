// The supported locales come from the single language list in
// src/lib/languages.js — add a language there, not here.
import { LANGUAGE_CODES, DEFAULT_LANGUAGE } from '@/lib/languages';

export const locales: readonly string[] = LANGUAGE_CODES;
export type Locale = string;
export const defaultLocale: Locale = DEFAULT_LANGUAGE;
