'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { localize } from '@/lib/site-text/localize';
import jennyEs from '@/lib/site-text/jenny.es.json';

// Jenny's capabilities
const jennyFeaturesEn = [
  {
    id: 'answers',
    name: 'Jenny Answers',
    icon: '📞',
    tagline: 'Never miss a call — or a text — again',
    description: 'Your 24/7 receptionist that turns missed calls and texts into booked jobs — capturing leads, scheduling, and escalating emergencies, all on your own number while you focus on the job.',
    capabilities: [
      'Answers every call and text instantly, even at 2 AM',
      'Texts customers back and books them by SMS',
      'Captures name, phone, address, and service details',
      'Books appointments directly into your calendar',
      'Works on your own number — or a new one in seconds',
      'Talks to customers in English or Spanish',
    ],
    stats: { value: '24/7', label: 'Call Answering' },
    demoLink: '/demo/phone-receptionist',
    color: 'from-green-500 to-emerald-600',
  },
  {
    id: 'quotes',
    name: 'Jenny Quotes',
    icon: '📝',
    tagline: 'Quotes in seconds, not hours',
    description: 'Describe the job by voice, snap a photo, or type it out — Jenny analyzes the work and generates accurate quotes with market-rate pricing.',
    capabilities: [
      'Voice-to-quote: just describe the job out loud',
      'Photo analysis: snap a pic, get a quote',
      'Automatic line item suggestions',
      'Market rate pricing guidance',
      'E-signature ready quotes',
    ],
    stats: { value: '3', label: 'Ways to Start a Quote' },
    demoLink: '/demo/smart-quote',
    color: 'from-blue-500 to-indigo-600',
  },
  {
    id: 'reviews',
    name: 'Jenny Reviews',
    icon: '⭐',
    tagline: 'More 5-star reviews on autopilot',
    description: 'Jenny automatically requests reviews after completed jobs and writes professional responses to every review — positive or negative.',
    capabilities: [
      'Auto-sends review requests via SMS after jobs',
      'Writes personalized responses to all reviews',
      'Handles negative reviews professionally',
      'Tracks review metrics and trends',
      'Boosts your Google ranking',
    ],
    stats: { value: 'SMS', label: 'Review Requests' },
    demoLink: '/demo/reviews',
    color: 'from-yellow-500 to-orange-500',
  },
  {
    id: 'assistant',
    name: 'Jenny Assistant',
    icon: '💬',
    tagline: 'Your website works 24/7',
    description: 'A smart chatbot on your website that answers customer questions, captures leads, and books appointments while you sleep.',
    capabilities: [
      'Answers FAQs about your services',
      'Captures lead info automatically',
      'Books appointments in real-time',
      'Sends you instant lead notifications',
      'Works on any device, any time',
    ],
    stats: { value: '24/7', label: 'Lead Capture' },
    demoLink: '/demo/chatbot',
    color: 'from-purple-500 to-pink-500',
  },
  {
    id: 'compliance',
    name: 'Jenny Compliance',
    icon: '⚖️',
    tagline: 'Stay legal, stay protected',
    description: 'Get answers to labor law questions for CA, TX, FL, NY, and IL. Jenny knows wage rules, break requirements, worker classification, and more.',
    capabilities: [
      'Labor law guidance for five states',
      'Wage and overtime calculations',
      'Meal and rest break compliance',
      'Worker classification help, including AB5',
      'Final pay requirements',
    ],
    stats: { value: '5', label: 'States Covered' },
    demoLink: '/demo/shield',
    color: 'from-red-500 to-rose-600',
  },
  {
    id: 'setup',
    name: 'Jenny Setup',
    icon: '🚀',
    tagline: 'Get started in minutes',
    description: 'When you sign up, Jenny helps create your business profile — generating taglines, service descriptions, and getting you ready to go.',
    capabilities: [
      'Generates business taglines',
      'Suggests service descriptions',
      'Creates professional content',
      'Tailored to your industry',
      'Ready in minutes, not days',
    ],
    stats: { value: '14', label: 'Days Free, No Card' },
    demoLink: '/auth/signup',
    color: 'from-teal-500 to-cyan-500',
  },
];

