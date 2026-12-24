import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import HelpArticlePage from '@/components/help/HelpArticlePage';
import { getHelpArticle, getHelpArticles } from '@/lib/help-articles';

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return getHelpArticles().map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const article = getHelpArticle((await params).slug);
  return { title: `${article?.title || 'Help Center'} | Task Iguana` };
}

export default async function HelpArticle({ params }: Props) {
  const article = getHelpArticle((await params).slug);
  if (!article) notFound();
  return <HelpArticlePage title={article.title} content={article.content} />;
}
