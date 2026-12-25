/** In-app Help Center addresses. Articles are wiki/*.md, shown at /help. */
export const HELP_BASE = '/help';

// Written for developers, not contractors: kept out of the Help Center.
const INTERNAL_ARTICLES = new Set(['API-Reference', 'System-Automation']);

export function isPublicHelpSlug(slug: string): boolean {
  return /^[A-Za-z0-9-]+$/.test(slug) && !INTERNAL_ARTICLES.has(slug);
}

/** "Quotes-and-Estimates" → "/help/Quotes-and-Estimates/"; "Home" → "/help/". */
export function helpHref(slug: string, anchor?: string): string {
  const path = slug === 'Home' ? `${HELP_BASE}/` : `${HELP_BASE}/${slug}/`;
  return anchor ? `${path}#${anchor}` : path;
}
