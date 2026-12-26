'use client';

import { useState } from 'react';
import Link from 'next/link';
import InterestForm from '@/components/growth/InterestForm';
import Image from 'next/image';
import { useLocale, useTranslations } from 'next-intl';
import LanguageSwitcher from '@/components/LanguageSwitcher';
import { PRICE_IDS } from '@/lib/stripe-prices';
import { useAuth } from '@/contexts/AuthContext';

// ============================================
// PRICING DATA
// ============================================

const TIERS = [
  {
    id: 'starter',
    name: 'Starter',
    monthlyPrice: 49,
    annualPrice: 490,
    description: 'For small teams',
    workers: 'Owner + 2 workers',
    features: [
      'Online scheduling & booking',
      'Smart quoting & invoicing',
      'Customer & lead tracking',
      'Automatic quotes & reviews',
      'Federal compliance (Shield Iguana)',
      '1-page website',
      'App in English and Spanish',
      'Jenny Lite — Chat & Lead Capture',
      'Chat & email support',
    ],
    notIncluded: ['Worker App', 'Time Tracking', 'Dispatch Board'],
    popular: false,
  },
  {
    id: 'pro',
    name: 'Pro',
    monthlyPrice: 79,
    annualPrice: 790,
    description: 'For growing teams who need more tools',
    workers: 'Up to 15 workers',
    features: [
      'Everything in Starter, plus:',
      'Worker App with GPS',
      'Time Tracking & Breaks',
      'State compliance rules (CA, TX, FL, NY, IL)',
      '3-page website',
      'SMS notifications',
      'Review automation',
      'Phone support',
    ],
    notIncluded: ['Dispatch Board', 'Route Optimization'],
    popular: true,
  },
  {
    id: 'elite',
    name: 'Elite',
    monthlyPrice: 129,
    annualPrice: 1290,
    description: 'Full operations suite for serious businesses',
    workers: 'Unlimited workers',
    features: [
      'Everything in Pro, plus:',
      'Dispatch Board',
      'Multi-tech management',
      'Route optimization',
      'Local/city compliance rules',
      '5-page website',
      'Compliance dashboard & rules',
      'Customer Portal Pro included',
      'Priority support',
    ],
    notIncluded: [],
    popular: false,
    highlight: 'dispatch',
  },
];

// Add-ons shown inline inside each plan card
const PLAN_INLINE_ADDONS = {
  starter: [
    { id: 'customer_portal_pro', name: 'Customer Portal Pro', price: 24 },
    { id: 'keep_me_legal', name: 'Compliance Autopilot', price: 29 },
    { id: 'quickbooks_sync', name: 'QuickBooks Sync', price: 12 },
    { id: 'website_builder', name: 'Website Builder', price: 25 },
    { id: 'extra_page', name: 'Extra Website Page', price: 10 },
  ],
  pro: [
    { id: 'customer_portal_pro', name: 'Customer Portal Pro', price: 24 },
    { id: 'keep_me_legal', name: 'Compliance Autopilot', price: 29 },
    { id: 'website_builder', name: 'Website Builder', price: 25 },
    { id: 'extra_page', name: 'Extra Website Page', price: 10 },
  ],
  elite: [
    { id: 'keep_me_legal', name: 'Compliance Autopilot', price: 29 },
    { id: 'website_builder', name: 'Website Builder', price: 25 },
    { id: 'extra_page', name: 'Extra Website Page', price: 10 },
  ],
};

// Add-ons a plan already includes. They are shown as "included" on the plan
// card, so they must never be offered or charged on top of that plan.
const INCLUDED_ADDONS = {
  starter: [],
  pro: ['quickbooks_sync'],
  elite: ['quickbooks_sync', 'customer_portal_pro'],
};

const STANDALONE = [
  {
    id: 'booking_only',
    name: 'Booking Only',
    monthlyPrice: 15,
    annualPrice: 150,
    icon: '📅',
    description: 'Just need online booking? Start here.',
  },
  {
    id: 'invoicing_only',
    name: 'Invoicing Only',
    monthlyPrice: 15,
    annualPrice: 150,
    icon: '🧾',
    description: 'Just need to send invoices? This is for you.',
  },
];

const ADDONS = [
  {
    id: 'jenny_lite',
    name: 'Jenny Lite',
    monthlyPrice: 19,
    annualPrice: 190,
    icon: '💬',
    description: 'Website chat and lead capture, in English and Spanish',
    hasAnnual: true,
    isJenny: true,
    isCustomerFacing: true,
  },
  {
    id: 'jenny_pro',
    name: 'Jenny Pro',
    monthlyPrice: 49,
    annualPrice: 490,
    icon: '📞',
    description: 'Phone, SMS and direct booking, in English and Spanish',
    hasAnnual: true,
    highlight: true,
    isJenny: true,
    isCustomerFacing: true,
  },
  {
    id: 'jenny_exec_admin',
    name: 'Jenny Exec Admin',
    monthlyPrice: 79,
    annualPrice: 790,
    icon: '📊',
    description: 'Compliance advisor, HR, business insights',
    hasAnnual: true,
    isJenny: true,
    isOwnerFacing: true,
  },
  {
    id: 'website_builder',
    name: 'Website Builder',
    monthlyPrice: 25,
    annualPrice: 250,
    icon: '🌐',
    description: 'Custom landing page built for you',
    hasAnnual: true,
  },
  {
    id: 'extra_page',
    name: 'Extra Website Page',
    monthlyPrice: 10,
    annualPrice: 100,
    icon: '📄',
    description: 'Add more pages to your site',
    hasAnnual: true,
  },
  {
    id: 'keep_me_legal',
    name: 'Compliance Autopilot',
    monthlyPrice: 29,
    annualPrice: 290,
    icon: '🛡️',
    description: 'Automated compliance monitoring, law-change alerts & cert reminders',
    hasAnnual: true,
  },
  {
    id: 'quickbooks_sync',
    name: 'QuickBooks Sync',
    monthlyPrice: 12,
    annualPrice: 120,
    icon: '📗',
    description: 'Two-way sync with QuickBooks Online',
    hasAnnual: true,
  },
  {
    id: 'customer_portal_pro',
    name: 'Customer Portal Pro',
    monthlyPrice: 24,
    annualPrice: 240,
    icon: '🏠',
    description: 'Job tracker, photo gallery, messaging, documents & service history for your customers',
    hasAnnual: true,
    highlight: true,
    isCustomerFacing: true,
    paymentLinks: {
      monthly: 'https://buy.stripe.com/8x200k7vubNP9Am8A7bwk0r',
      annual: 'https://buy.stripe.com/28E5kE9DC2dfeUG03Bbwk0q',
    },
  },
];

const ONBOARDING = [
  {
    id: 'assisted_onboarding',
    name: 'Assisted Onboarding',
    price: 199,
    description: 'We help you set up your account',
    features: ['Account setup assistance', 'Import your customer list', '30-min training call'],
  },
  {
    id: 'white_glove',
    name: 'White Glove Setup',
    price: 499,
    description: 'We do everything for you',
    features: ['Full done-for-you setup', 'Website design & copy', 'Import all data', '1-hour training', '30-day priority support'],
    recommended: true,
  },
];

