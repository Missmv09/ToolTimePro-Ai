'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import DemoLeadCapture from '@/components/demo/DemoLeadCapture';
import { useDemoText } from '@/lib/site-text/use-demo-text';

// --- Demo Data ---
const demoStats = {
  jobsToday: 12,
  revenue: 2900,
  monthRevenue: 47650,
  activeCrew: 8,
  newLeads: 12,
  pendingQuotes: 3,
  unpaidInvoices: 2,
  avgRating: 4.9,
  reviewsThisMonth: 23,
};

const demoJobsEn = [
  { id: '1', customer: 'Maria Santos', service: 'Water Heater Repair', time: '9:00 AM', status: 'active', tech: 'Miguel R.', amount: 285 },
  { id: '2', customer: 'Robert Chen', service: 'Drain Cleaning', time: '10:00 AM', status: 'en_route', tech: 'Carlos M.', amount: 150 },
  { id: '3', customer: 'Steven Wright', service: 'Burst Pipe Repair', time: '11:00 AM', status: 'scheduled', tech: 'David L.', amount: 425 },
  { id: '4', customer: 'Daniel Kim', service: 'Gas Line Repair', time: '2:00 PM', status: 'scheduled', tech: 'Miguel R.', amount: 380 },
];

const demoLeadsEn = [
  { id: '1', name: 'Robert Wilson', service: 'Water softener estimate', time: '10 min ago', source: 'Jenny', sourceIcon: '🎧' },
  { id: '2', name: 'Nicole Adams', service: 'Bathroom repipe quote', time: '1 hour ago', source: 'Website', sourceIcon: '🌐' },
  { id: '3', name: 'James Lee', service: 'Leak repair', time: '3 hours ago', source: 'Phone', sourceIcon: '📞' },
  { id: '4', name: 'Lisa Park', service: 'Yearly maintenance plan', time: '5 hours ago', source: 'Chatbot', sourceIcon: '💬' },
];

const demoCrew = [
  { id: '1', name: 'Miguel R.', status: 'working', job: 'Maria Santos', clockIn: '8:30 AM', breakCompliant: true },
  { id: '2', name: 'Carlos M.', status: 'en_route', job: 'Robert Chen', clockIn: '9:15 AM', breakCompliant: true },
  { id: '3', name: 'David L.', status: 'available', job: null, clockIn: '9:00 AM', breakCompliant: true },
  { id: '4', name: 'James K.', status: 'working', job: 'Jennifer Walsh', clockIn: '9:00 AM', breakCompliant: true },
  { id: '5', name: 'Ricardo S.', status: 'working', job: 'Kevin Park', clockIn: '7:30 AM', breakCompliant: false },
];

const jennyActivityEn = [
  { id: '1', action: 'Answered call', detail: 'Robert Wilson — booked a water softener estimate for Friday', time: '10 min ago', icon: '📞' },
  { id: '2', action: 'Drafted quote', detail: 'Nicole Adams — $2,400 bathroom repipe quote ready to send', time: '1 hr ago', icon: '📝' },
  { id: '3', action: 'Review request', detail: 'John Martinez — 5-star review collected on Google', time: '2 hrs ago', icon: '⭐' },
  { id: '4', action: 'Lead captured', detail: 'Lisa Park, by website chat — wants a yearly maintenance plan', time: '5 hrs ago', icon: '💬' },
];

const recentQuotesEn = [
  { id: '1', customer: 'Nicole Adams', service: 'Bathroom repipe', amount: 2400, status: 'sent', date: 'Today' },
  { id: '2', customer: 'Park Family', service: 'Tankless water heater', amount: 4800, status: 'viewed', date: 'Yesterday' },
  { id: '3', customer: 'Davis Family', service: 'Whole-house repipe', amount: 8500, status: 'signed', date: '2 days ago' },
];

const weeklyRevenueEn = [
  { day: 'Mon', amount: 2100 },
  { day: 'Tue', amount: 3200 },
  { day: 'Wed', amount: 1800 },
  { day: 'Thu', amount: 2900 },
  { day: 'Fri', amount: 3400 },
  { day: 'Sat', amount: 1600 },
  { day: 'Sun', amount: 0 },
];

const complianceAlertsEn = [
  { id: '1', type: 'warning', message: 'Ricardo S. — meal break due by 12:30 PM', action: 'Send reminder' },
  { id: '2', type: 'info', message: 'All worker classifications up to date', action: null },
  { id: '3', type: 'success', message: '3 final pay calculations auto-completed this month', action: null },
];

