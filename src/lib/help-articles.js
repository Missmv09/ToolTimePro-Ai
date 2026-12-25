// Help Center articles, bundled from wiki/*.md by scripts/build-help-knowledge.js
// (runs before every dev and production build).
import { isPublicHelpSlug } from '@/lib/help-links';

let bundle = { articles: [] };
try {
  // eslint-disable-next-line global-require
  bundle = require('@/lib/help-knowledge.generated');
} catch {
  // Not generated yet (fresh checkout, unit tests): the Help Center is empty.
}

/** @returns {{ slug: string, title: string, content: string }[]} */
export function getHelpArticles() {
  return bundle.articles.filter((a) => isPublicHelpSlug(a.slug));
}

/** @param {string} slug */
export function getHelpArticle(slug) {
  return getHelpArticles().find((a) => a.slug === slug) || null;
}