// Spanish for the plan data above. Anything missing here shows in English.
const ES_TEXT = {
  'For small teams': 'Para equipos pequeños',
  'Owner + 2 workers': 'Dueño + 2 trabajadores',
  'Online scheduling & booking': 'Agenda y reservas en línea',
  'Smart quoting & invoicing': 'Cotizaciones y facturas inteligentes',
  'Customer & lead tracking': 'Seguimiento de clientes y prospectos',
  'Automatic quotes & reviews': 'Cotizaciones y reseñas automáticas',
  'Federal compliance (Shield Iguana)': 'Cumplimiento federal (Shield Iguana)',
  '1-page website': 'Sitio web de 1 página',
  'App in English and Spanish': 'App en inglés y español',
  'Jenny Lite — Chat & Lead Capture': 'Jenny Lite: chat y captura de clientes',
  'Chat & email support': 'Soporte por chat y correo',
  'Worker App': 'App para trabajadores',
  'Time Tracking': 'Control de horas',
  'Dispatch Board': 'Tablero de despacho',
  'For growing teams who need more tools': 'Para equipos en crecimiento que necesitan más herramientas',
  'Up to 15 workers': 'Hasta 15 trabajadores',
  'Everything in Starter, plus:': 'Todo lo de Starter, más:',
  'Worker App with GPS': 'App para trabajadores con GPS',
  'Time Tracking & Breaks': 'Control de horas y descansos',
  'State compliance rules (CA, TX, FL, NY, IL)': 'Reglas de cumplimiento estatal (CA, TX, FL, NY, IL)',
  '3-page website': 'Sitio web de 3 páginas',
  'SMS notifications': 'Avisos por SMS',
  'Review automation': 'Reseñas automáticas',
  'Phone support': 'Soporte por teléfono',
  'Route Optimization': 'Optimización de rutas',
  'Full operations suite for serious businesses': 'Todo lo necesario para negocios serios',
  'Unlimited workers': 'Trabajadores ilimitados',
  'Everything in Pro, plus:': 'Todo lo de Pro, más:',
  'Multi-tech management': 'Manejo de varios técnicos',
  'Route optimization': 'Optimización de rutas',
  'Local/city compliance rules': 'Reglas de cumplimiento locales',
  '5-page website': 'Sitio web de 5 páginas',
  'Compliance dashboard & rules': 'Panel y reglas de cumplimiento',
  'Customer Portal Pro included': 'Portal de Clientes Pro incluido',
  'Customer Portal Pro': 'Portal de Clientes Pro',
  'Compliance Autopilot': 'Piloto Automático de Cumplimiento',
  'QuickBooks Sync': 'Sincronización con QuickBooks',
  'All rights reserved.': 'Todos los derechos reservados.',
  'Priority support': 'Soporte prioritario',
  'Booking Only': 'Solo reservas',
  'Just need online booking? Start here.': '¿Solo necesitas reservas en línea? Empieza aquí.',
  'Invoicing Only': 'Solo facturas',
  'Just need to send invoices? This is for you.': '¿Solo necesitas enviar facturas? Esto es para ti.',
  'Website Builder': 'Creador de sitio web',
  'Custom landing page built for you': 'Una página hecha para ti',
  'Extra Website Page': 'Página web adicional',
  'Add more pages to your site': 'Agrega más páginas a tu sitio',
  'Automated compliance monitoring, law-change alerts & cert reminders': 'Monitoreo de cumplimiento, avisos de cambios en la ley y recordatorios de certificados',
  'Two-way sync with QuickBooks Online': 'Sincronización en ambos sentidos con QuickBooks Online',
  'Job tracker, photo gallery, messaging, documents & service history for your customers': 'Seguimiento de trabajos, fotos, mensajes, documentos e historial para tus clientes',
  'Assisted Onboarding': 'Configuración asistida',
  'We help you set up your account': 'Te ayudamos a configurar tu cuenta',
  'Account setup assistance': 'Ayuda para configurar la cuenta',
  'Import your customer list': 'Importamos tu lista de clientes',
  '30-min training call': 'Llamada de capacitación de 30 minutos',
  'White Glove Setup': 'Configuración completa',
  'We do everything for you': 'Hacemos todo por ti',
  'Full done-for-you setup': 'Configuración completa hecha por nosotros',
  'Website design & copy': 'Diseño y texto del sitio web',
  'Import all data': 'Importamos todos tus datos',
  '1-hour training': 'Capacitación de 1 hora',
  '30-day priority support': 'Soporte prioritario por 30 días',
};

// ============================================
// COMPONENT
// ============================================

