import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import HelpArticlePage from '@/components/help/HelpArticlePage';
import { getHelpArticle } from '@/lib/help-articles';

export const metadata: Metadata = { title: 'Help Center | Task Iguana' };

export default function HelpHome() {
  const article = getHelpArticle('Home');
  if (!article) notFound();
  return <HelpArticlePage title="Help Center" content={article.content} isHome />;
}
