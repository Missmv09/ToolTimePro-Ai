import Link from 'next/link';
import HelpMarkdown from '@/components/help/HelpMarkdown';
import { HELP_BASE } from '@/lib/help-links';

export default function HelpArticlePage({ title, content, isHome = false }: { title: string; content: string; isHome?: boolean }) {
  return (
    <div className="min-h-screen bg-[#fafafa]">
      <header className="bg-[#0A0C11] py-8 text-white">
        <div className="mx-auto max-w-[900px] px-6">
          <Link href={isHome ? '/dashboard' : `${HELP_BASE}/`} className="font-bold text-[#1FE3C4] hover:underline">
            &larr; {isHome ? 'Back to dashboard' : 'Help Center'}
          </Link>
          <h1 className="mt-4 text-3xl font-extrabold !text-white">{title}</h1>
        </div>
      </header>
      <main className="mx-auto max-w-[900px] px-6 py-8">
        <article className="rounded-xl bg-white px-6 py-4 leading-relaxed text-[#0A0C11] shadow-sm sm:px-8">
          <HelpMarkdown content={content} />
        </article>
      </main>
    </div>
  );
}