export default function PricingPage() {
  const [isAnnual, setIsAnnual] = useState(false);
  const [selectedTier, setSelectedTier] = useState(null);
  const [selectedStandalone, setSelectedStandalone] = useState(null);
  const [selectedAddons, setSelectedAddons] = useState([]);
  const [selectedOnboarding, setSelectedOnboarding] = useState(null);
  const [extraWorkers, setExtraWorkers] = useState(0);
  const t = useTranslations('pricing');
  const locale = useLocale();
  const tx = (text) => (locale === 'es' && ES_TEXT[text]) || text;
  const perMonth = locale === 'es' ? '/mes' : '/mo';
  const { user, company, isLoading: authLoading } = useAuth();
  // A logged-in user shouldn't be able to fire Subscribe Now until their
  // company has loaded — otherwise the URL params would be missing companyId,
  // forcing the webhook to fall back to fragile email matching.
  const authIncomplete = authLoading || (Boolean(user) && !company);

  // A user is "trial-ineligible" if they've ever started a trial on this
  // account, regardless of whether it's still active or already converted.
  // Logged-out visitors can still see the trial CTA — if their email is
  // already taken, signup will catch it and prompt them to log in.
  const hasUsedTrial = Boolean(company?.trial_starts_at || company?.stripe_customer_id);
  const isLoggedIn = Boolean(user);

  const toggleAddon = (addonId) => {
    setSelectedAddons((prev) =>
      prev.includes(addonId)
        ? prev.filter((id) => id !== addonId)
        : [...prev, addonId]
    );
  };

  const isElite = selectedTier === 'elite';
  const includedAddons = INCLUDED_ADDONS[selectedTier] || [];

  const selectTier = (tierId) => {
    setSelectedTier(tierId);
    setSelectedStandalone(null);
    // Auto-include Jenny Lite — included with all plans
    // ...and drop anything the new plan already includes, so it is not billed twice.
    const included = INCLUDED_ADDONS[tierId] || [];
    setSelectedAddons(prev => {
      const kept = prev.filter(id => !included.includes(id));
      return kept.includes('jenny_lite') ? kept : [...kept, 'jenny_lite'];
    });
  };

  const selectStandalone = (standaloneId) => {
    setSelectedStandalone(standaloneId);
    setSelectedTier(null);
  };

  const calculateTotal = () => {
    let monthly = 0;
    let annual = 0;

    if (selectedTier) {
      const tier = TIERS.find((t) => t.id === selectedTier);
      monthly = tier?.monthlyPrice || 0;
      annual = tier?.annualPrice || 0;
    } else if (selectedStandalone) {
      const standalone = STANDALONE.find((s) => s.id === selectedStandalone);
      monthly = standalone?.monthlyPrice || 0;
      annual = standalone?.annualPrice || 0;
    }

    selectedAddons.forEach((addonId) => {
      // Jenny Lite is included free with all plans — don't charge for it
      if (addonId === 'jenny_lite' && selectedTier) return;
      const addon = ADDONS.find((a) => a.id === addonId);
      if (addon) {
        monthly += addon.monthlyPrice;
        annual += addon.annualPrice || addon.monthlyPrice * 12;
      }
    });

    monthly += extraWorkers * 7;
    annual += extraWorkers * 7 * 12;

    return { monthly, annual };
  };

  const totals = calculateTotal();
  const displayPrice = isAnnual ? Math.round(totals.annual / 12) : totals.monthly;
  const onboardingPrice = selectedOnboarding
    ? ONBOARDING.find((o) => o.id === selectedOnboarding)?.price || 0
    : 0;

  const buildCheckoutParams = () => {
    const params = new URLSearchParams();
    if (selectedTier) params.set('tier', selectedTier);
    if (selectedStandalone) params.set('standalone', selectedStandalone);
    // Jenny Lite is bundled free with every tier — don't send it as a paid add-on when a tier is selected.
    const checkoutAddons = selectedTier
      ? selectedAddons.filter((id) => id !== 'jenny_lite')
      : selectedAddons;
    if (checkoutAddons.length) params.set('addons', checkoutAddons.join(','));
    if (selectedOnboarding) params.set('onboarding', selectedOnboarding);
    if (extraWorkers > 0) params.set('extraWorkers', extraWorkers.toString());
    params.set('billing', isAnnual ? 'annual' : 'monthly');
    // Forward identity so the webhook can match the right company even
    // when the user types a different billing email at Stripe Checkout.
    if (user?.email) params.set('userEmail', user.email);
    if (company?.id) params.set('companyId', company.id);
    return params;
  };

  // Free trial path: send unauthenticated users to signup (no card).
  // Authenticated users with no trial yet just hit signup-equivalent flow,
  // but they realistically already have one — button is hidden in that case.
  const handleStartTrial = () => {
    window.location.href = '/auth/signup';
  };

  // Subscribe-now path: skip the trial and go straight to Stripe Checkout —
  // for logged-out visitors too. Someone clicking "Subscribe Now" wants to pay
  // immediately, not detour through a signup form. Stripe collects their email
  // and payment, and the webhook (autoCreateCompanyForCheckout) provisions the
  // company and emails a magic-link login afterward, so there's no need to make
  // them create an account first.
  const handleSubscribeNow = () => {
    if (authIncomplete) return;
    const params = buildCheckoutParams();
    params.set('skipTrial', 'true');
    window.location.href = `/api/checkout?${params.toString()}`;
  };

  const hasSelection = selectedTier || selectedStandalone;
  // Show the trial CTA only to visitors who haven't used a trial yet.
  // Anyone logged-in with an existing trial sees only "Subscribe Now".
  const showTrialCta = !hasUsedTrial;

  return (
    <div className="pricing-page">
      {/* Navigation */}
      <nav className="nav">
        <Link href="/"><Image src="/logo-horizontal-white-08182026.png" alt="Task Iguana" width={180} height={40} className="logo-img" /></Link>
        <div className="nav-links">
          <Link href="/#features">{t('features')}</Link>
          <Link href="/pricing" className="active">{t('pricingNav')}</Link>
          <LanguageSwitcher />
          <Link href="/auth/login" className="btn-login">{t('login')}</Link>
        </div>
      </nav>

      {/* Hero */}
      <header className="hero">
        <h1>{t('pageTitle')}</h1>
        <p>{t('pageSubtitle')}</p>

        <div className="billing-toggle">
          <span className={!isAnnual ? 'active' : ''}>{t('monthly')}</span>
          <button
            className={`toggle ${isAnnual ? 'on' : ''}`}
            onClick={() => setIsAnnual(!isAnnual)}
          >
            <span className="toggle-knob" />
          </button>
          <span className={isAnnual ? 'active' : ''}>
            {t('annual')} <span className="save-badge">{t('saveBadge')}</span>
          </span>
        </div>
      </header>

      <main className="main">
        {/* Main Tiers */}
        <section className="section">
          <h2>{t('chooseYourPlan')}</h2>
          <div className="tiers-grid">
            {TIERS.map((tier) => (
              <div
                key={tier.id}
                className={`tier-card ${selectedTier === tier.id ? 'selected' : ''} ${tier.popular ? 'popular' : ''}`}
                onClick={() => selectTier(tier.id)}
              >
                {tier.popular && <span className="popular-badge">{t('mostPopular')}</span>}

                <h3>{tier.name}</h3>
                <p className="tier-desc">{tx(tier.description)}</p>

                <div className="tier-price">
                  <span className="currency">$</span>
                  <span className="amount">{isAnnual ? Math.round(tier.annualPrice / 12) : tier.monthlyPrice}</span>
                  <span className="period">{perMonth}</span>
                </div>

                {isAnnual && (
                  <p className="annual-note">{t('billedYearly', { amount: tier.annualPrice })}</p>
                )}

                <p className="workers-info">👷 {tx(tier.workers)}</p>
                {tier.id !== 'elite' && <p className="workers-extra">{t('workersExtra')}</p>}

                <ul className="features">
                  {tier.features.map((f, i) => (
                    <li key={i} className={f.includes('Dispatch Board') ? 'highlight' : ''}>
                      <span className="check">✓</span> {tx(f)}
                    </li>
                  ))}
                  {tier.notIncluded.map((f, i) => (
                    <li key={`not-${i}`} className="not-included">
                      <span className="x">✗</span> {tx(f)}
                    </li>
                  ))}
                </ul>

                {/* Jenny Lite included */}
                <div className="tier-included">
                  <span className="check">✓</span>
                  <span>{t('jennyLiteIncluded')}</span>
                  <span className="included-badge">{t('included')}</span>
                </div>

                {/* Inline optional add-ons */}
                {PLAN_INLINE_ADDONS[tier.id] && (
                  <div className="tier-addons" onClick={(e) => e.stopPropagation()}>
                    <p className="tier-addons-title">{t('optionalAddons')}</p>
                    {tier.id === 'elite' && (
                      <div className="tier-addon-row included">
                        <span className="check">✓</span>
                        <span>{tx('Customer Portal Pro')}</span>
                        <span className="included-badge">{t('included')}</span>
                      </div>
                    )}
                    {(tier.id === 'pro' || tier.id === 'elite') && (
                      <div className="tier-addon-row included">
                        <span className="check">✓</span>
                        <span>{tx('QuickBooks Sync')}</span>
                        <span className="included-badge">{t('included')}</span>
                      </div>
                    )}
                    {PLAN_INLINE_ADDONS[tier.id].map((addon) => (
                      <label key={addon.id} className="tier-addon-row">
                        <input
                          type="checkbox"
                          checked={selectedAddons.includes(addon.id)}
                          onChange={() => toggleAddon(addon.id)}
                        />
                        <span>{tx(addon.name)}</span>
                        <span className="tier-addon-price">${addon.price}{perMonth}</span>
                      </label>
                    ))}
                  </div>
                )}

                <button className={`select-btn ${selectedTier === tier.id ? 'selected' : ''}`}>
                  {selectedTier === tier.id ? `✓ ${t('selected')}` : t('selectPlan')}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Just Need One Thing */}
        <section className="section standalone-section">
          <h2>{t('justNeedOne')}</h2>
          <p className="section-desc">{t('justNeedOneDesc')}</p>

          <div className="standalone-grid">
            {STANDALONE.map((item) => (
              <div
                key={item.id}
                className={`standalone-card ${selectedStandalone === item.id ? 'selected' : ''}`}
                onClick={() => selectStandalone(item.id)}
              >
                <span className="standalone-icon">{item.icon}</span>
                <h4>{tx(item.name)}</h4>
                <p className="standalone-price">
                  ${isAnnual ? Math.round(item.annualPrice / 12) : item.monthlyPrice}{perMonth}
                </p>
                <p className="standalone-desc">{tx(item.description)}</p>
                <div className="standalone-check">
                  {selectedStandalone === item.id ? '☑' : '☐'}
                </div>
              </div>
            ))}
          </div>

          <p className="upgrade-note">
            💡 {t('upgradeNote')}
          </p>
        </section>

        {/* Jenny add-on */}
        <section id="jenny-ai" className="section jenny-section">
          <div className="jenny-banner">
            <div className="jenny-banner-content">
              <div className="jenny-avatar">🎧</div>
              <div className="jenny-info">
                <h2>{t('addJennyTitle')}</h2>
                <p>{t('addJennyDesc')}</p>
                <div className="jenny-compare">
                  <span className="jenny-price" dangerouslySetInnerHTML={{ __html: t.raw('jennyLiteFree') }} />
                  <span className="jenny-vs">{t('jennyCompetitorNote')}</span>
                </div>
              </div>
              <Link href="/jenny" className="jenny-learn-more">{t('learnMore')}</Link>
            </div>
          </div>

          <div className="jenny-section-label">
            <span className="section-label-badge">{t('customerFacing')}</span>
          </div>

          <div className="jenny-tiers">
            <div
              className={`jenny-tier ${selectedAddons.includes('jenny_lite') ? 'selected' : ''} ${selectedTier ? 'included' : ''}`}
              onClick={() => {
                // Don't allow removing Jenny Lite when any plan is selected (it's included)
                if (selectedTier) return;
                if (selectedAddons.includes('jenny_pro')) {
                  setSelectedAddons(prev => prev.filter(id => id !== 'jenny_pro'));
                }
                toggleAddon('jenny_lite');
              }}
              style={selectedTier ? { cursor: 'default' } : {}}
            >
              {selectedTier && <span className="jenny-included-label">✓ {t('includedInAllPlans')}</span>}
              <div className="jenny-tier-header">
                <h4>Jenny Lite</h4>
                <span className="jenny-tier-price">{selectedTier ? t('included') : `+$${isAnnual ? '16' : '19'}${perMonth}`}</span>
              </div>
              <ul>
                <li>✓ {t('jennyLiteFeature1')}</li>
                <li>✓ {t('jennyLiteFeature2')}</li>
                <li>✓ {t('jennyLiteFeature3')}</li>
                <li>✓ {t('jennyLiteFeature4')}</li>
              </ul>
              {!selectedTier && isAnnual && <p className="jenny-annual-note">{t('billedYearly', { amount: 190 })}</p>}
              <div className="jenny-tier-check">{selectedAddons.includes('jenny_lite') ? '☑' : '☐'}</div>
            </div>

            <div
              className={`jenny-tier recommended ${selectedAddons.includes('jenny_pro') ? 'selected' : ''}`}
              onClick={() => {
                if (selectedAddons.includes('jenny_lite')) {
                  setSelectedAddons(prev => prev.filter(id => id !== 'jenny_lite'));
                }
                toggleAddon('jenny_pro');
              }}
            >
              <span className="best-value-badge">{t('mostPopular')}</span>
              <div className="jenny-tier-header">
                <h4>Jenny Pro</h4>
                <span className="jenny-tier-price">+${isAnnual ? '41' : '49'}{perMonth}</span>
              </div>
              <ul>
                <li>✓ {t('jennyProFeature0')}</li>
                <li>✓ <strong>{t('jennyProFeature1')}</strong></li>
                <li>✓ {t('jennyProFeature2')}</li>
                <li>✓ {t('jennyProFeature3')}</li>
                <li>✓ {t('jennyProFeature4')}</li>
                <li>✓ {t('jennyProFeature5')}</li>
              </ul>
              {isAnnual && <p className="jenny-annual-note">{t('billedYearly', { amount: 490 })}</p>}
              <div className="jenny-tier-check">{selectedAddons.includes('jenny_pro') ? '☑' : '☐'}</div>
            </div>
          </div>

          <div className="jenny-section-label owner-facing">
            <span className="section-label-badge">{t('ownerFacing')}</span>
          </div>

          <div className="jenny-tiers single">
            <div
              className={`jenny-tier exec ${selectedAddons.includes('jenny_exec_admin') ? 'selected' : ''}`}
              onClick={() => toggleAddon('jenny_exec_admin')}
            >
              <div className="jenny-tier-header">
                <h4>Jenny Exec Admin</h4>
                <span className="jenny-tier-price">+${isAnnual ? '66' : '79'}{perMonth}</span>
              </div>
              <ul>
                <li>✓ {t('jennyExecFeature1')}</li>
                <li>✓ {t('jennyExecFeature2')}</li>
                <li>✓ {t('jennyExecFeature3')}</li>
                <li>✓ {t('jennyExecFeature4')}</li>
                <li>✓ {t('jennyExecFeature5')}</li>
              </ul>
              {isAnnual && <p className="jenny-annual-note">{t('billedYearly', { amount: 790 })}</p>}
              <div className="jenny-tier-check">{selectedAddons.includes('jenny_exec_admin') ? '☑' : '☐'}</div>
            </div>
          </div>
        </section>

        {/* Other Add-ons */}
        <section className="section" id="addons">
          <h2>{t('otherAddons')}</h2>
          <p className="section-desc">{t('otherAddonsDesc')}</p>

          <div className="addons-grid">
            {ADDONS.filter(addon => !addon.isJenny && !includedAddons.includes(addon.id)).map((addon) => (
              <div
                key={addon.id}
                className={`addon-card ${selectedAddons.includes(addon.id) ? 'selected' : ''} ${addon.highlight ? 'highlight' : ''}`}
                onClick={() => toggleAddon(addon.id)}
              >
                <div className="addon-top">
                  <span className="addon-icon">{addon.icon}</span>
                  <span className="addon-check">
                    {selectedAddons.includes(addon.id) ? '☑' : '☐'}
                  </span>
                </div>
                <h4>{tx(addon.name)}</h4>
                <p className="addon-price">+${addon.monthlyPrice}{perMonth}</p>
                <p className="addon-desc">{tx(addon.description)}</p>
                {addon.paymentLinks && (
                  <a
                    href={isAnnual ? addon.paymentLinks.annual : addon.paymentLinks.monthly}
                    onClick={(e) => e.stopPropagation()}
                    className="addon-buy-link"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {t('buyStandalone')}
                  </a>
                )}
              </div>
            ))}
          </div>

          {(selectedTier || selectedStandalone) && (
            <div className="extra-workers">
              <h4>{t('needExtraWorkers')}</h4>
              <p>{t('extraWorkersDesc')}</p>
              <div className="workers-control">
                <button onClick={() => setExtraWorkers(Math.max(0, extraWorkers - 1))} disabled={extraWorkers === 0}>−</button>
                <span className="workers-count">{extraWorkers}</span>
                <button onClick={() => setExtraWorkers(extraWorkers + 1)}>+</button>
              </div>
              {extraWorkers > 0 && <p className="workers-cost">+${extraWorkers * 7}{perMonth}</p>}
            </div>
          )}
        </section>

        {/* Onboarding */}
        <section className="section">
          <h2>{t('onboardingTitle')}</h2>
          <p className="section-desc">{t('onboardingDesc')}</p>

          <div className="onboarding-grid">
            {ONBOARDING.map((option) => (
              <div
                key={option.id}
                className={`onboarding-card ${selectedOnboarding === option.id ? 'selected' : ''} ${option.recommended ? 'recommended' : ''}`}
                onClick={() => setSelectedOnboarding(selectedOnboarding === option.id ? null : option.id)}
              >
                {option.recommended && <span className="recommended-badge">{t('recommended')}</span>}
                <h4>{tx(option.name)}</h4>
                <p className="onboarding-price">${option.price} <span>{t('oneTime')}</span></p>
                <p className="onboarding-desc">{tx(option.description)}</p>
                <ul className="onboarding-features">
                  {option.features.map((f, i) => (
                    <li key={i}>✓ {tx(f)}</li>
                  ))}
                </ul>
                <div className="onboarding-check">
                  {selectedOnboarding === option.id ? '☑' : '☐'}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Summary & CTA */}
        {hasSelection && (
          <section className="summary-section">
            <div className="summary-card">
              <h3>{t('yourSelection')}</h3>

              <div className="summary-items">
                {selectedTier && (
                  <div className="summary-line main">
                    <span>{TIERS.find(tier => tier.id === selectedTier)?.name} {t('plan')}</span>
                    <span>${isAnnual ? Math.round(TIERS.find(tier => tier.id === selectedTier)?.annualPrice / 12) : TIERS.find(tier => tier.id === selectedTier)?.monthlyPrice}{perMonth}</span>
                  </div>
                )}
                {selectedStandalone && (
                  <div className="summary-line main">
                    <span>{tx(STANDALONE.find(s => s.id === selectedStandalone)?.name)}</span>
                    <span>${isAnnual ? Math.round(STANDALONE.find(s => s.id === selectedStandalone)?.annualPrice / 12) : STANDALONE.find(s => s.id === selectedStandalone)?.monthlyPrice}{perMonth}</span>
                  </div>
                )}

                {selectedAddons.map((addonId) => {
                  const addon = ADDONS.find(a => a.id === addonId);
                  const isIncludedFree = addonId === 'jenny_lite' && selectedTier;
                  return (
                    <div key={addonId} className="summary-line">
                      <span>{addon?.icon} {tx(addon?.name)}</span>
                      <span>{isIncludedFree ? `${t('included')} ✓` : `+$${addon?.monthlyPrice}${perMonth}`}</span>
                    </div>
                  );
                })}

                {extraWorkers > 0 && (
                  <div className="summary-line">
                    <span>👷 {extraWorkers} {t('extraWorkers')}</span>
                    <span>+${extraWorkers * 7}{perMonth}</span>
                  </div>
                )}
              </div>

              <div className="summary-divider" />

              <div className="summary-total">
                <span>{t('monthlyTotal')}</span>
                <span className="total-amount">${displayPrice}<span>{perMonth}</span></span>
              </div>

              {isAnnual && (
                <p className="annual-total">Billed ${totals.annual}/year</p>
              )}

              {selectedOnboarding && (
                <div className="summary-onboarding">
                  <span>+ {tx(ONBOARDING.find(o => o.id === selectedOnboarding)?.name)}</span>
                  <span>${onboardingPrice} one-time</span>
                </div>
              )}

              {showTrialCta && (
                <>
                  <button className="cta-btn" onClick={handleStartTrial}>
                    {t('startTrialCta')}
                  </button>
                  <p className="cta-note">{t('noCreditCard')}</p>
                  <div className="cta-divider"><span>{t('ctaDivider')}</span></div>
                </>
              )}

              <button
                className={showTrialCta ? 'cta-btn cta-btn-secondary' : 'cta-btn'}
                onClick={handleSubscribeNow}
                disabled={authIncomplete}
              >
                {authIncomplete ? 'Loading…' : t('subscribeNowCta')}
              </button>
              <p className="cta-note">
                {hasUsedTrial && !isLoggedIn
                  ? t('alreadyTrialed')
                  : t('subscribeNowNote')}
              </p>
            </div>
          </section>
        )}

        {/* Dispatch Board Callout */}
        <section className="dispatch-callout">
          <div className="dispatch-content">
            <span className="dispatch-icon">🗺️</span>
            <div>
              <h3>{t('dispatchBoardTitle')}</h3>
              <p>{t('dispatchBoardDesc')}</p>
            </div>
            <button onClick={() => selectTier('elite')} className="dispatch-btn">
              {t('getElite')}
            </button>
          </div>
        </section>

        {/* FAQ */}
        <section className="section faq-section">
          <h2>{t('faqTitle')}</h2>
          <div className="faq-grid">
            <div className="faq-item">
              <h4>{t('faq1Q')}</h4>
              <p>{t('faq1A')}</p>
            </div>
            <div className="faq-item">
              <h4>{t('faq2Q')}</h4>
              <p>{t('faq2A')}</p>
            </div>
            <div className="faq-item">
              <h4>{t('faq3Q')}</h4>
              <p>{t('faq3A')}</p>
            </div>
            <div className="faq-item">
              <h4>{t('faq4Q')}</h4>
              <p>{t('faq4A')}</p>
            </div>
            <div className="faq-item">
              <h4>{t('faq5Q')}</h4>
              <p>{t('faq5A')}</p>
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <InterestForm source="pricing" />

      <footer className="footer">
        <div className="footer-top">
          <p>© 2026 Task Iguana. {tx('All rights reserved.')}</p>
        </div>
        <div className="footer-links">
          <Link href="/terms">{t('terms')}</Link>
          <Link href="/privacy">{t('privacy')}</Link>
          <a href="mailto:support@taskiguana.com">{t('contact')}</a>
        </div>
      </footer>

      <style jsx>{`
        .pricing-page {
          --navy: #0A0C11;
          --navy-light: #2d2d44;
          --gold: #1FE3C4;
          --gold-light: #ffd380;
          --success: #00c853;
          --gray-100: #f5f5f5;
          --gray-200: #e5e5e5;
          --gray-600: #9aa4b2;
          --text-muted: #9aa4b2;
          font-family: 'DM Sans', -apple-system, sans-serif;
          background: #0A0C11;
          color: #e6eaee;
          min-height: 100vh;
        }
        .pricing-page h1, .pricing-page h2, .pricing-page h3, .pricing-page h4 { color: #ffffff; }
        .nav {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1rem 2rem;
          background: var(--navy);
        }
        .logo {
          color: white;
          font-size: 1.4rem;
          font-weight: 700;
          text-decoration: none;
        }
        .nav-links {
          display: flex;
          gap: 2rem;
          align-items: center;
        }
        .nav-links a {
          color: rgba(255,255,255,0.8);
          text-decoration: none;
        }
        .nav-links a.active, .nav-links a:hover {
          color: var(--gold);
        }
        .btn-login {
          border: 2px solid var(--gold);
          padding: 0.5rem 1rem;
          border-radius: 6px;
        }
        .hero {
          background: linear-gradient(135deg, var(--navy), var(--navy-light));
          color: white;
          text-align: center;
          padding: 4rem 2rem 3rem;
        }
        .hero h1 {
          font-size: 2.5rem;
          margin: 0 0 0.5rem;
          color: #ffffff;
          font-weight: 800;
        }
        .hero > p {
          color: rgba(255, 255, 255, 0.95);
          margin: 0 0 2rem;
          font-size: 1.1rem;
        }
        .billing-toggle {
          display: inline-flex;
          align-items: center;
          gap: 0.75rem;
          background: rgba(255,255,255,0.1);
          padding: 0.5rem 1.25rem;
          border-radius: 30px;
        }
        .billing-toggle > span {
          opacity: 0.6;
        }
        .billing-toggle > span.active {
          opacity: 1;
          font-weight: 600;
        }
        .toggle {
          width: 50px;
          height: 26px;
          background: rgba(255,255,255,0.2);
          border: none;
          border-radius: 13px;
          position: relative;
          cursor: pointer;
        }
        .toggle.on {
          background: var(--gold);
        }
        .toggle-knob {
          position: absolute;
          top: 3px;
          left: 3px;
          width: 20px;
          height: 20px;
          background: #12151C;
          border-radius: 50%;
          transition: transform 0.2s;
        }
        .toggle.on .toggle-knob {
          transform: translateX(24px);
        }
        .save-badge {
          background: var(--success);
          color: white;
          font-size: 0.7rem;
          padding: 0.15rem 0.4rem;
          border-radius: 4px;
          margin-left: 0.25rem;
        }
        .main {
          max-width: 1200px;
          margin: 0 auto;
          padding: 2rem 1rem;
        }
        .section {
          margin-bottom: 3rem;
        }
        .section h2 {
          text-align: center;
          color: #ffffff;
          margin: 0 0 0.5rem;
          font-size: 1.75rem;
        }
        .section-desc {
          text-align: center;
          color: var(--gray-600);
          margin: 0 0 1.5rem;
        }
        .tiers-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 1.5rem;
        }
        .tier-card {
          background: #12151C;
          border-radius: 16px;
          padding: 2rem;
          border: 3px solid transparent;
          cursor: pointer;
          transition: all 0.2s;
          position: relative;
        }
        .tier-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 10px 30px rgba(0,0,0,0.1);
        }
        .tier-card.selected {
          border-color: var(--gold);
        }
        .tier-card.popular {
          background: linear-gradient(135deg, var(--navy), var(--navy-light));
          color: white;
        }
        .popular-badge {
          position: absolute;
          top: -12px;
          left: 50%;
          transform: translateX(-50%);
          background: var(--gold);
          color: #ffffff;
          padding: 0.25rem 1rem;
          border-radius: 20px;
          font-size: 0.75rem;
          font-weight: 700;
        }
        .tier-card h3 {
          margin: 0 0 0.25rem;
          font-size: 1.5rem;
        }
        .tier-desc {
          opacity: 0.8;
          margin: 0 0 1rem;
          font-size: 0.9rem;
        }
        .tier-price {
          display: flex;
          align-items: baseline;
          margin-bottom: 0.25rem;
        }
        .tier-price .currency {
          font-size: 1.5rem;
        }
        .tier-price .amount {
          font-size: 3rem;
          font-weight: 800;
          line-height: 1;
        }
        .tier-price .period {
          opacity: 0.7;
        }
        .annual-note {
          font-size: 0.8rem;
          opacity: 0.7;
          margin: 0 0 1rem;
        }
        .workers-info {
          background: rgba(46,155,255,0.15);
          padding: 0.5rem 1rem;
          border-radius: 8px;
          font-weight: 600;
          margin: 0 0 0.25rem;
          font-size: 0.9rem;
        }
        .workers-extra {
          font-size: 0.75rem;
          opacity: 0.7;
          margin: 0 0 1rem;
        }
        .features {
          list-style: none;
          padding: 0;
          margin: 0 0 1.5rem;
        }
        .features li {
          padding: 0.3rem 0;
          font-size: 0.9rem;
          display: flex;
          align-items: flex-start;
          gap: 0.5rem;
        }
        .features li.highlight {
          font-weight: 700;
          color: var(--gold);
        }
        .features li.not-included {
          opacity: 0.5;
        }
        .check { color: var(--success); }
        .tier-card.popular .check { color: var(--gold-light); }
        .x { color: #ccc; }
        .tier-included {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 10px 0;
          border-top: 1px solid rgba(255,255,255,0.1);
          font-size: 0.875rem;
          color: var(--text-muted);
        }
        .tier-card.popular .tier-included { border-color: rgba(255,255,255,0.15); }
        .included-badge {
          margin-left: auto;
          font-size: 0.75rem;
          font-weight: 700;
          color: #22c55e;
        }
        .tier-addons {
          padding: 12px 0;
          border-top: 1px solid rgba(0,0,0,0.08);
          margin-top: 4px;
        }
        .tier-card.popular .tier-addons { border-color: rgba(255,255,255,0.15); }
        .tier-addons-title {
          font-weight: 700;
          font-size: 0.8rem;
          color: var(--text-muted);
          margin-bottom: 8px;
        }
        .tier-addon-row {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 0;
          font-size: 0.85rem;
          cursor: pointer;
        }
        .tier-addon-row.included {
          cursor: default;
          opacity: 0.8;
        }
        .tier-addon-row input[type="checkbox"] {
          width: 16px;
          height: 16px;
          accent-color: var(--gold);
          cursor: pointer;
        }
        .tier-addon-price {
          margin-left: auto;
          font-weight: 600;
          font-size: 0.8rem;
          color: var(--text-muted);
        }
        .select-btn {
          width: 100%;
          padding: 0.75rem;
          border: 2px solid rgba(255,255,255,0.16);
          background: #12151C;
          color: #ffffff;
          border-radius: 8px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.2s;
        }
        .tier-card.popular .select-btn {
          border-color: var(--gold);
          color: var(--gold);
          background: transparent;
        }
        .select-btn.selected, .select-btn:hover {
          background: var(--gold);
          border-color: var(--gold);
          color: #ffffff;
        }
        .standalone-section {
          background: #12151C;
          margin: 2rem -1rem;
          padding: 2rem;
          border-radius: 16px;
        }
        .standalone-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 1rem;
          max-width: 500px;
          margin: 0 auto 1rem;
        }
        .standalone-card {
          border: 2px solid var(--gray-200);
          border-radius: 12px;
          padding: 1.5rem;
          text-align: center;
          cursor: pointer;
          transition: all 0.2s;
          position: relative;
        }
        .standalone-card:hover {
          border-color: var(--gold);
        }
        .standalone-card.selected {
          border-color: var(--gold);
          background: rgba(46,155,255,0.05);
        }
        .standalone-icon {
          font-size: 2rem;
          display: block;
          margin-bottom: 0.5rem;
        }
        .standalone-card h4 {
          margin: 0 0 0.25rem;
          color: #ffffff;
        }
        .standalone-price {
          font-size: 1.25rem;
          font-weight: 700;
          color: var(--gold);
          margin: 0 0 0.5rem;
        }
        .standalone-desc {
          font-size: 0.85rem;
          color: var(--gray-600);
          margin: 0;
        }
        .standalone-check {
          position: absolute;
          top: 0.5rem;
          right: 0.5rem;
          font-size: 1.25rem;
          color: var(--gold);
        }
        .upgrade-note {
          text-align: center;
          font-size: 0.85rem;
          color: var(--gray-600);
          margin: 0;
        }
        .addons-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 1rem;
        }
        .addon-card {
          background: #12151C;
          border: 2px solid var(--gray-200);
          border-radius: 12px;
          padding: 1.25rem;
          cursor: pointer;
          transition: all 0.2s;
        }
        .addon-card:hover {
          border-color: var(--gold);
        }
        .addon-card.selected {
          border-color: var(--gold);
          background: rgba(46,155,255,0.05);
        }
        .addon-card.highlight {
          border-color: var(--gold);
        }
        .addon-top {
          display: flex;
          justify-content: space-between;
          margin-bottom: 0.5rem;
        }
        .addon-icon {
          font-size: 1.5rem;
        }
        .addon-check {
          font-size: 1.25rem;
          color: var(--gold);
        }
        .addon-card h4 {
          margin: 0 0 0.25rem;
          color: #ffffff;
          font-size: 1rem;
        }
        .addon-price {
          color: var(--gold);
          font-weight: 700;
          margin: 0 0 0.25rem;
        }
        .addon-desc {
          font-size: 0.8rem;
          color: var(--gray-600);
          margin: 0;
        }
        .addon-buy-link {
          display: inline-block;
          margin-top: 0.75rem;
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--gold);
          text-decoration: none;
        }
        .addon-buy-link:hover {
          text-decoration: underline;
        }
        .extra-workers {
          background: #12151C;
          border-radius: 12px;
          padding: 1.5rem;
          text-align: center;
          max-width: 300px;
          margin: 1.5rem auto 0;
        }
        .extra-workers h4 {
          margin: 0 0 0.25rem;
          color: #ffffff;
        }
        .extra-workers > p {
          font-size: 0.85rem;
          color: var(--gray-600);
          margin: 0 0 1rem;
        }
        .workers-control {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 1rem;
        }
        .workers-control button {
          width: 40px;
          height: 40px;
          border: 2px solid rgba(255,255,255,0.16);
          background: #12151C;
          border-radius: 50%;
          font-size: 1.25rem;
          cursor: pointer;
        }
        .workers-control button:disabled {
          opacity: 0.3;
        }
        .workers-count {
          font-size: 2rem;
          font-weight: 700;
          color: #ffffff;
          min-width: 50px;
        }
        .workers-cost {
          margin: 0.5rem 0 0;
          color: var(--gold);
          font-weight: 600;
        }
        .onboarding-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 1rem;
          max-width: 700px;
          margin: 0 auto;
        }
        .onboarding-card {
          background: #12151C;
          border: 2px solid var(--gray-200);
          border-radius: 12px;
          padding: 1.5rem;
          cursor: pointer;
          position: relative;
          transition: all 0.2s;
        }
        .onboarding-card:hover {
          border-color: var(--gold);
        }
        .onboarding-card.selected {
          border-color: var(--gold);
          background: rgba(46,155,255,0.05);
        }
        .onboarding-card.recommended {
          border-color: var(--gold);
        }
        .recommended-badge {
          position: absolute;
          top: -10px;
          left: 1rem;
          background: var(--gold);
          color: #ffffff;
          font-size: 0.7rem;
          font-weight: 700;
          padding: 0.2rem 0.5rem;
          border-radius: 4px;
        }
        .onboarding-card h4 {
          margin: 0 0 0.25rem;
          color: #ffffff;
        }
        .onboarding-price {
          font-size: 1.5rem;
          font-weight: 700;
          color: #ffffff;
          margin: 0 0 0.5rem;
        }
        .onboarding-price span {
          font-size: 0.9rem;
          font-weight: 400;
          opacity: 0.7;
        }
        .onboarding-desc {
          font-size: 0.9rem;
          color: var(--gray-600);
          margin: 0 0 0.75rem;
        }
        .onboarding-features {
          list-style: none;
          padding: 0;
          margin: 0;
          font-size: 0.85rem;
        }
        .onboarding-features li {
          padding: 0.2rem 0;
          color: var(--gray-600);
        }
        .onboarding-check {
          position: absolute;
          top: 1rem;
          right: 1rem;
          font-size: 1.25rem;
          color: var(--gold);
        }
        .summary-section {
          position: sticky;
          bottom: 1rem;
          z-index: 50;
        }
        .summary-card {
          background: var(--navy);
          color: white;
          border-radius: 16px;
          padding: 1.5rem;
          max-width: 400px;
          margin: 0 auto;
          box-shadow: 0 10px 40px rgba(0,0,0,0.3);
        }
        .summary-card h3 {
          margin: 0 0 1rem;
          text-align: center;
        }
        .summary-items {
          margin-bottom: 1rem;
        }
        .summary-line {
          display: flex;
          justify-content: space-between;
          padding: 0.4rem 0;
          font-size: 0.9rem;
          opacity: 0.9;
        }
        .summary-line.main {
          font-weight: 600;
          opacity: 1;
        }
        .summary-divider {
          height: 1px;
          background: rgba(255,255,255,0.2);
          margin: 0.5rem 0;
        }
        .summary-total {
          display: flex;
          justify-content: space-between;
          align-items: baseline;
        }
        .total-amount {
          font-size: 1.75rem;
          font-weight: 800;
          color: var(--gold);
        }
        .total-amount span {
          font-size: 1rem;
          opacity: 0.8;
        }
        .annual-total {
          text-align: right;
          font-size: 0.8rem;
          opacity: 0.7;
          margin: 0.25rem 0 0;
        }
        .summary-onboarding {
          display: flex;
          justify-content: space-between;
          padding: 0.5rem 0;
          font-size: 0.85rem;
          border-top: 1px solid rgba(255,255,255,0.1);
          margin-top: 0.5rem;
        }
        .cta-btn {
          width: 100%;
          background: var(--gold);
          color: #ffffff;
          border: none;
          padding: 1rem;
          border-radius: 10px;
          font-size: 1.1rem;
          font-weight: 700;
          cursor: pointer;
          margin-top: 1rem;
          transition: all 0.2s;
        }
        .cta-btn:hover {
          background: var(--gold-light);
        }
        .cta-btn-secondary {
          background: transparent;
          color: var(--gold);
          border: 2px solid var(--gold);
        }
        .cta-btn-secondary:hover {
          background: var(--gold);
          color: #ffffff;
        }
        .cta-note {
          text-align: center;
          font-size: 0.8rem;
          opacity: 0.7;
          margin: 0.5rem 0 0;
        }
        .cta-divider {
          display: flex;
          align-items: center;
          text-align: center;
          margin: 1rem 0 0;
          opacity: 0.5;
          font-size: 0.75rem;
          text-transform: uppercase;
          letter-spacing: 0.1em;
        }
        .cta-divider::before,
        .cta-divider::after {
          content: '';
          flex: 1;
          border-bottom: 1px solid currentColor;
        }
        .cta-divider span {
          padding: 0 0.75rem;
        }
        .dispatch-callout {
          background: linear-gradient(135deg, var(--navy), var(--navy-light));
          border-radius: 16px;
          padding: 2rem;
          margin-bottom: 3rem;
        }
        .dispatch-content {
          display: flex;
          align-items: center;
          gap: 1.5rem;
          color: white;
          flex-wrap: wrap;
        }
        .dispatch-icon {
          font-size: 3rem;
        }
        .dispatch-content > div {
          flex: 1;
          min-width: 200px;
        }
        .dispatch-content h3 {
          margin: 0 0 0.25rem;
        }
        .dispatch-content p {
          margin: 0;
          opacity: 0.9;
          font-size: 0.95rem;
        }
        .dispatch-btn {
          background: var(--gold);
          color: #ffffff;
          border: none;
          padding: 0.75rem 1.5rem;
          border-radius: 8px;
          font-weight: 700;
          cursor: pointer;
          white-space: nowrap;
        }
        .jenny-section {
          background: linear-gradient(135deg, #0A0C11 0%, #2d2d44 100%);
          margin: 2rem -1rem;
          padding: 2rem;
          border-radius: 16px;
        }
        .jenny-banner {
          margin-bottom: 1.5rem;
        }
        .jenny-banner-content {
          display: flex;
          align-items: center;
          gap: 1.5rem;
          flex-wrap: wrap;
        }
        .jenny-avatar {
          font-size: 4rem;
          background: var(--gold);
          width: 80px;
          height: 80px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .jenny-info {
          flex: 1;
          min-width: 250px;
        }
        .jenny-info h2 {
          color: white;
          margin: 0 0 0.5rem;
          font-size: 1.5rem;
          text-align: left;
        }
        .jenny-info p {
          color: rgba(255,255,255,0.8);
          margin: 0 0 0.75rem;
          font-size: 0.95rem;
        }
        .jenny-compare {
          display: flex;
          gap: 1.5rem;
          align-items: center;
          flex-wrap: wrap;
        }
        .jenny-price {
          color: var(--gold);
          font-size: 1.1rem;
        }
        .jenny-price strong {
          font-size: 1.4rem;
        }
        .jenny-vs {
          color: rgba(255,255,255,0.5);
          font-size: 0.85rem;
          text-decoration: line-through;
        }
        .jenny-learn-more {
          background: transparent;
          border: 2px solid var(--gold);
          color: var(--gold);
          padding: 0.75rem 1.5rem;
          border-radius: 8px;
          font-weight: 600;
          text-decoration: none;
          white-space: nowrap;
          transition: all 0.2s;
        }
        .jenny-learn-more:hover {
          background: var(--gold);
          color: #ffffff;
        }
        .jenny-tiers {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 1rem;
          max-width: 700px;
          margin: 0 auto;
        }
        .jenny-tier {
          background: #12151C;
          border-radius: 12px;
          padding: 1.5rem;
          cursor: pointer;
          position: relative;
          border: 3px solid transparent;
          transition: all 0.2s;
        }
        .jenny-tier:hover {
          transform: translateY(-2px);
        }
        .jenny-tier.selected {
          border-color: var(--gold);
        }
        .jenny-tier.recommended {
          border-color: var(--gold);
        }
        .best-value-badge {
          position: absolute;
          top: -12px;
          left: 50%;
          transform: translateX(-50%);
          background: var(--gold);
          color: #ffffff;
          padding: 0.25rem 1rem;
          border-radius: 20px;
          font-size: 0.75rem;
          font-weight: 700;
        }
        .jenny-tier-header {
          padding-right: 2.25rem;
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 1rem;
        }
        .jenny-tier-header h4 {
          margin: 0;
          color: #ffffff;
          font-size: 1.25rem;
        }
        .jenny-tier-price {
          color: var(--gold);
          font-weight: 700;
          font-size: 1.25rem;
        }
        .jenny-tier ul {
          list-style: none;
          padding: 0;
          margin: 0;
        }
        .jenny-tier li {
          padding: 0.3rem 0;
          font-size: 0.9rem;
          color: rgba(255,255,255,0.8);
        }
        .jenny-tier-check {
          position: absolute;
          top: 1rem;
          right: 1rem;
          font-size: 1.5rem;
          color: var(--gold);
        }
        .jenny-section-label {
          text-align: center;
          margin: 2rem 0 1rem;
        }
        .jenny-section-label.owner-facing {
          margin-top: 2.5rem;
          padding-top: 2rem;
          border-top: 1px solid rgba(255,255,255,0.2);
        }
        .section-label-badge {
          background: rgba(255,255,255,0.2);
          color: white;
          padding: 0.4rem 1rem;
          border-radius: 20px;
          font-size: 0.8rem;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }
        .jenny-tiers.single {
          max-width: 700px;
          grid-template-columns: 1fr 1fr;
        }
        .jenny-tier.exec {
          background: linear-gradient(135deg, #1A1F2B, #12151C);
        }
        .jenny-tier.included {
          border-color: #2ab09e;
          background: linear-gradient(135deg, #10241F, #12151C);
        }
        .jenny-included-label {
          position: absolute;
          top: -11px;
          left: 50%;
          transform: translateX(-50%);
          background: #2ab09e;
          color: white;
          font-size: 0.7rem;
          font-weight: 700;
          padding: 0.2rem 0.75rem;
          border-radius: 12px;
          white-space: nowrap;
        }
        .jenny-annual-note {
          font-size: 0.75rem;
          color: #888;
          margin: 0.5rem 0 0;
        }
        .faq-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
          gap: 1rem;
        }
        .faq-item {
          background: #12151C;
          padding: 1.25rem;
          border-radius: 12px;
        }
        .faq-item h4 {
          margin: 0 0 0.5rem;
          color: #ffffff;
          font-size: 1rem;
        }
        .faq-item p {
          margin: 0;
          font-size: 0.9rem;
          color: var(--gray-600);
        }
        .footer {
          background: var(--navy);
          color: white;
          padding: 2rem;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 1rem;
        }
        .footer-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          width: 100%;
          flex-wrap: wrap;
          gap: 1rem;
        }
        .footer p {
          margin: 0;
          opacity: 0.8;
        }
        .footer-badge {
          display: flex;
          align-items: center;
          gap: 1rem;
        }
        .women-owned {
          color: var(--gold);
          font-size: 0.85rem;
          font-weight: 500;
        }
        .footer-links {
          display: flex;
          gap: 2rem;
        }
        .footer-links a {
          color: rgba(255,255,255,0.7);
          text-decoration: none;
        }
        @media (max-width: 768px) {
          .hero h1 { font-size: 1.75rem; }
          .tier-price .amount { font-size: 2.5rem; }
          .dispatch-content { flex-direction: column; text-align: center; }
          .summary-card { border-radius: 16px 16px 0 0; }
          .jenny-tiers, .jenny-tiers.single {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
}
