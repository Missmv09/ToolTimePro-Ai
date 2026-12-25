'use client';

import Link from 'next/link';
import InterestForm from '@/components/growth/InterestForm';
import Image from 'next/image';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { CORE_TRADES } from '@/lib/core-trades';
import { localize } from '@/lib/site-text/localize';
import tradeNamesEs from '@/lib/site-text/trade-names.es.json';

// Every trade with its own page. The marketing site leads with CORE_TRADES.
const industriesEn = [
  // Outdoor & Property
  { name: 'Landscaping', icon: '🌳', slug: 'landscaping', category: 'Outdoor' },
  { name: 'Lawn Care', icon: '🌱', slug: 'lawn-care', category: 'Outdoor' },
  { name: 'Tree Service', icon: '🌲', slug: 'tree-service', category: 'Outdoor' },
  { name: 'Pool Service', icon: '🏊', slug: 'pool-service', category: 'Outdoor' },
  { name: 'Irrigation & Sprinkler', icon: '💧', slug: 'irrigation', category: 'Outdoor' },
  { name: 'Fencing', icon: '🏗️', slug: 'fencing', category: 'Outdoor' },
  { name: 'Snow Removal', icon: '❄️', slug: 'snow-removal', category: 'Outdoor' },
  { name: 'Pressure Washing', icon: '💦', slug: 'pressure-washing', category: 'Outdoor' },

  // Home Trades
  { name: 'Plumbing', icon: '🔧', slug: 'plumbing', category: 'Trades' },
  { name: 'Electrical', icon: '⚡', slug: 'electrical', category: 'Trades' },
  { name: 'HVAC', icon: '❄️', slug: 'hvac', category: 'Trades' },
  { name: 'Roofing', icon: '🏠', slug: 'roofing', category: 'Trades' },
  { name: 'Painting', icon: '🎨', slug: 'painting', category: 'Trades' },
  { name: 'Flooring', icon: '🪵', slug: 'flooring', category: 'Trades' },
  { name: 'Carpentry', icon: '🪚', slug: 'carpentry', category: 'Trades' },
  { name: 'Drywall', icon: '🧱', slug: 'drywall', category: 'Trades' },
  { name: 'Concrete & Masonry', icon: '🧱', slug: 'concrete', category: 'Trades' },
  { name: 'Welding', icon: '🔥', slug: 'welding', category: 'Trades' },
  { name: 'Sheet Metal', icon: '🏭', slug: 'sheet-metal', category: 'Trades' },
  { name: 'Insulation', icon: '🏗️', slug: 'insulation', category: 'Trades' },
  { name: 'Siding', icon: '🏡', slug: 'siding', category: 'Trades' },

  // Cleaning & Maintenance
  { name: 'House Cleaning', icon: '🧹', slug: 'cleaning', category: 'Cleaning' },
  { name: 'Commercial Cleaning', icon: '🏢', slug: 'commercial-cleaning', category: 'Cleaning' },
  { name: 'Carpet Cleaning', icon: '🧽', slug: 'carpet-cleaning', category: 'Cleaning' },
  { name: 'Window Cleaning', icon: '🪟', slug: 'window-cleaning', category: 'Cleaning' },
  { name: 'Gutter Cleaning', icon: '🍂', slug: 'gutter-cleaning', category: 'Cleaning' },
  { name: 'Chimney Sweep', icon: '🔥', slug: 'chimney-sweep', category: 'Cleaning' },
  { name: 'Janitorial', icon: '🧼', slug: 'janitorial', category: 'Cleaning' },

  // Repair & Install
  { name: 'Handyman', icon: '🛠️', slug: 'handyman', category: 'Repair' },
  { name: 'Appliance Repair', icon: '🔌', slug: 'appliance-repair', category: 'Repair' },
  { name: 'Garage Door', icon: '🚪', slug: 'garage-door', category: 'Repair' },
  { name: 'Locksmith', icon: '🔐', slug: 'locksmith', category: 'Repair' },
  { name: 'Glass & Mirror', icon: '🪞', slug: 'glass-mirror', category: 'Repair' },
  { name: 'Furniture Assembly', icon: '🪑', slug: 'furniture-assembly', category: 'Repair' },
  { name: 'TV Mounting', icon: '📺', slug: 'tv-mounting', category: 'Repair' },

  // Specialty Services
  { name: 'Pest Control', icon: '🐜', slug: 'pest-control', category: 'Specialty' },
  { name: 'Solar Installation', icon: '☀️', slug: 'solar', category: 'Specialty' },
  { name: 'Home Inspection', icon: '🔍', slug: 'home-inspection', category: 'Specialty' },
  { name: 'Septic Service', icon: '🚽', slug: 'septic', category: 'Specialty' },
  { name: 'Security Systems', icon: '🔒', slug: 'security-systems', category: 'Specialty' },
  { name: 'Home Theater', icon: '🎬', slug: 'home-theater', category: 'Specialty' },
  { name: 'Smart Home', icon: '🏠', slug: 'smart-home', category: 'Specialty' },

  // Auto & Mobile
  { name: 'Auto Detailing', icon: '🚗', slug: 'auto-detailing', category: 'Auto' },
  { name: 'Mobile Car Wash', icon: '🚙', slug: 'mobile-car-wash', category: 'Auto' },
  { name: 'Towing', icon: '🚛', slug: 'towing', category: 'Auto' },
  { name: 'Mobile Mechanic', icon: '🔧', slug: 'mobile-mechanic', category: 'Auto' },

  // Moving & Hauling
  { name: 'Moving', icon: '📦', slug: 'moving', category: 'Moving' },
  { name: 'Junk Removal', icon: '🗑️', slug: 'junk-removal', category: 'Moving' },
  { name: 'Delivery Service', icon: '🚚', slug: 'delivery', category: 'Moving' },
  { name: 'Storage', icon: '📦', slug: 'storage', category: 'Moving' },

  // Pet & Personal
  { name: 'Pet Sitting', icon: '🐕', slug: 'pet-sitting', category: 'Personal' },
  { name: 'Dog Walking', icon: '🦮', slug: 'dog-walking', category: 'Personal' },
  { name: 'Pet Grooming', icon: '🐩', slug: 'pet-grooming', category: 'Personal' },
  { name: 'Mobile Grooming', icon: '✂️', slug: 'mobile-grooming', category: 'Personal' },

  // Events & Creative
  { name: 'Photography', icon: '📷', slug: 'photography', category: 'Events' },
  { name: 'Event Planning', icon: '🎉', slug: 'event-planning', category: 'Events' },
  { name: 'Catering', icon: '🍽️', slug: 'catering', category: 'Events' },
  { name: 'DJ Services', icon: '🎧', slug: 'dj-services', category: 'Events' },
];