// navItems labels will be translated inside the component

export default function DashboardDemoPage() {
  const t = useTranslations('demo.dashboard');
  const tx = useDemoText();
  const demoJobs = tx(demoJobsEn);
  const demoLeads = tx(demoLeadsEn);
  const jennyActivity = tx(jennyActivityEn);
  const recentQuotes = tx(recentQuotesEn);
  const weeklyRevenue = tx(weeklyRevenueEn);
  const complianceAlerts = tx(complianceAlertsEn);
  const [activeNav, setActiveNav] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const navItems = [
    { key: 'dashboard', icon: '📊', label: t('navDashboard'), href: '/demo/dashboard' },
    { key: 'jobs', icon: '📋', label: t('navJobsSchedule'), href: '/demo/scheduling' },
    { key: 'dispatch', icon: '🗺️', label: t('navDispatchBoard'), href: '/demo/dispatch' },
    { key: 'quotes', icon: '📝', label: t('navQuotes'), href: '/demo/smart-quote' },
    { key: 'invoices', icon: '💰', label: t('navInvoicing'), href: '/demo/invoicing' },
    { key: 'leads', icon: '👥', label: t('navLeadsCRM'), href: '#' },
    { key: 'crew', icon: '👷', label: t('navTeamWorkers'), href: '/demo/worker' },
    { key: 'routes', icon: '🚗', label: t('navRouteOptimizer'), href: '/demo/route-optimization' },
    { key: 'jenny', icon: '🤖', label: t('navJennyAI'), href: '/demo/phone-receptionist' },
    { key: 'reviews', icon: '⭐', label: t('navReviews'), href: '/demo/reviews' },
    { key: 'shield', icon: '🛡️', label: t('navShield'), href: '/demo/shield' },
    { key: 'booking', icon: '📅', label: t('navOnlineBooking'), href: '/demo/booking' },
    { key: 'quickbooks', icon: '📚', label: t('navQuickBooks'), href: '/demo/quickbooks' },
    { key: 'website', icon: '🌐', label: t('navMyWebsite'), href: '/demo/website' },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
      case 'working':
        return 'bg-green-100 text-green-700';
      case 'en_route':
        return 'bg-blue-100 text-blue-700';
      case 'scheduled':
      case 'available':
        return 'bg-gray-100 text-gray-700';
      case 'break':
        return 'bg-yellow-100 text-yellow-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getQuoteStatusColor = (status: string) => {
    switch (status) {
      case 'signed': return 'bg-green-100 text-green-700';
      case 'viewed': return 'bg-blue-100 text-blue-700';
      case 'sent': return 'bg-yellow-100 text-yellow-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  };

  const maxRevenue = Math.max(...weeklyRevenue.map(d => d.amount));

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Demo Banner */}
      <div className="bg-[#1FE3C4] text-[#0A0C11] py-2 px-4 text-center relative z-50">
        <p className="text-sm font-medium">
          <span className="bg-[#0A0C11] text-white px-2 py-0.5 rounded font-bold mr-2">DEMO</span>
          {t('bannerText')}{' '}
          <Link href="/auth/signup" className="underline font-bold text-[#0A0C11] hover:text-[#0A0C11]">
            {t('startFreeTrial')}
          </Link>
        </p>
      </div>

      <div className="flex">
        {/* Mobile sidebar overlay */}
        {sidebarOpen && (
          <div className="fixed inset-0 bg-black/50 z-40 lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* Sidebar */}
        <aside className={`w-64 bg-white border-r border-gray-200 min-h-[calc(100vh-40px)] fixed lg:sticky top-[40px] z-40 transform transition-transform lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}>
          {/* Logo */}
          <div className="h-16 flex items-center gap-2 px-6 border-b border-gray-200">
            <div className="w-8 h-8 bg-[#1FE3C4] rounded-lg flex items-center justify-center">
              <span className="text-lg">🛠</span>
            </div>
            <span className="font-bold text-xl text-[#0A0C11]">Task Iguana</span>
          </div>

          {/* Company */}
          <div className="px-6 py-3 bg-gray-50 border-b border-gray-200">
            <p className="text-xs text-gray-500">{t('company')}</p>
            <p className="text-sm font-medium text-[#0A0C11]">Blue Oak Plumbing</p>
            <p className="text-xs text-gray-400">{t('elitePlan')}</p>
          </div>

          {/* Navigation */}
          <nav className="p-3 space-y-0.5 overflow-y-auto max-h-[calc(100vh-250px)]">
            {navItems.map((item) => (
              <Link
                key={item.key}
                href={item.href}
                onClick={() => { setActiveNav(item.key); setSidebarOpen(false); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors no-underline text-sm ${
                  activeNav === item.key
                    ? 'bg-[#fef3d6] text-[#0A0C11] font-medium'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                <span className="text-base">{item.icon}</span>
                <span>{item.label}</span>
              </Link>
            ))}
          </nav>

          {/* User */}
          <div className="absolute bottom-0 left-0 w-64 p-4 border-t border-gray-200 bg-white">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-gray-100 rounded-full flex items-center justify-center">
                <span className="text-sm font-medium text-[#0A0C11]">JD</span>
              </div>
              <div>
                <p className="text-sm font-medium text-[#0A0C11]">John Davis</p>
                <p className="text-xs text-gray-500">{t('owner')}</p>
              </div>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="flex-1 p-4 lg:p-8 min-w-0">
          {/* Mobile Header */}
          <div className="lg:hidden mb-6 flex items-center justify-between">
            <button onClick={() => setSidebarOpen(true)} className="p-2 hover:bg-gray-100 rounded-lg">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-[#1FE3C4] rounded-lg flex items-center justify-center">
                <span className="text-sm">🛠</span>
              </div>
              <span className="font-bold text-lg text-[#0A0C11]">Task Iguana</span>
            </div>
            <Link href="/" className="text-sm text-blue-600 font-medium no-underline">{t('exit')}</Link>
          </div>

          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
            <div>
              <h1 className="text-2xl font-bold text-[#0A0C11]">{t('goodMorning')}</h1>
              <p className="text-gray-500">{t('dateSubtitle')}</p>
            </div>
            <div className="flex gap-3 items-center">
              <LanguageSwitcher />
              <Link href="/demo/scheduling" className="px-4 py-2 bg-white border border-gray-200 rounded-lg font-medium text-[#0A0C11] hover:bg-gray-50 no-underline text-sm">
                📅 {t('calendar')}
              </Link>
              <Link href="/demo/dispatch" className="px-4 py-2 bg-white border border-gray-200 rounded-lg font-medium text-[#0A0C11] hover:bg-gray-50 no-underline text-sm">
                🗺️ {t('dispatch')}
              </Link>
              <button className="px-4 py-2 bg-[#1FE3C4] text-[#0A0C11] rounded-lg font-bold hover:bg-[#e6991a] text-sm">
                {t('newJob')}
              </button>
            </div>
          </div>

          {/* Stats Row 1 — Key Business Metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
            <div className="bg-white rounded-xl p-5 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">{t('jobsToday')}</span>
                <span className="text-lg">📋</span>
              </div>
              <div className="text-3xl font-bold text-[#0A0C11]">{demoStats.jobsToday}</div>
              <p className="text-xs text-green-600 mt-1">{t('jobsTodayDetail')}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">{t('todaysRevenue')}</span>
                <span className="text-lg">💰</span>
              </div>
              <div className="text-3xl font-bold text-green-600">${demoStats.revenue.toLocaleString()}</div>
              <p className="text-xs text-gray-400 mt-1">${demoStats.monthRevenue.toLocaleString()} {t('thisMonth')}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">{t('pendingQuotes')}</span>
                <span className="text-lg">📝</span>
              </div>
              <div className="text-3xl font-bold text-[#1FE3C4]">{demoStats.pendingQuotes}</div>
              <p className="text-xs text-blue-600 mt-1">{t('pipelineValue')}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">{t('unpaidInvoices')}</span>
                <span className="text-lg">📨</span>
              </div>
              <div className="text-3xl font-bold text-red-500">{demoStats.unpaidInvoices}</div>
              <p className="text-xs text-gray-400 mt-1">{t('outstanding')}</p>
            </div>
          </div>

          {/* Stats Row 2 — Jenny, Reviews & Crew */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <div className="bg-gradient-to-br from-[#0A0C11] to-[#2d2d4a] rounded-xl p-5 text-white">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-white/70">{t('jennyAiToday')}</span>
                <span className="text-lg">🤖</span>
              </div>
              <div className="text-3xl font-bold">7</div>
              <p className="text-xs text-white/60 mt-1">{t('jennyDetail')}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">{t('reviews')}</span>
                <span className="text-lg">⭐</span>
              </div>
              <div className="text-3xl font-bold text-[#0A0C11]">{demoStats.avgRating}</div>
              <p className="text-xs text-green-600 mt-1">{demoStats.reviewsThisMonth} {t('newThisMonth')}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">{t('activeCrew')}</span>
                <span className="text-lg">👷</span>
              </div>
              <div className="text-3xl font-bold text-[#0A0C11]">{demoStats.activeCrew}</div>
              <p className="text-xs text-gray-400 mt-1">{t('allCompliant')}</p>
            </div>
            <div className="bg-white rounded-xl p-5 border border-gray-200">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-500">{t('newLeads')}</span>
                <span className="text-lg">👥</span>
              </div>
              <div className="text-3xl font-bold text-[#1FE3C4]">{demoStats.newLeads}</div>
              <p className="text-xs text-gray-400 mt-1">{t('newLeadsDetail')}</p>
            </div>
          </div>

          {/* Row: Jenny + Revenue Chart */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Jenny Activity */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-[#0A0C11] to-[#2d2d4a]">
                <div className="flex items-center gap-2">
                  <span className="text-lg">🤖</span>
                  <h2 className="font-bold text-white">{t('jennyLiveActivity')}</h2>
                </div>
                <Link href="/demo/phone-receptionist" className="text-xs text-[#1FE3C4] font-medium no-underline hover:underline">
                  {t('configure')} →
                </Link>
              </div>
              <div className="divide-y divide-gray-100">
                {jennyActivity.map((item) => (
                  <div key={item.id} className="p-4 hover:bg-gray-50">
                    <div className="flex items-start gap-3">
                      <span className="text-xl mt-0.5">{item.icon}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-semibold text-sm text-[#0A0C11]">{item.action}</span>
                          <span className="text-xs text-gray-400 flex-shrink-0 ml-2">{item.time}</span>
                        </div>
                        <p className="text-sm text-gray-600">{item.detail}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-3 bg-gray-50 border-t border-gray-200 text-center">
                <span className="text-xs text-gray-500">{t('jennyMonthSummary', { calls: 156, reviews: 23 })}</span>
              </div>
            </div>

            {/* Weekly Revenue Chart */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="font-bold text-[#0A0C11]">{t('weeklyRevenue')}</h2>
                <span className="text-sm text-gray-400">{t('thisWeek')}</span>
              </div>
              <div className="p-6">
                <div className="flex items-end justify-between gap-3 h-40 mb-4">
                  {weeklyRevenue.map((day) => (
                    <div key={day.day} className="flex-1 flex flex-col items-center gap-2">
                      <span className="text-xs text-gray-500 font-medium">${(day.amount / 1000).toFixed(1)}k</span>
                      <div
                        className="w-full rounded-t-lg transition-all bg-gradient-to-t from-[#1FE3C4] to-[#fcd582]"
                        style={{ height: `${maxRevenue > 0 ? Math.round((day.amount / maxRevenue) * 100) : 0}px`, minHeight: day.amount > 0 ? '8px' : '2px' }}
                      />
                      <span className="text-xs text-gray-500">{day.day}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-4 border-t border-gray-100 flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-500">{t('weekTotal')}</p>
                    <p className="text-2xl font-bold text-[#0A0C11]">$15,000</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-gray-500">{t('vsLastWeek')}</p>
                    <p className="text-sm font-semibold text-green-600">+12.4%</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Row: Today's Jobs + Quotes Pipeline */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* Today's Jobs */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="font-bold text-[#0A0C11]">{t('todaysJobs')}</h2>
                <Link href="/demo/scheduling" className="text-sm text-blue-600 font-medium no-underline hover:underline">{t('viewSchedule')} →</Link>
              </div>
              <div className="divide-y divide-gray-100">
                {demoJobs.map((job) => (
                  <div key={job.id} className="p-4 hover:bg-gray-50">
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="font-semibold text-[#0A0C11] text-sm">{job.customer}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${getStatusColor(job.status)}`}>
                        {tx(`status:${job.status === 'en_route' ? 'en route' : job.status}`)}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mb-1.5">{job.service}</p>
                    <div className="flex items-center justify-between text-xs text-gray-500">
                      <span>⏰ {job.time} &middot; 👷 {job.tech}</span>
                      <span className="font-semibold text-[#0A0C11]">${job.amount}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quotes Pipeline */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="font-bold text-[#0A0C11]">{t('quotesPipeline')}</h2>
                <Link href="/demo/smart-quote" className="text-sm text-blue-600 font-medium no-underline hover:underline">{t('viewAll')} →</Link>
              </div>
              <div className="divide-y divide-gray-100">
                {recentQuotes.map((quote) => (
                  <div key={quote.id} className="p-4 hover:bg-gray-50">
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="font-semibold text-[#0A0C11] text-sm">{quote.customer}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${getQuoteStatusColor(quote.status)}`}>
                        {tx(`status:${quote.status}`)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">{quote.service}</span>
                      <span className="font-bold text-[#0A0C11]">${quote.amount.toLocaleString()}</span>
                    </div>
                    <p className="text-xs text-gray-400 mt-1">{quote.date}</p>
                  </div>
                ))}
              </div>
              <div className="p-3 bg-gray-50 border-t border-gray-200 text-center">
                <span className="text-xs text-gray-500">{t('closeRate')} <strong className="text-green-600">68%</strong> — {t('avgTimeToSign')} <strong>{tx('1.2 days')}</strong></span>
              </div>
            </div>
          </div>

          {/* Row: New Leads + Compliance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
            {/* New Leads */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                <h2 className="font-bold text-[#0A0C11]">{t('newLeadsTitle')}</h2>
                <span className="text-sm text-blue-600 font-medium cursor-pointer">{t('viewCRM')} →</span>
              </div>
              <div className="divide-y divide-gray-100">
                {demoLeads.map((lead) => (
                  <div key={lead.id} className="p-4 hover:bg-gray-50">
                    <div className="flex items-center justify-between mb-1.5">
                      <h3 className="font-semibold text-[#0A0C11] text-sm">{lead.name}</h3>
                      <span className="text-xs text-gray-400">{lead.time}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-gray-600">{lead.service}</span>
                      <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded flex items-center gap-1">
                        {lead.sourceIcon} {lead.source}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Shield Iguana — Compliance */}
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-green-50 to-emerald-50">
                <div className="flex items-center gap-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src="/shield-iguana.svg" alt="" className="w-6 h-6" />
                  <h2 className="font-bold text-[#0A0C11]">{t('toolTimeShield')}</h2>
                </div>
                <Link href="/demo/shield" className="text-sm text-blue-600 font-medium no-underline hover:underline">{t('viewAll')} →</Link>
              </div>
              <div className="divide-y divide-gray-100">
                {complianceAlerts.map((alert) => (
                  <div key={alert.id} className="p-4 hover:bg-gray-50 flex items-start gap-3">
                    <span className="mt-0.5 text-sm">
                      {alert.type === 'warning' ? '⚠️' : alert.type === 'success' ? '✅' : 'ℹ️'}
                    </span>
                    <div className="flex-1">
                      <p className="text-sm text-gray-700">{alert.message}</p>
                      {alert.action && (
                        <button className="text-xs text-blue-600 font-medium mt-1 hover:underline">{t('sendReminder')}</button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
              <div className="p-3 bg-green-50 border-t border-gray-200">
                <div className="flex items-center gap-2">
                  <span className="text-xs">✅</span>
                  <span className="text-xs text-green-700 font-medium">{t('complianceStatus')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Crew Status Table */}
          <div className="bg-white rounded-xl border border-gray-200 overflow-hidden mb-6">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <h2 className="font-bold text-[#0A0C11]">{t('crewStatus')}</h2>
              <div className="flex gap-3">
                <Link href="/demo/dispatch" className="text-sm text-blue-600 font-medium no-underline hover:underline">{t('dispatchBoard')} →</Link>
                <Link href="/demo/route-optimization" className="text-sm text-blue-600 font-medium no-underline hover:underline">{t('routes')} →</Link>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-200 bg-gray-50">
                    <th className="text-left py-3 px-4 font-medium text-gray-500 text-xs">{t('thName')}</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500 text-xs">{t('thStatus')}</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500 text-xs">{t('thCurrentJob')}</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500 text-xs">{t('thClockIn')}</th>
                    <th className="text-left py-3 px-4 font-medium text-gray-500 text-xs">{t('thBreakStatus')}</th>
                    <th className="text-right py-3 px-4 font-medium text-gray-500 text-xs">{t('thActions')}</th>
                  </tr>
                </thead>
                <tbody>
                  {demoCrew.map((worker) => (
                    <tr key={worker.id} className="border-b border-gray-100 hover:bg-gray-50">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm">
                            👷
                          </div>
                          <span className="font-medium text-[#0A0C11] text-sm">{worker.name}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-semibold capitalize ${getStatusColor(worker.status)}`}>
                          {tx(`status:${worker.status === 'en_route' ? 'en route' : worker.status}`)}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-gray-600 text-sm">{worker.job || '—'}</td>
                      <td className="py-3 px-4 text-gray-600 text-sm">{worker.clockIn}</td>
                      <td className="py-3 px-4">
                        {worker.breakCompliant ? (
                          <span className="text-xs text-green-600 font-medium">✓ {t('compliant')}</span>
                        ) : (
                          <span className="text-xs text-amber-600 font-medium">⏰ {t('breakOverdue')}</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button className="text-blue-600 text-xs font-medium mr-3">{t('message')}</button>
                        <button className="text-blue-600 text-xs font-medium">{t('view')}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Feature Quick Links Grid */}
          <div className="mb-6">
            <h2 className="font-bold text-[#0A0C11] mb-4">{t('exploreAllFeatures')}</h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
              {[
                { icon: '🤖', label: t('featureAIPhone'), desc: t('featureAIPhoneDesc'), href: '/demo/phone-receptionist' },
                { icon: '📝', label: t('featureSmartQuoting'), desc: t('featureSmartQuotingDesc'), href: '/demo/smart-quote' },
                { icon: '💰', label: t('featureInvoicing'), desc: t('featureInvoicingDesc'), href: '/demo/invoicing' },
                { icon: '🗺️', label: t('featureDispatch'), desc: t('featureDispatchDesc'), href: '/demo/dispatch' },
                { icon: '🚗', label: t('featureRoutes'), desc: t('featureRoutesDesc'), href: '/demo/route-optimization' },
                { icon: '⭐', label: t('featureReviews'), desc: t('featureReviewsDesc'), href: '/demo/reviews' },
                { icon: '🛡️', label: t('featureShield'), desc: t('featureShieldDesc'), href: '/demo/shield' },
                { icon: '📅', label: t('featureBooking'), desc: t('featureBookingDesc'), href: '/demo/booking' },
                { icon: '👷', label: t('featureWorker'), desc: t('featureWorkerDesc'), href: '/demo/worker' },
                { icon: '📚', label: t('featureQuickBooks'), desc: t('featureQuickBooksDesc'), href: '/demo/quickbooks' },
                { icon: '🌐', label: t('featureWebsite'), desc: t('featureWebsiteDesc'), href: '/demo/website' },
                { icon: '💬', label: t('featureChatbot'), desc: t('featureChatbotDesc'), href: '/demo/chatbot' },
              ].map((feature) => (
                <Link
                  key={feature.label}
                  href={feature.href}
                  className="bg-white rounded-xl p-4 border border-gray-200 hover:border-[#1FE3C4] hover:shadow-md transition-all group no-underline"
                >
                  <span className="text-2xl block mb-2">{feature.icon}</span>
                  <h3 className="font-semibold text-sm text-[#0A0C11] group-hover:text-[#1FE3C4] transition-colors">{feature.label}</h3>
                  <p className="text-xs text-gray-500 mt-0.5">{feature.desc}</p>
                </Link>
              ))}
            </div>
          </div>

          <DemoLeadCapture featureName="Task Iguana Dashboard" source="dashboard_demo" />

          {/* CTA */}
          <div className="bg-gradient-to-r from-[#0A0C11] to-[#2d2d4a] rounded-xl p-6 text-white">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div>
                <h3 className="text-xl font-bold mb-1 text-white">{t('readySmarter')}</h3>
                <p className="text-white/70 text-sm">
                  {t('readySmarterDesc')}
                </p>
              </div>
              <Link
                href="/auth/signup"
                className="px-6 py-3 bg-[#1FE3C4] text-[#0A0C11] rounded-xl font-bold hover:bg-[#e6991a] transition-colors no-underline text-center whitespace-nowrap"
              >
                {t('startFreeTrialCTA')} →
              </Link>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
