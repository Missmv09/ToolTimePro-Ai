'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Clock, ArrowRight, Tag } from 'lucide-react';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';

export default function BlogListingPage() {
  const t = useTranslations('blog.list');
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('all');

  useEffect(() => {
    async function fetchPosts() {
      setLoading(true);
      try {
        const params = category !== 'all' ? `?category=${category}` : '';
        const res = await fetch(`/api/platform-blog/${params}`);
        const data = await res.json();
        setPosts(data.posts || []);
      } catch {
        setPosts([]);
      }
      setLoading(false);
    }
    fetchPosts();
  }, [category]);

  const featuredPost = posts.find((p) => p.featured);
  const regularPosts = posts.filter((p) => !p.featured || posts.length <= 1);

  return (
    <div className="min-h-screen bg-[#12151C]">
      {/* Nav */}
      <nav className="sticky top-0 bg-[#0A0C11]/90 backdrop-blur-md z-50 border-b border-white/10">
        <div className="max-w-[1200px] mx-auto px-6 py-4 flex justify-between items-center">
          <Link href="/">
            <Image
              src="/logo-horizontal-white-08182026.png"
              alt="Task Iguana"
              width={180}
              height={40}
              className="h-10 w-auto"
              priority
            />
          </Link>
          <div className="md:hidden"><LanguageSwitcher /></div>
          <div className="hidden md:flex items-center gap-6">
            <Link href="/jenny" className="text-[#1FE3C4] font-semibold hover:text-[#1E7FE0] no-underline">{t('navJennyAi')}</Link>
            <Link href="/#features" className="text-white/60 hover:text-white no-underline">{t('navFeatures')}</Link>
            <Link href="/pricing" className="text-white/60 hover:text-white no-underline">{t('navPricing')}</Link>
            <Link href="/blog" className="text-white font-semibold no-underline">{t('navBlog')}</Link>
            <LanguageSwitcher />
            <Link href="/auth/signup" className="bg-[#2E9BFF] text-white px-5 py-2.5 rounded-lg font-semibold hover:bg-[#1E7FE0] no-underline">
              {t('navStartTrial')}
            </Link>
          </div>
        </div>
      </nav>

      {/* Hero */}
      <div className="bg-gradient-to-br from-[#0A0C11] via-[#2d2d4e] to-[#0A0C11] text-white py-20">
        <div className="max-w-[1200px] mx-auto px-6 text-center">
          <h1 className="text-4xl md:text-5xl font-extrabold mb-4 drop-shadow-lg text-white">{t('title')}</h1>
          <p className="text-xl text-white/90 max-w-2xl mx-auto">
            {t('subtitle')}
          </p>
        </div>
      </div>

      {/* Category filter */}
      <div className="max-w-[1200px] mx-auto px-6 py-6">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: t('allPosts') },
            { id: 'tips', label: t('tipsTricks') },
            { id: 'guides', label: t('guides') },
            { id: 'industry-news', label: t('industryNews') },
            { id: 'product-updates', label: t('productUpdates') },
          ].map((cat) => (
            <button
              key={cat.id}
              onClick={() => setCategory(cat.id)}
              className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                category === cat.id
                  ? 'bg-[#0A0C11] text-white'
                  : 'bg-white/10 text-white/60 hover:bg-gray-200'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="max-w-[1200px] mx-auto px-6 pb-20">
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="rounded-xl border border-white/10 overflow-hidden">
                <div className="h-48 bg-gray-200 animate-pulse" />
                <div className="p-6 space-y-3">
                  <div className="h-4 w-20 bg-gray-200 animate-pulse rounded" />
                  <div className="h-6 w-full bg-gray-200 animate-pulse rounded" />
                  <div className="h-4 w-3/4 bg-white/10 animate-pulse rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center py-20">
            <p className="text-2xl font-bold text-gray-300 mb-2">{t('comingSoon')}</p>
            <p className="text-white/50">{t('comingSoonMessage')}</p>
          </div>
        ) : (
          <>
            {/* Featured post */}
            {featuredPost && posts.length > 1 && (
              <Link href={`/blog/${featuredPost.slug}`} className="block mb-12 no-underline group">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 rounded-2xl border border-white/10 overflow-hidden hover:shadow-lg transition-shadow">
                  <div className="h-64 lg:h-auto bg-gradient-to-br from-[#0A0C11] to-[#2E9BFF] flex items-center justify-center">
                    <span className="text-6xl">📝</span>
                  </div>
                  <div className="p-8 flex flex-col justify-center">
                    <div className="flex items-center gap-3 mb-3">
                      <span className="px-3 py-1 bg-[#2E9BFF]/10 text-[#2E9BFF] rounded-full text-xs font-semibold uppercase">
                        {t('featured')}
                      </span>
                      <span className="text-sm text-white/40 flex items-center gap-1">
                        <Clock size={14} /> {featuredPost.read_time_minutes} {t('minRead')}
                      </span>
                    </div>
                    <h2 className="text-2xl font-bold text-white mb-3 group-hover:text-[#2E9BFF] transition-colors">
                      {featuredPost.title}
                    </h2>
                    <p className="text-white/60 mb-4 line-clamp-3">{featuredPost.excerpt}</p>
                    <span className="text-[#2E9BFF] font-semibold flex items-center gap-1">
                      {t('readMore')} <ArrowRight size={16} />
                    </span>
                  </div>
                </div>
              </Link>
            )}

            {/* Post grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
              {regularPosts.map((post) => (
                <Link
                  key={post.id}
                  href={`/blog/${post.slug}`}
                  className="group rounded-xl border border-white/10 overflow-hidden hover:shadow-lg transition-all no-underline"
                >
                  <div className="h-48 bg-gradient-to-br from-[#0A0C11] to-[#333357] flex items-center justify-center">
                    <span className="text-4xl opacity-50">
                      {post.category === 'tips' ? '💡' : post.category === 'guides' ? '📖' : post.category === 'product-updates' ? '🚀' : '📰'}
                    </span>
                  </div>
                  <div className="p-6">
                    <div className="flex items-center gap-3 mb-3">
                      {post.category && (
                        <span className="px-2 py-0.5 bg-white/10 text-white/60 rounded text-xs font-medium capitalize">
                          {post.category.replace('-', ' ')}
                        </span>
                      )}
                      <span className="text-xs text-white/40 flex items-center gap-1">
                        <Clock size={12} /> {post.read_time_minutes} {t('min')}
                      </span>
                    </div>
                    <h3 className="font-bold text-white text-lg mb-2 group-hover:text-[#2E9BFF] transition-colors line-clamp-2">
                      {post.title}
                    </h3>
                    <p className="text-sm text-white/50 line-clamp-3 mb-4">{post.excerpt}</p>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-white/40">
                        {post.published_at ? new Date(post.published_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                      </span>
                      <span className="text-[#2E9BFF] text-sm font-medium flex items-center gap-1 group-hover:gap-2 transition-all">
                        {t('read')} <ArrowRight size={14} />
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </>
        )}
      </div>

      {/* CTA */}
      <div className="bg-[#0A0C11] py-16">
        <div className="max-w-[800px] mx-auto px-6 text-center">
          <h2 className="text-3xl font-extrabold text-white mb-4 drop-shadow-lg">{t('ctaTitle')}</h2>
          <p className="text-white/90 mb-8">
            {t('ctaSubtitle')}
          </p>
          <Link
            href="/auth/signup"
            className="inline-block bg-[#2E9BFF] text-white px-8 py-3 rounded-lg font-bold text-lg hover:bg-[#1E7FE0] transition-colors no-underline"
          >
            {t('ctaButton')}
          </Link>
        </div>
      </div>
    </div>
  );
}