const categories = ['All', 'Outdoor', 'Trades', 'Cleaning', 'Repair', 'Specialty', 'Auto', 'Moving', 'Personal', 'Events'];

export default function IndustriesPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const t = useTranslations('industries');
  const tradeNames = useLocale() === 'es' ? tradeNamesEs : null;
  const industries = industriesEn.map((industry) => ({ ...industry, name: localize(industry.name, tradeNames) }));

  const filteredIndustries = industries.filter(industry => {
    const matchesSearch = `${industry.name} ${industry.slug}`.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'All' || industry.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });
  // The full list stays folded until someone opens, searches or filters it. The
  // links are always in the HTML, so search engines still reach every trade.
  const isFiltering = searchQuery !== '' || selectedCategory !== 'All';
  const listOpen = showAll || isFiltering;

  return (
    <main className="min-h-screen bg-[#0A0C11]">
      {/* Promo Banner */}
      <div className="bg-[#0A0C11] text-white text-center py-2.5 px-4 text-sm">
        <span className="mr-2">🚀</span>
        {t('promo')}
        <Link href="/auth/signup" className="text-[#1FE3C4] font-semibold ml-2 hover:underline">
          {t('startFreeTrial')}
        </Link>
      </div>

      {/* Navigation */}
      <nav className="sticky top-0 left-0 right-0 bg-[#0A0C11]/90 backdrop-blur-md z-50 border-b border-white/10">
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

          <div className="hidden md:flex items-center gap-6">
            <Link href="/#features" className="text-white/70 font-medium text-base hover:text-white transition-colors no-underline">{t('features')}</Link>
            <Link href="/industries" className="text-[#1FE3C4] font-medium text-base transition-colors no-underline">{t('industriesNav')}</Link>
            <Link href="/pricing" className="text-white/70 font-medium text-base hover:text-white transition-colors no-underline">{t('pricing')}</Link>
            <Link href="/tools" className="text-white/70 font-medium text-base hover:text-white transition-colors no-underline">{t('freeTools')}</Link>
            <span className="text-white/70 text-base flex items-center gap-1">
              📞 (844) 7-IGUANA
            </span>
            <Link
              href="/auth/login"
              className="text-white/70 font-medium text-base hover:text-white transition-colors no-underline"
            >
              {t('login')}
            </Link>
            <LanguageSwitcher />
            <Link
              href="/auth/signup"
              className="bg-[#2E9BFF] text-white px-5 py-2.5 rounded-lg font-semibold text-base shadow-[0_4px_12px_rgba(46,155,255,0.3)] hover:bg-[#1E7FE0] hover:-translate-y-0.5 transition-all no-underline"
            >
              {t('startFreeTrial')}
            </Link>
          </div>

          <button
            className="md:hidden text-white text-2xl bg-transparent border-none cursor-pointer"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-label={t('menu')}
          >
            {mobileMenuOpen ? '✕' : '☰'}
          </button>
        </div>
        {mobileMenuOpen && (
          <div className="md:hidden px-6 pb-6 flex flex-col items-start gap-4">
            <Link href="/#features" className="text-white/70 no-underline">{t('features')}</Link>
            <Link href="/pricing" className="text-white/70 no-underline">{t('pricing')}</Link>
            <Link href="/tools" className="text-white/70 no-underline">{t('freeTools')}</Link>
            <Link href="/auth/login" className="text-white/70 no-underline">{t('login')}</Link>
            <Link href="/auth/signup" className="text-[#1FE3C4] font-semibold no-underline">{t('startFreeTrial')}</Link>
            <LanguageSwitcher />
          </div>
        )}
      </nav>

      {/* Hero Section */}
      <section className="pt-16 pb-12 bg-gradient-to-br from-[#0A0C11] to-[#2d2d44] text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-64 h-64 bg-[#1FE3C4] rounded-full blur-3xl" />
          <div className="absolute bottom-20 right-20 w-96 h-96 bg-blue-500/100 rounded-full blur-3xl" />
        </div>

        <div className="max-w-[1200px] mx-auto px-6 relative z-10 text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm px-4 py-2 rounded-full text-sm font-medium mb-6">
            <span className="text-[#1FE3C4]">✓</span>
            {t('worksForAny')}
          </div>

          <h1 className="text-4xl md:text-5xl font-extrabold mb-4 drop-shadow-lg text-white">
            {t.rich('heroTitle', { highlight: (chunks) => <span className="text-[#1FE3C4]">{chunks}</span> })}
          </h1>
          <p className="text-xl text-white/90 mb-6 max-w-2xl mx-auto">
            {t('heroSubtitle')}
          </p>

          <div className="flex flex-wrap justify-center gap-4">
            <Link
              href="/auth/signup"
              className="px-8 py-4 bg-[#2E9BFF] text-white rounded-xl font-bold shadow-lg hover:bg-[#1E7FE0] transition-all no-underline"
            >
              {t('startFreeTrial')}
            </Link>
            <Link
              href="/demo/dashboard"
              className="px-8 py-4 bg-white/10 text-white rounded-xl font-bold hover:bg-white/20 transition-all no-underline"
            >
              {t('seeDemo')}
            </Link>
          </div>
        </div>
      </section>

      {/* The trades we lead with (hidden once the visitor searches or filters) */}
      {!isFiltering && (
        <section className="py-12 border-b border-white/10">
          <div className="max-w-[1200px] mx-auto px-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {CORE_TRADES.map((trade) => (
                <Link
                  key={trade.slug}
                  href={`/industries/${trade.slug}`}
                  className="bg-gradient-to-br from-[#12151C] to-[#0e1524] rounded-2xl p-8 text-center border-2 border-[#1FE3C4]/30 hover:border-[#1FE3C4] hover:-translate-y-1 transition-all no-underline group"
                >
                  <div className="text-5xl mb-3">{trade.icon}</div>
                  <h2 className="text-lg font-bold text-white group-hover:text-[#1FE3C4] transition-colors">{t(trade.labelKey)}</h2>
                </Link>
              ))}
            </div>
            <div className="text-center mt-8">
              <button
                type="button"
                onClick={() => setShowAll(!showAll)}
                aria-expanded={showAll}
                aria-controls="all-trades"
                className="text-sm text-white/50 hover:text-[#1FE3C4] transition-colors bg-transparent border-none cursor-pointer"
              >
                {showAll ? t('hideAllTrades') : t('showAllTrades')} {showAll ? '↑' : '↓'}
              </button>
            </div>
          </div>
        </section>
      )}

      <div id="all-trades" className={listOpen ? '' : 'hidden'}>
      {/* Search & Filter */}
      <section className="py-8 bg-[#12151C] border-b">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="flex flex-col md:flex-row gap-4 items-center justify-between">
            {/* Search */}
            <div className="relative w-full md:w-96">
              <input
                type="text"
                placeholder={t('searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full px-4 py-3 pl-10 bg-[#0A0C11] text-white placeholder:text-white/40 border border-white/10 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1FE3C4] focus:border-transparent"
              />
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-white/40">🔍</span>
            </div>

            {/* Category Filter */}
            <div className="flex flex-wrap gap-2 justify-center">
              {categories.map((category) => (
                <button
                  key={category}
                  onClick={() => setSelectedCategory(category)}
                  className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${
                    selectedCategory === category
                      ? 'bg-[#1FE3C4] text-[#0A0C11]'
                      : 'bg-white/10 text-white/60 hover:bg-white/20'
                  }`}
                >
                  {t(category.toLowerCase())}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Industries Grid */}
      <section className="py-12">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {filteredIndustries.map((industry) => (
              <Link
                key={industry.slug}
                href={`/industries/${industry.slug}`}
                className="bg-[#12151C] rounded-xl p-4 text-center border-2 border-white/10 hover:border-[#1FE3C4] hover:shadow-lg hover:-translate-y-1 transition-all no-underline group"
              >
                <div className="text-3xl mb-2">{industry.icon}</div>
                <h3 className="text-sm font-semibold text-white group-hover:text-[#1FE3C4] transition-colors">
                  {industry.name}
                </h3>
              </Link>
            ))}
          </div>

          {filteredIndustries.length === 0 && (
            <div className="text-center py-12">
              <p className="text-white/50 text-lg mb-4">{t('noResults', { query: searchQuery })}</p>
              <p className="text-white/40">{t('noResultsSub')}</p>
              <Link
                href="/auth/signup"
                className="inline-block mt-4 px-6 py-3 bg-[#2E9BFF] text-white rounded-xl font-bold no-underline"
              >
                {t('startTrialAnyway')}
              </Link>
            </div>
          )}
        </div>
      </section>

      </div>

      {/* "Don't see yours?" CTA */}
      <section className="py-16 bg-gradient-to-r from-[#1FE3C4] to-[#1E7FE0]">
        <div className="max-w-[800px] mx-auto px-6 text-center">
          <h2 className="text-3xl font-bold text-white mb-4">
            {t('dontSeeYours')}
          </h2>
          <p className="text-white/80 text-lg mb-8">
            {t.rich('dontSeeYoursDesc', { strong: (chunks) => <strong>{chunks}</strong> })}
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/auth/signup"
              className="px-8 py-4 bg-[#0A0C11] text-white rounded-xl font-bold shadow-lg hover:bg-[#2d2d44] transition-all no-underline"
            >
              {t('tryItFree')}
            </Link>
            <Link
              href="/demo/smart-quote"
              className="px-8 py-4 bg-[#12151C] text-white rounded-xl font-bold shadow-lg hover:bg-[#0A0C11] transition-all no-underline"
            >
              {t('seeHowQuoting')}
            </Link>
          </div>
        </div>
      </section>

      {/* Why Task Iguana */}
      <section className="py-16 bg-[#12151C]">
        <div className="max-w-[1200px] mx-auto px-6">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-white mb-4">{t('whyTitle')}</h2>
            <p className="text-white/60 max-w-2xl mx-auto">
              {t('whySubtitle')}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-8">
            <div className="text-center">
              <div className="w-16 h-16 bg-[#0e1524] rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4">
                🎯
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{t('industryAgnostic')}</h3>
              <p className="text-white/60">
                {t('industryAgnosticDesc')}
              </p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-[#0e1524] rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4">
                💰
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{t('halfThePrice')}</h3>
              <p className="text-white/60">
                {t('halfThePriceDesc')}
              </p>
            </div>
            <div className="text-center">
              <div className="w-16 h-16 bg-[#0e1524] rounded-2xl flex items-center justify-center text-3xl mx-auto mb-4">
                🛡️
              </div>
              <h3 className="text-xl font-bold text-white mb-2">{t('complianceBuiltIn')}</h3>
              <p className="text-white/60">
                {t('complianceBuiltInDesc')}
              </p>
            </div>
          </div>
        </div>
      </section>

      <InterestForm source="industry" />

      {/* Footer */}
      <footer className="bg-[#12121f] text-white py-20 px-6">
        <div className="max-w-[1200px] mx-auto">
          <div className="grid md:grid-cols-4 gap-12 mb-12">
            <div className="md:col-span-2">
              <Link href="/" className="inline-block mb-4">
                <Image
                  src="/logo-horizontal-white-08182026.png"
                  alt="Task Iguana"
                  width={180}
                  height={40}
                  className="h-10 w-auto"
                />
              </Link>
              <p className="text-white/50 text-base leading-relaxed max-w-[300px]">
                {t('footerDesc')}
              </p>
            </div>
            <div>
              <h4 className="font-bold text-white text-lg mb-5">{t('product')}</h4>
              <div className="flex flex-col gap-3">
                <Link href="/#features" className="text-white/50 text-base hover:text-[#1FE3C4] transition-colors no-underline">{t('features')}</Link>
                <Link href="/pricing" className="text-white/50 text-base hover:text-[#1FE3C4] transition-colors no-underline">{t('pricing')}</Link>
                <Link href="/#demos" className="text-white/50 text-base hover:text-[#1FE3C4] transition-colors no-underline">{t('demos')}</Link>
                <Link href="/compare" className="text-white/50 text-base hover:text-[#1FE3C4] transition-colors no-underline">{t('comparePlans')}</Link>
              </div>
            </div>
            <div>
              <h4 className="font-bold text-white text-lg mb-5">{t('company')}</h4>
              <div className="flex flex-col gap-3">
                <Link href="/auth/login" className="text-white/50 text-base hover:text-[#1FE3C4] transition-colors no-underline">{t('login')}</Link>
                <Link href="/auth/signup" className="text-white/50 text-base hover:text-[#1FE3C4] transition-colors no-underline">{t('signUp')}</Link>
                <a href="mailto:support@taskiguana.com" className="text-white/50 text-base hover:text-[#1FE3C4] transition-colors no-underline">{t('contact')}</a>
              </div>
            </div>
          </div>
          <div className="border-t border-white/10 pt-8 text-center text-white/40 text-base">
            {t('copyright')}
          </div>
        </div>
      </footer>
    </main>
  );
}
