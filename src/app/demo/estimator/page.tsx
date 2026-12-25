'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import DemoLeadCapture from '@/components/demo/DemoLeadCapture';
import { useDemoText } from '@/lib/site-text/use-demo-text';
import {
  Calculator,
  DollarSign,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CheckCircle,
  Percent,
} from 'lucide-react';

// Demo trades. Each one has its own sample job below.
const tradesEn = [
  { id: 'plumbing', icon: '🔧', name: 'Plumbing', desc: 'Pipes & fixtures' },
  { id: 'electrical', icon: '⚡', name: 'Electrical', desc: 'Wiring & fixtures' },
  { id: 'painting', icon: '🎨', name: 'Painting', desc: 'Interior & exterior' },
] as const;

type TradeId = (typeof tradesEn)[number]['id'];

interface SampleItem {
  name: string;
  brand: string;
  qty: number;
  unit: string;
  unitPrice: number;
}

interface SampleEstimate {
  job: string;
  laborHours: number;
  laborRate: number;
  categories: { name: string; items: SampleItem[] }[];
  notes: string[];
}

const PRICE_NOTE = 'Sample prices. Actual costs vary by region and supplier.';

// Totals are always added up from these lines, never typed in by hand.
const demoEstimatesEn: Record<TradeId, SampleEstimate> = {
  plumbing: {
    job: 'Replace a 50-gallon gas water heater',
    laborHours: 3,
    laborRate: 95,
    categories: [
      {
        name: 'Water Heater',
        items: [
          { name: '50-Gallon Gas Water Heater', brand: 'Rheem', qty: 1, unit: 'ea', unitPrice: 649 },
          { name: 'Expansion Tank 2 gal', brand: 'Watts', qty: 1, unit: 'ea', unitPrice: 46.98 },
        ],
      },
      {
        name: 'Connections',
        items: [
          { name: 'Flexible Water Connector 18"', brand: 'SharkBite', qty: 2, unit: 'ea', unitPrice: 19.98 },
          { name: 'Gas Connector 24"', brand: 'Dormont', qty: 1, unit: 'ea', unitPrice: 21.48 },
          { name: 'Ball Valve 3/4"', brand: 'Apollo', qty: 1, unit: 'ea', unitPrice: 17.98 },
        ],
      },
      {
        name: 'Venting & Safety',
        items: [
          { name: 'Vent Pipe 4" x 2 ft', brand: 'Generic', qty: 2, unit: 'ea', unitPrice: 14.98 },
          { name: 'Drain Pan 24"', brand: 'Oatey', qty: 1, unit: 'ea', unitPrice: 24.98 },
          { name: 'Earthquake Strap Kit', brand: 'Generic', qty: 1, unit: 'kit', unitPrice: 22.98 },
        ],
      },
    ],
    notes: [PRICE_NOTE, 'Labor assumes one plumber and an easy-to-reach location.', 'Permit fees are not included.'],
  },
  electrical: {
    job: 'Install six recessed lights with a dimmer',
    laborHours: 5,
    laborRate: 90,
    categories: [
      {
        name: 'Lights & Controls',
        items: [
          { name: '6" LED Recessed Light', brand: 'Halo', qty: 6, unit: 'ea', unitPrice: 18.98 },
          { name: 'Dimmer Switch', brand: 'Lutron', qty: 1, unit: 'ea', unitPrice: 27.98 },
        ],
      },
      {
        name: 'Wire & Boxes',
        items: [
          { name: '14/2 Wire 100 ft', brand: 'Southwire', qty: 1, unit: 'roll', unitPrice: 64.98 },
          { name: 'Single-Gang Box', brand: 'Carlon', qty: 1, unit: 'ea', unitPrice: 3.48 },
          { name: '15A AFCI Breaker', brand: 'Square D', qty: 1, unit: 'ea', unitPrice: 52.98 },
        ],
      },
      {
        name: 'Small Parts',
        items: [
          { name: 'Wire Connectors', brand: 'Ideal', qty: 1, unit: 'pk', unitPrice: 9.98 },
          { name: 'Cable Staples', brand: 'Gardner Bender', qty: 1, unit: 'pk', unitPrice: 6.48 },
        ],
      },
    ],
    notes: [PRICE_NOTE, 'Labor assumes one electrician with attic access.', 'Permit fees are not included.'],
  },
  painting: {
    job: 'Paint a living room and hallway',
    laborHours: 16,
    laborRate: 45,
    categories: [
      {
        name: 'Paint & Primer',
        items: [
          { name: 'Interior Latex Paint', brand: 'Behr Premium Plus', qty: 3, unit: 'gal', unitPrice: 38.98 },
          { name: 'Primer/Sealer', brand: 'Kilz Original', qty: 2, unit: 'gal', unitPrice: 24.98 },
        ],
      },
      {
        name: 'Supplies & Tools',
        items: [
          { name: 'Roller Cover 3-Pack', brand: 'Wooster', qty: 2, unit: 'pk', unitPrice: 12.49 },
          { name: 'Roller Frame 9"', brand: 'Wooster', qty: 1, unit: 'ea', unitPrice: 8.98 },
          { name: 'Angled Brush 2.5"', brand: 'Purdy', qty: 2, unit: 'ea', unitPrice: 14.99 },
          { name: 'Paint Tray & Liner', brand: 'Generic', qty: 2, unit: 'ea', unitPrice: 5.99 },
        ],
      },
      {
        name: 'Prep Materials',
        items: [
          { name: 'Painter\'s Tape 1.88"', brand: '3M ScotchBlue', qty: 4, unit: 'rolls', unitPrice: 7.98 },
          { name: 'Drop Cloth 9x12', brand: 'Generic', qty: 3, unit: 'ea', unitPrice: 12.99 },
          { name: 'Sandpaper 150-Grit Pack', brand: '3M', qty: 1, unit: 'pk', unitPrice: 8.49 },
          { name: 'Caulk', brand: 'DAP', qty: 2, unit: 'tubes', unitPrice: 6.49 },
        ],
      },
    ],
    notes: [PRICE_NOTE, 'Labor assumes a 2-person crew.', 'Quantities include 10% for waste.'],
  },
};

