'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import DemoLeadCapture from '@/components/demo/DemoLeadCapture';
import { useDemoText } from '@/lib/site-text/use-demo-text';

// Demo invoice data
const demoInvoicesEn = [
  { id: 'INV-1042', customer: 'Maria Santos', amount: 285, status: 'pending', date: '2027-01-07', service: 'Water Heater Repair' },
  { id: 'INV-1041', customer: 'John Martinez', amount: 150, status: 'paid', date: '2027-01-06', service: 'Drain Cleaning' },
  { id: 'INV-1040', customer: 'Sarah Chen', amount: 175, status: 'paid', date: '2027-01-05', service: 'Leak Repair' },
  { id: 'INV-1039', customer: 'Emily Davis', amount: 165, status: 'overdue', date: '2026-12-18', service: 'Toilet Repair' },
  { id: 'INV-1038', customer: 'Robert Wilson', amount: 325, status: 'paid', date: '2027-01-04', service: 'Garbage Disposal Install' },
];

const demoStats = {
  outstanding: 450,
  paidThisMonth: 650,
  overdueCount: 1,
  avgPayTime: 3.2,
};

export default function InvoicingDemoPage() {
  const t = useTranslations('demo.invoicing');
  const tx = useDemoText();
  const locale = useLocale();
  const demoInvoices = tx(demoInvoicesEn);
  const [selectedInvoice, setSelectedInvoice] = useState<typeof demoInvoices[0] | null>(null);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-green-100 text-green-700';
      case 'pending':
        return 'bg-yellow-100 text-yellow-700';
      case 'overdue':
        return 'bg-red-100 text-red-700';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const formatDate = (dateStr: string): string => {
    const date = new Date(dateStr + 'T00:00:00');
    return date.toLocaleDateString(locale, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  return (
    <main className="min-h-screen bg-[#fafafa]">
      {/* Demo Banner */}
      <div className="bg-[#0A0C11] text-white py-3 px-4 text-center">
        <p className="text-sm">
          <span className="bg-[#1FE3C4] text-[#0A0C11] px-2 py-0.5 rounded font-bold mr-2">
            DEMO
          </span>
          {t('bannerText')}{' '}
          <Link href="/auth/signup" className="text-[#1FE3C4] underline">
            {t('bannerSignUp')}
          </Link>{' '}
          {t('bannerSuffix')}
        </p>
      </div>

      {/* Header */}
      <div className="bg-gradient-to-r from-[#0A0C11] to-[#2d2d4a] text-white">
        <div className="max-w-6xl mx-auto px-4 py-8">
          <Link href="/" className="text-white/70 hover:text-white text-sm mb-4 inline-block">
            ← {t('backToHome')}
          </Link>
          <div className="flex items-center gap-3 mb-2">
            <span className="text-4xl">💰</span>
            <h1 className="text-3xl font-bold text-white">{t('title')}</h1>
            <div className="ml-auto"><LanguageSwitcher /></div>
          </div>
          <p className="text-white/80">{t('subtitle')}</p>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <div className="text-sm text-gray-500 mb-1">{t('outstanding')}</div>
            <div className="text-3xl font-bold text-[#1FE3C4]">${demoStats.outstanding}</div>
            <div className="text-xs text-gray-400">{t('awaitingPayment')}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <div className="text-sm text-gray-500 mb-1">{t('paidThisMonth')}</div>
            <div className="text-3xl font-bold text-green-600">${demoStats.paidThisMonth}</div>
            <div className="text-xs text-gray-400">{t('collected')}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <div className="text-sm text-gray-500 mb-1">{t('overdue')}</div>
            <div className="text-3xl font-bold text-red-600">{demoStats.overdueCount}</div>
            <div className="text-xs text-gray-400">{t('invoices')}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-6">
            <div className="text-sm text-gray-500 mb-1">{t('avgPayTime')}</div>
            <div className="text-3xl font-bold text-[#0A0C11]">{demoStats.avgPayTime}</div>
            <div className="text-xs text-gray-400">{t('days')}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Invoice List */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                <h3 className="font-semibold text-[#0A0C11]">{t('recentInvoices')}</h3>
                <button className="px-4 py-2 bg-[#1FE3C4] text-[#0A0C11] rounded-lg font-semibold text-sm hover:bg-[#e6991a] transition-colors">
                  {t('newInvoice')}
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 font-medium text-gray-500 text-sm">{t('thInvoice')}</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-500 text-sm">{t('thCustomer')}</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-500 text-sm">{t('thService')}</th>
                      <th className="text-left py-3 px-4 font-medium text-gray-500 text-sm">{t('thDate')}</th>
                      <th className="text-right py-3 px-4 font-medium text-gray-500 text-sm">{t('thAmount')}</th>
                      <th className="text-center py-3 px-4 font-medium text-gray-500 text-sm">{t('thStatus')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {demoInvoices.map((invoice) => (
                      <tr
                        key={invoice.id}
                        className="border-b border-gray-100 hover:bg-gray-50 cursor-pointer"
                        onClick={() => setSelectedInvoice(invoice)}
                      >
                        <td className="py-3 px-4 font-medium text-[#0A0C11]">{invoice.id}</td>
                        <td className="py-3 px-4 text-gray-700">{invoice.customer}</td>
                        <td className="py-3 px-4 text-gray-600 text-sm">{invoice.service}</td>
                        <td className="py-3 px-4 text-gray-600 text-sm">{formatDate(invoice.date)}</td>
                        <td className="py-3 px-4 text-right font-semibold text-[#0A0C11]">
                          ${invoice.amount}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`inline-block px-3 py-1 rounded-full text-xs font-semibold capitalize ${getStatusColor(
                              invoice.status
                            )}`}
                          >
                            {tx(`status:${invoice.status}`)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Features */}
            <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-6">
              {[
                { icon: '💳', label: t('acceptCards'), desc: t('acceptCardsDesc') },
                { icon: '🔄', label: t('autoReminders'), desc: t('autoRemindersDesc') },
                { icon: '📧', label: t('emailInvoices'), desc: t('emailInvoicesDesc') },
                { icon: '📱', label: t('mobilePayments'), desc: t('mobilePaymentsDesc') },
                { icon: '🧾', label: t('professionalPDFs'), desc: t('professionalPDFsDesc') },
                { icon: '📊', label: t('reports'), desc: t('reportsDesc') },
              ].map((feature) => (
                <div
                  key={feature.label}
                  className="bg-white rounded-xl border border-gray-200 p-4 text-center"
                >
                  <span className="text-2xl block mb-2">{feature.icon}</span>
                  <div className="font-semibold text-[#0A0C11] text-sm">{feature.label}</div>
                  <div className="text-xs text-gray-500">{feature.desc}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Sidebar - Invoice Preview */}
          <div className="space-y-6">
            {selectedInvoice ? (
              <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
                <div className="p-4 border-b border-gray-200 bg-gray-50 flex items-center justify-between">
                  <h3 className="font-semibold text-[#0A0C11]">{t('invoicePreview')}</h3>
                  <button
                    onClick={() => setSelectedInvoice(null)}
                    className="text-gray-400 hover:text-gray-600"
                  >
                    ✕
                  </button>
                </div>
                <div className="p-6">
                  <div className="flex justify-between items-start mb-6">
                    <div>
                      <div className="text-2xl font-bold text-[#0A0C11]">{selectedInvoice.id}</div>
                      <div className="text-sm text-gray-500">{formatDate(selectedInvoice.date)}</div>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${getStatusColor(
                        selectedInvoice.status
                      )}`}
                    >
                      {tx(`status:${selectedInvoice.status}`)}
                    </span>
                  </div>

                  <div className="space-y-4 mb-6">
                    <div>
                      <div className="text-xs text-gray-500 uppercase">{t('billTo')}</div>
                      <div className="font-semibold text-[#0A0C11]">{selectedInvoice.customer}</div>
                    </div>
                    <div>
                      <div className="text-xs text-gray-500 uppercase">{tx('Service')}</div>
                      <div className="text-[#0A0C11]">{selectedInvoice.service}</div>
                    </div>
                  </div>

                  <div className="border-t border-gray-200 pt-4">
                    <div className="flex justify-between items-center">
                      <span className="text-gray-600">{t('totalDue')}</span>
                      <span className="text-2xl font-bold text-[#0A0C11]">
                        ${selectedInvoice.amount}
                      </span>
                    </div>
                  </div>

                  <div className="mt-6 space-y-2">
                    {selectedInvoice.status === 'pending' && (
                      <button className="w-full py-3 bg-[#1FE3C4] text-[#0A0C11] rounded-xl font-semibold hover:bg-[#e6991a] transition-colors">
                        {t('sendReminder')}
                      </button>
                    )}
                    {selectedInvoice.status === 'overdue' && (
                      <button className="w-full py-3 bg-red-500 text-white rounded-xl font-semibold hover:bg-red-600 transition-colors">
                        {t('sendFinalNotice')}
                      </button>
                    )}
                    <button className="w-full py-3 border border-gray-300 text-[#0A0C11] rounded-xl font-semibold hover:bg-gray-50 transition-colors">
                      {t('downloadPDF')}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-xl border border-gray-200 p-6 text-center">
                <span className="text-4xl block mb-3">📄</span>
                <h3 className="font-semibold text-[#0A0C11] mb-2">{t('invoicePreview')}</h3>
                <p className="text-sm text-gray-500">{t('clickToSee')}</p>
              </div>
            )}

            {/* Payment Methods */}
            <div className="bg-gradient-to-br from-[#0A0C11] to-[#2d2d4a] rounded-xl p-6 text-white">
              <h3 className="font-semibold mb-4 text-white">{t('acceptedPaymentMethods')}</h3>
              <div className="flex gap-3 mb-4">
                <div className="bg-white/10 rounded-lg px-3 py-2 text-sm font-medium">💳 {t('creditCard')}</div>
                <div className="bg-white/10 rounded-lg px-3 py-2 text-sm font-medium">📱 {t('ach')}</div>
                <div className="bg-white/10 rounded-lg px-3 py-2 text-sm font-medium">💵 {t('venmo')}</div>
              </div>
              <p className="text-white/70 text-sm">
                {t('paymentDesc')}
              </p>
            </div>

            {/* CTA */}
            <div className="bg-[#fef3d6] rounded-xl p-6 text-center">
              <h3 className="font-bold text-[#0A0C11] mb-2">{t('getPaidFaster')}</h3>
              <p className="text-sm text-[#5c5c70] mb-4">
                {t('getPaidFasterDesc')}
              </p>
              <Link
                href="/auth/signup"
                className="inline-block px-6 py-3 bg-[#0A0C11] text-white rounded-xl font-semibold hover:bg-[#2d2d4a] transition-colors no-underline"
              >
                {t('startFreeTrial')} →
              </Link>
            </div>
          </div>
        </div>

        <DemoLeadCapture featureName="Invoicing & Payments" source="invoicing_demo" />

        {/* Bottom CTA */}
        <div className="mt-12 bg-gradient-to-r from-[#0A0C11] to-[#2d2d4a] rounded-2xl p-8 text-center text-white">
          <h2 className="text-2xl font-bold mb-4 text-white">{t('stopChasing')}</h2>
          <p className="text-white/80 mb-6 max-w-2xl mx-auto">
            {t('stopChasingDesc')}
          </p>
          <div className="flex flex-wrap justify-center gap-4">
            <Link
              href="/auth/signup"
              className="px-8 py-4 bg-[#1FE3C4] text-[#0A0C11] rounded-xl font-bold hover:bg-[#e6991a] transition-colors no-underline"
            >
              {t('getStartedFree')}
            </Link>
            <Link
              href="/demo/smart-quote"
              className="px-8 py-4 border-2 border-white text-white rounded-xl font-semibold hover:bg-white/10 transition-colors no-underline"
            >
              {t('seeQuotingDemo')} →
            </Link>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="border-t border-gray-200 py-6 mt-8">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <p className="text-sm text-[#5c5c70]">
            {t('poweredBy')}{' '}
            <Link href="/" className="text-[#1FE3C4] font-medium no-underline hover:underline">
              Task Iguana
            </Link>
          </p>
        </div>
      </footer>
    </main>
  );
}