// Comparison with competitors
const competitorComparisonEn = [
  { feature: '24/7 Phone Receptionist', jenny: true, jobber: '$99/mo extra', housecall: 'Paid add-on, English only' },
  { feature: 'Two-Way SMS Inbox + Auto-Reply', jenny: true, jobber: 'Limited', housecall: 'Inbox only, no auto-reply' },
  { feature: 'Missed-Call Text-Back', jenny: true, jobber: false, housecall: false },
  { feature: 'Customer Win-Back Campaigns', jenny: true, jobber: false, housecall: 'Paid marketing add-on' },
  { feature: 'Instant Quote Generation', jenny: true, jobber: false, housecall: false },
  { feature: 'Automatic Review Responses', jenny: true, jobber: false, housecall: false },
  { feature: '24/7 Lead Capture Chatbot', jenny: true, jobber: false, housecall: false },
  { feature: 'Compliance Assistant', jenny: true, jobber: false, housecall: false },
  { feature: 'Voice-to-Quote', jenny: true, jobber: false, housecall: false },
  { feature: 'Photo Quote Analysis', jenny: true, jobber: false, housecall: false },
  { feature: 'English and Spanish', jenny: true, jobber: 'Limited', housecall: false },
];

export default function JennyPage() {
  const dictionary = useLocale() === 'es' ? jennyEs : null;
  const jennyFeatures = localize(jennyFeaturesEn, dictionary);
  const competitorComparison = localize(competitorComparisonEn, dictionary);
  const [activeFeature, setActiveFeature] = useState(jennyFeatures[0]);
  const t = useTranslations('misc.jenny');

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero Section */}
      <section className="bg-gradient-to-br from-[#0A0C11] via-[#2d2d44] to-[#0A0C11] text-white relative overflow-hidden">
        {/* Background Pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 text-[200px] font-bold text-white/5">867</div>
          <div className="absolute bottom-20 right-20 text-[200px] font-bold text-white/5">5309</div>
        </div>

        <div className="max-w-6xl mx-auto px-4 py-20 relative z-10">
          <div className="flex items-center justify-between mb-8">
            <Link href="/" className="text-white/90 hover:text-white text-sm inline-flex items-center gap-1">
              &larr; {t('backToHome')}
            </Link>
            <LanguageSwitcher />
          </div>

          <div className="grid lg:grid-cols-2 gap-12 items-center mt-8">
            <div>
              <div className="inline-flex items-center gap-2 bg-[#1FE3C4]/20 px-4 py-2 rounded-full text-[#1FE3C4] font-semibold text-sm mb-6">
                <span className="w-2 h-2 bg-[#1FE3C4] rounded-full animate-pulse"></span>
                {t('badge')}
              </div>

              <h1 className="text-5xl lg:text-6xl font-extrabold mb-6 leading-tight text-white">
                {t('heroTitle')} <span className="text-[#1FE3C4]">Jenny</span>
              </h1>

              <p className="text-xl text-white/90 mb-4 leading-relaxed">
                {t('heroDescription')}
              </p>

              <p className="text-lg text-white/80 mb-8">
                {t('heroSubtext')}
              </p>

              <div className="flex flex-wrap gap-4">
                <Link
                  href="/pricing"
                  className="bg-[#1FE3C4] text-[#0A0C11] px-8 py-4 rounded-xl font-bold text-lg hover:bg-[#e6991a] transition-all hover:-translate-y-1 shadow-lg shadow-[#1FE3C4]/25 no-underline"
                >
                  {t('ctaFree')} &rarr;
                </Link>
                <Link
                  href="#features"
                  className="border-2 border-white/30 text-white px-8 py-4 rounded-xl font-bold hover:bg-white/10 transition-colors no-underline"
                >
                  {t('ctaSeeFeatures')}
                </Link>
              </div>

              <p className="text-white/70 text-sm mt-6">
                {t('freeNote')} &bull; {t('trialNote')} &bull; {t('jobberNote')}
              </p>
            </div>

            {/* Jenny Avatar/Visual */}
            <div className="hidden lg:flex justify-center">
              <div className="relative">
                <div className="w-80 h-80 bg-gradient-to-br from-[#1FE3C4] to-[#e6991a] rounded-full flex items-center justify-center shadow-2xl shadow-[#1FE3C4]/20">
                  <div className="text-center">
                    <div className="text-8xl mb-4">🎧</div>
                    <div className="text-3xl font-bold text-[#0A0C11]">Jenny</div>
                    <div className="text-[#0A0C11]/70 font-medium">{t('alwaysOnDuty')}</div>
                  </div>
                </div>

                {/* Floating capability badges */}
                <div className="absolute -top-4 -left-4 bg-white rounded-xl px-4 py-2 shadow-lg animate-bounce">
                  <span className="text-2xl">📞</span>
                  <span className="ml-2 font-semibold text-[#0A0C11]">{t('answeringCalls')}</span>
                </div>
                <div className="absolute top-1/4 -right-8 bg-white rounded-xl px-4 py-2 shadow-lg animate-bounce" style={{ animationDelay: '0.5s' }}>
                  <span className="text-2xl">📝</span>
                  <span className="ml-2 font-semibold text-[#0A0C11]">{t('writingQuote')}</span>
                </div>
                <div className="absolute -bottom-4 left-1/4 bg-white rounded-xl px-4 py-2 shadow-lg animate-bounce" style={{ animationDelay: '1s' }}>
                  <span className="text-2xl">⭐</span>
                  <span className="ml-2 font-semibold text-[#0A0C11]">{t('newReviews')}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stats Bar */}
      <section className="bg-white border-b border-gray-100">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-8 text-center">
            <div>
              <div className="text-4xl font-bold text-[#0A0C11]">3</div>
              <div className="text-gray-500 mt-1">{t('flexibleTiers')}</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-[#0A0C11]">24/7</div>
              <div className="text-gray-500 mt-1">{t('alwaysAvailable')}</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-[#00c853]">$0</div>
              <div className="text-gray-500 mt-1">{t('jennyLiteIncluded')}</div>
            </div>
            <div>
              <div className="text-4xl font-bold text-[#0A0C11]">$49</div>
              <div className="text-gray-500 mt-1">{t('cheaperThanJobber')}</div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="py-20">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-16">
            <span className="inline-block bg-[#fef3d6] px-4 py-2 rounded-full text-sm font-bold text-[#0A0C11] mb-4">
              {t('featuresTagline')}
            </span>
            <h2 className="text-4xl font-extrabold text-[#0A0C11] mb-4">
              {t('featuresTitle')}
            </h2>
            <p className="text-xl text-gray-600 max-w-2xl mx-auto">
              {t('featuresSubtitle')}
            </p>
          </div>

          {/* Feature Tabs */}
          <div className="flex flex-wrap justify-center gap-3 mb-12">
            {jennyFeatures.map((feature) => (
              <button
                key={feature.id}
                onClick={() => setActiveFeature(feature)}
                className={`flex items-center gap-2 px-5 py-3 rounded-xl font-semibold transition-all ${
                  activeFeature.id === feature.id
                    ? 'bg-[#0A0C11] text-white shadow-lg'
                    : 'bg-white text-gray-600 border border-gray-200 hover:border-[#1FE3C4]'
                }`}
              >
                <span className="text-xl">{feature.icon}</span>
                {feature.name}
              </button>
            ))}
          </div>

          {/* Active Feature Detail */}
          <div className="bg-white rounded-3xl shadow-xl overflow-hidden border border-gray-100">
            <div className={`bg-gradient-to-r ${activeFeature.color} p-8 text-white`}>
              <div className="flex items-center gap-4 mb-4">
                <div className="text-5xl">{activeFeature.icon}</div>
                <div>
                  <h3 className="text-3xl font-bold text-white">{activeFeature.name}</h3>
                  <p className="text-white/80 text-lg">{activeFeature.tagline}</p>
                </div>
                <div className="ml-auto text-right">
                  <div className="text-4xl font-bold">{activeFeature.stats.value}</div>
                  <div className="text-white/70">{activeFeature.stats.label}</div>
                </div>
              </div>
            </div>

            <div className="p-8">
              <p className="text-xl text-gray-700 mb-8">{activeFeature.description}</p>

              <div className="grid md:grid-cols-2 gap-8">
                <div>
                  <h4 className="font-bold text-[#0A0C11] mb-4 flex items-center gap-2">
                    <span className="w-8 h-8 bg-[#00c853] text-white rounded-lg flex items-center justify-center text-sm">✓</span>
                    {t('whatJennyDoes')}
                  </h4>
                  <ul className="space-y-3">
                    {activeFeature.capabilities.map((cap, index) => (
                      <li key={index} className="flex items-start gap-3">
                        <span className="text-[#00c853] mt-1">✓</span>
                        <span className="text-gray-700">{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col justify-center items-center bg-gray-50 rounded-2xl p-8">
                  <p className="text-gray-500 mb-4">{t('seeInAction', { name: activeFeature.name })}</p>
                  <Link
                    href={activeFeature.demoLink}
                    className="bg-[#0A0C11] text-white px-8 py-4 rounded-xl font-bold hover:bg-[#2d2d44] transition-colors no-underline inline-flex items-center gap-2"
                  >
                    {t('tryDemo')} &rarr;
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* All Features Grid */}
      <section className="py-20 bg-[#0A0C11]">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-12">
            <h2 className="text-3xl font-bold text-white mb-4">{t('tryEachFeature')}</h2>
            <p className="text-white/80">{t('tryEachFeatureSubtitle')}</p>
          </div>

          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {jennyFeatures.map((feature) => (
              <Link
                key={feature.id}
                href={feature.demoLink}
                className="group bg-white/5 hover:bg-white/10 border border-white/10 hover:border-[#1FE3C4] rounded-2xl p-6 transition-all hover:-translate-y-1 no-underline"
              >
                <div className="flex items-center gap-4 mb-4">
                  <div className={`w-14 h-14 bg-gradient-to-br ${feature.color} rounded-xl flex items-center justify-center text-2xl`}>
                    {feature.icon}
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-white">{feature.name}</h3>
                    <p className="text-white/80 text-sm">{feature.tagline}</p>
                  </div>
                </div>
                <p className="text-white/90 text-sm mb-4 line-clamp-2">{feature.description}</p>
                <span className="text-[#1FE3C4] font-semibold text-sm group-hover:underline">
                  {t('tryDemo')} &rarr;
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison Section */}
      <section className="py-20 bg-gray-50">
        <div className="max-w-4xl mx-auto px-4">
          <div className="text-center mb-12">
            <span className="inline-block bg-[#fef3d6] px-4 py-2 rounded-full text-sm font-bold text-[#0A0C11] mb-4">
              {t('comparisonTagline')}
            </span>
            <h2 className="text-3xl font-bold text-[#0A0C11] mb-4">
              {t('comparisonTitle')}
            </h2>
            <p className="text-gray-600">
              {t('comparisonSubtitle')}
            </p>
          </div>

          <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
            <table className="w-full">
              <thead>
                <tr className="bg-[#0A0C11] text-white">
                  <th className="text-left p-4 font-semibold">{t('feature')}</th>
                  <th className="text-center p-4 font-semibold">
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-[#1FE3C4]">Jenny</span>
                      <span className="text-xs bg-[#00c853] text-white px-2 py-0.5 rounded-full">{t('liteIncludedFree')}</span>
                    </div>
                  </th>
                  <th className="text-center p-4 font-semibold">Jobber</th>
                  <th className="text-center p-4 font-semibold">HouseCall Pro</th>
                </tr>
              </thead>
              <tbody>
                {competitorComparison.map((row, index) => (
                  <tr key={index} className={index % 2 === 0 ? 'bg-gray-50' : 'bg-white'}>
                    <td className="p-4 text-gray-700 font-medium">{row.feature}</td>
                    <td className="p-4 text-center">
                      {row.jenny === true ? (
                        <span className="text-2xl text-[#00c853]">✓</span>
                      ) : (
                        <span className="text-gray-400">{row.jenny}</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {row.jobber === true ? (
                        <span className="text-2xl text-[#00c853]">✓</span>
                      ) : row.jobber === false ? (
                        <span className="text-2xl text-red-400">✗</span>
                      ) : (
                        <span className="text-gray-500 text-sm">{row.jobber}</span>
                      )}
                    </td>
                    <td className="p-4 text-center">
                      {row.housecall === true ? (
                        <span className="text-2xl text-[#00c853]">✓</span>
                      ) : row.housecall === false ? (
                        <span className="text-2xl text-red-400">✗</span>
                      ) : (
                        <span className="text-gray-500 text-sm">{row.housecall}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-center text-gray-500 text-sm mt-6">
            {t('jobberAiNote')}
          </p>
        </div>
      </section>

      {/* 867-5309 Section */}
      <section className="py-20 bg-[#1FE3C4]">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <div className="text-6xl mb-6">🎵</div>
          <h2 className="text-4xl font-extrabold text-[#0A0C11] mb-4">
            {t('songTitle')}
          </h2>
          <p className="text-xl text-[#0A0C11]/80 mb-8 max-w-2xl mx-auto">
            {t('songDescription')}
          </p>
          <p className="text-lg text-[#0A0C11]/60 font-medium">
            {t('songQuote')}
          </p>
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-20 bg-[#0A0C11]">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <h2 className="text-4xl font-extrabold text-white mb-6">
            {t('readyToMeet')}
          </h2>
          <p className="text-xl text-white/70 mb-8 max-w-2xl mx-auto">
            {t('readyDescription')}
          </p>

          <div className="bg-white/10 rounded-2xl p-6 mb-8 max-w-lg mx-auto">
            <div className="text-white/60 text-sm mb-4">{t('jennyTiers')}</div>
            <div className="grid grid-cols-3 gap-4 text-center">
              <div>
                <div className="text-[#00c853] text-2xl font-bold">{t('free')}</div>
                <div className="text-white/60 text-sm">{t('jennyLite')}</div>
                <div className="text-white/40 text-xs">{t('includedInAllPlans')}</div>
              </div>
              <div>
                <div className="text-[#1FE3C4] text-2xl font-bold">$49</div>
                <div className="text-white/60 text-sm">{t('jennyPro')}</div>
                <div className="text-white/40 text-xs">{t('phoneSms')}</div>
              </div>
              <div>
                <div className="text-[#1FE3C4] text-2xl font-bold">$79</div>
                <div className="text-white/60 text-sm">{t('execAdmin')}</div>
                <div className="text-white/40 text-xs">{t('hrCompliance')}</div>
              </div>
            </div>
            <div className="text-white/40 text-sm mt-4">{t('jobberPrice')}</div>
          </div>

          <div className="flex flex-wrap justify-center gap-4 mb-8">
            <Link
              href="/pricing"
              className="bg-[#1FE3C4] text-[#0A0C11] px-10 py-5 rounded-xl font-bold text-lg hover:bg-[#e6991a] transition-all hover:-translate-y-1 shadow-lg shadow-[#1FE3C4]/25 no-underline"
            >
              {t('addJenny')} &rarr;
            </Link>
            <Link
              href="/auth/signup"
              className="border-2 border-white/30 text-white px-10 py-5 rounded-xl font-bold hover:bg-white/10 transition-colors no-underline"
            >
              {t('startFreeTrial')}
            </Link>
          </div>

          <div className="flex justify-center gap-8 text-white/50 text-sm flex-wrap">
            <span>✓ {t('trialFree')}</span>
            <span>✓ {t('noCreditCard')}</span>
            <span>✓ {t('cancelAnytime')}</span>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#12121f] text-white py-12 px-4">
        <div className="max-w-6xl mx-auto text-center">
          <p className="text-white/40 text-sm">
            &copy; {t('copyright')}
          </p>
          <div className="flex justify-center gap-6 mt-4">
            <Link href="/" className="text-white/60 hover:text-[#1FE3C4] text-sm no-underline">{t('home')}</Link>
            <Link href="/pricing" className="text-white/60 hover:text-[#1FE3C4] text-sm no-underline">{t('pricing')}</Link>
            <Link href="/compare" className="text-white/60 hover:text-[#1FE3C4] text-sm no-underline">{t('comparePlans')}</Link>
            <Link href="/auth/signup" className="text-white/60 hover:text-[#1FE3C4] text-sm no-underline">{t('signUp')}</Link>
          </div>
          <div className="mt-6 text-[#1FE3C4] text-sm">
            ★ {t('womenOwned')}
          </div>
        </div>
      </footer>
    </div>
  );
}