const lineTotal = (item: SampleItem) => item.qty * item.unitPrice;
const categoryTotal = (items: SampleItem[]) => items.reduce((sum, item) => sum + lineTotal(item), 0);

const tierMultipliers = [
  { name: 'Economy', label: 'Good', multiplier: 0.8, color: '#5c5c70' },
  { name: 'Standard', label: 'Better', multiplier: 1.0, color: '#1FE3C4' },
  { name: 'Premium', label: 'Best', multiplier: 1.25, color: '#00c853' },
];

const markupPresets = [10, 15, 20, 25, 30, 40, 50];

export default function EstimatorDemo() {
  const t = useTranslations('demo.estimator');
  const tx = useDemoText();
  const trades = tx(tradesEn);
  const demoEstimates = tx(demoEstimatesEn);
  const [selectedTrade, setSelectedTrade] = useState<TradeId | null>(null);
  const [markup, setMarkup] = useState(25);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});

  const toggleCategory = (name: string) => {
    setCollapsedCategories((prev) => ({ ...prev, [name]: !prev[name] }));
  };

  // Calculations
  const estimate = demoEstimates[selectedTrade ?? 'plumbing'];
  const materialTotal = estimate.categories.reduce((sum, cat) => sum + categoryTotal(cat.items), 0);
  const laborEstimate = estimate.laborHours * estimate.laborRate;
  const materialWithMarkup = materialTotal * (1 + markup / 100);
  const customerTotal = materialWithMarkup + laborEstimate;
  const profit = materialWithMarkup - materialTotal;
  const profitMargin = customerTotal > 0 ? (profit / customerTotal) * 100 : 0;
  const grandTotal = materialTotal + laborEstimate;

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

      <div className="max-w-6xl mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-4">
          <Link href="/" className="text-[#5c5c70] hover:text-[#0A0C11] text-sm inline-flex items-center gap-1">
            ← {t('backToHome')}
          </Link>
          <LanguageSwitcher />
        </div>
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-[#0A0C11]">{t('title')}</h1>
          <p className="text-[#5c5c70]">{t('subtitle')}</p>
        </div>

        {!selectedTrade ? (
          /* Trade Selection Grid */
          <div>
            <h3 className="text-sm font-bold text-[#5c5c70] uppercase tracking-wider mb-4">{t('selectTrade')}</h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
              {trades.map((trade) => (
                <button
                  key={trade.id}
                  onClick={() => setSelectedTrade(trade.id)}
                  className="p-5 bg-white rounded-xl border-2 border-gray-200 hover:border-[#1FE3C4] hover:shadow-md transition-all text-left"
                >
                  <span className="text-3xl mb-3 block">{trade.icon}</span>
                  <p className="font-bold text-[#0A0C11]">{trade.name}</p>
                  <p className="text-sm text-[#5c5c70]">{trade.desc}</p>
                </button>
              ))}
            </div>
            <p className="text-sm text-[#5c5c70] mt-4 mb-8">{t('moreTrades')}</p>
          </div>
        ) : (
          /* Results View */
          <div>
            <button
              onClick={() => setSelectedTrade(null)}
              className="flex items-center gap-2 text-[#1FE3C4] font-semibold mb-6 hover:underline"
            >
              <ArrowLeft size={18} />
              {t('backToTrades')}
            </button>

            <h2 className="text-lg font-bold text-[#0A0C11] mb-4">{estimate.job}</h2>

            {/* Cost Breakdown Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <p className="text-sm text-[#5c5c70] mb-1">{t('materials')}</p>
                <p className="text-2xl font-bold text-[#0A0C11]">${materialTotal.toFixed(2)}</p>
              </div>
              <div className="bg-white rounded-xl border border-gray-200 p-5">
                <p className="text-sm text-[#5c5c70] mb-1">{t('labor')} ({estimate.laborHours} {tx('hrs')})</p>
                <p className="text-2xl font-bold text-[#0A0C11]">${laborEstimate.toFixed(2)}</p>
              </div>
              <div className="bg-[#0A0C11] rounded-xl p-5">
                <p className="text-sm text-white/70 mb-1">{t('yourCost')}</p>
                <p className="text-2xl font-bold text-[#1FE3C4]">${grandTotal.toFixed(2)}</p>
              </div>
            </div>

            {/* Markup Calculator */}
            <div className="bg-white rounded-xl border border-gray-200 p-6 mb-8">
              <div className="flex items-center gap-2 mb-4">
                <Percent size={18} className="text-[#1FE3C4]" />
                <h3 className="font-bold text-[#0A0C11]">{t('markupCalc')}</h3>
              </div>

              <div className="flex flex-wrap gap-2 mb-4">
                {markupPresets.map((pct) => (
                  <button
                    key={pct}
                    onClick={() => setMarkup(pct)}
                    className={`px-4 py-2 rounded-lg text-sm font-semibold transition-all ${
                      markup === pct
                        ? 'bg-[#1FE3C4] text-[#0A0C11]'
                        : 'bg-gray-100 text-[#5c5c70] hover:bg-gray-200'
                    }`}
                  >
                    {pct}%
                  </button>
                ))}
              </div>

              <input
                type="range"
                min={0}
                max={100}
                value={markup}
                onChange={(e) => setMarkup(Number(e.target.value))}
                className="w-full mb-6 accent-[#1FE3C4]"
              />

              {/* Customer Quote Summary */}
              <div className="bg-[#fafafa] rounded-xl p-5">
                <h4 className="text-sm font-bold text-[#5c5c70] uppercase tracking-wider mb-3">{t('customerQuote')}</h4>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-[#5c5c70]">{t('materialsMarkup')}</span>
                    <span className="text-[#0A0C11] font-medium">${materialWithMarkup.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-[#5c5c70]">{t('labor')}</span>
                    <span className="text-[#0A0C11] font-medium">${laborEstimate.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-base font-bold border-t border-gray-200 pt-2">
                    <span className="text-[#0A0C11]">{t('quoteTotal')}</span>
                    <span className="text-[#0A0C11]">${customerTotal.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-green-600 font-semibold">{t('profit')}</span>
                    <span className="text-green-600 font-semibold">${profit.toFixed(2)} ({profitMargin.toFixed(1)}%)</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Tier Comparison */}
            <div className="mb-8">
              <h3 className="font-bold text-[#0A0C11] mb-4">{t('tierComparison')}</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {tierMultipliers.map((tier) => {
                  const tierMaterial = materialTotal * tier.multiplier;
                  const tierCustomer = tierMaterial * (1 + markup / 100) + laborEstimate;
                  return (
                    <div
                      key={tier.name}
                      className={`p-5 rounded-xl border-2 ${
                        tier.name === 'Standard' ? 'border-[#1FE3C4] shadow-md' : 'border-gray-200'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-bold text-[#0A0C11]">{tx(tier.label)}</span>
                        {tier.name === 'Standard' && (
                          <span className="bg-[#1FE3C4] text-[#0A0C11] text-xs font-bold px-2 py-0.5 rounded-full">
                            {t('mostPopular')}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-[#5c5c70] mb-1">{tx(tier.name)}</p>
                      <p className="text-2xl font-bold text-[#0A0C11]">${tierCustomer.toFixed(2)}</p>
                      <p className="text-xs text-[#5c5c70] mt-1">{t('materialCost')}: ${tierMaterial.toFixed(2)}</p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Material Breakdown */}
            <div className="bg-white rounded-xl border border-gray-200 p-6 mb-8">
              <h3 className="font-bold text-[#0A0C11] mb-4">{t('materialBreakdown')}</h3>
              {estimate.categories.map((cat) => (
                <div key={cat.name} className="mb-4 last:mb-0">
                  <button
                    onClick={() => toggleCategory(cat.name)}
                    className="flex items-center justify-between w-full py-3 border-b border-gray-200 text-left"
                  >
                    <span className="font-semibold text-[#0A0C11]">{cat.name}</span>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-[#5c5c70]">
                        ${categoryTotal(cat.items).toFixed(2)}
                      </span>
                      {!collapsedCategories[cat.name] ? (
                        <ChevronUp size={18} className="text-[#5c5c70]" />
                      ) : (
                        <ChevronDown size={18} className="text-[#5c5c70]" />
                      )}
                    </div>
                  </button>
                  {!collapsedCategories[cat.name] && (
                    <table className="w-full text-sm mt-2">
                      <thead>
                        <tr className="text-[#5c5c70]">
                          <th className="text-left py-2 font-medium">{t('thItem')}</th>
                          <th className="text-left py-2 font-medium">{t('thBrand')}</th>
                          <th className="text-center py-2 font-medium">{t('thQty')}</th>
                          <th className="text-right py-2 font-medium">{t('thUnitPrice')}</th>
                          <th className="text-right py-2 font-medium">{t('thTotal')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cat.items.map((item) => (
                          <tr key={item.name} className="border-t border-gray-100">
                            <td className="py-2 text-[#0A0C11]">{item.name}</td>
                            <td className="py-2 text-[#5c5c70]">{item.brand}</td>
                            <td className="py-2 text-center text-[#5c5c70]">{item.qty} {item.unit}</td>
                            <td className="py-2 text-right text-[#0A0C11]">${item.unitPrice.toFixed(2)}</td>
                            <td className="py-2 text-right font-semibold text-[#0A0C11]">${lineTotal(item).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
            </div>

            {/* Notes */}
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-5 mb-8">
              <h4 className="font-semibold text-amber-800 mb-2">{t('notes')}</h4>
              <ul className="space-y-1">
                {estimate.notes.map((note, i) => (
                  <li key={i} className="text-sm text-amber-700 flex items-start gap-2">
                    <CheckCircle size={14} className="text-amber-500 shrink-0 mt-0.5" />
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <DemoLeadCapture featureName="Smart Material Estimator" source="estimator_demo" />

        {/* CTA */}
        <div className="bg-[#fef3d6] rounded-xl p-8 text-center">
          <Calculator className="w-12 h-12 text-[#1FE3C4] mx-auto mb-4" />
          <h3 className="text-xl font-bold text-[#0A0C11] mb-2">{t('ctaTitle')}</h3>
          <p className="text-[#5c5c70] mb-6 max-w-lg mx-auto">{t('ctaDesc')}</p>
          <Link
            href="/auth/signup"
            className="inline-flex items-center gap-2 px-8 py-4 bg-[#0A0C11] text-white rounded-xl font-bold hover:bg-[#2d2d44] transition-colors no-underline"
          >
            {t('getStartedFree')}
            <ArrowRight size={18} />
          </Link>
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
