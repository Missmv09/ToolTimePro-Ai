// Competitor comparison data for SEO landing pages
// Each competitor has pricing, features, and positioning data
//
// Task Iguana's own prices, seat limits and plan availability are NOT typed
// here: they come from compare-pricing.ts, which reads plan-features.ts.
// Only the competitor's side and the prose are maintained by hand.

import {
  EXTRA_USER_LABEL,
  addonPrice,
  availability,
  planLabel,
  savingsRange,
  schedulingLabel,
  yearlyCost,
} from './compare-pricing';

export interface CompetitorPlan {
  name: string;
  tooltime: string;
  competitor: string;
}

export interface FeatureRow {
  name: string;
  tooltime: string;
  competitor: string;
  tooltimeIncluded: boolean;
  competitorIncluded: boolean | 'partial' | 'addon';
}

export interface CostExample {
  scenario: string;
  tooltime: number;
  competitor: number;
}

/** Hand-maintained fields. `savingsRange` is computed from `costExamples`. */
export interface CompetitorSource {
  slug: string;
  name: string;
  tagline: string;
  heroSubtitle: string;
  painPoints: string[];
  plans: CompetitorPlan[];
  features: FeatureRow[];
  costExamples: CostExample[];
  switchReasons: { title: string; description: string }[];
  faqs: { question: string; answer: string }[];
  /**
   * Month the competitor's own prices and features were last checked against
   * their public site, as 'YYYY-MM'. Unset until a check has been done.
   */
  lastVerified?: string;
}

export interface CompetitorData extends CompetitorSource {
  /** e.g. "$480-$2,040/year" */
  savingsRange: string;
}

const COMPETITOR_SOURCE: Record<string, CompetitorSource> = {
  'housecall-pro': {
    slug: 'housecall-pro',
    name: 'Housecall Pro',
    tagline: 'Task Iguana vs Housecall Pro',
    heroSubtitle: 'Same powerful scheduling and dispatch — plus AI quoting, compliance tools, and bilingual support. All at a lower price.',
    painPoints: [
      'Housecall Pro starts at $79/mo billed monthly, for a single user',
      'No compliance tools — you need a separate system for labor law',
      'AI call answering (CSR AI) is a paid add-on',
      'Growing past 5 users means the $329/mo MAX plan',
    ],
    plans: [
      { name: 'Starter / Solo', tooltime: planLabel('starter'), competitor: '$79/mo (Basic, 1 user)' },
      { name: 'Small Team', tooltime: planLabel('pro'), competitor: '$189/mo (Essentials, up to 5 users)' },
      { name: 'Growing Team', tooltime: planLabel('elite'), competitor: '$329/mo (MAX, up to 8 users)' },
      { name: 'Extra Users', tooltime: EXTRA_USER_LABEL, competitor: 'Quoted by plan (not published)' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Online Booking', tooltime: availability('booking'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'SMS Notifications', tooltime: availability('sms_notifications'), competitor: 'Included (limits vary by plan)', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'AI Team (call answering extra)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Automated Review Requests', tooltime: availability('reviews'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Worker Mobile App', tooltime: availability('worker_app'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Available', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Limited', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'App in English and Spanish', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'QuickBooks Integration', tooltime: availability('quickbooks_sync'), competitor: 'Essential+ only', tooltimeIncluded: true, competitorIncluded: 'partial' },
    ],
    costExamples: [
      { scenario: 'Solo Contractor', tooltime: yearlyCost('starter'), competitor: 948 },
      { scenario: '5-Person Team', tooltime: yearlyCost('pro'), competitor: 2268 },
      { scenario: '8-Person Team', tooltime: yearlyCost('pro'), competitor: 3948 },
    ],
    switchReasons: [
      { title: 'AI That Runs Your Back Office', description: 'Jenny auto-dispatches crews, follows up on cold leads, alerts you about overdue invoices, and calculates job profitability — all on autopilot, on every plan. HCP\'s AI Team leans on insights and coaching, and its call answering is a paid add-on.' },
      { title: 'Compliance Built In', description: 'Shield Iguana protects you from misclassification lawsuits, tracks break compliance, and covers 5 states. HCP has nothing like this.' },
      { title: 'Lower Cost As You Grow', description: 'Add team members for $7/mo each. Housecall Pro moves you up to its $189/mo and $329/mo plans as your team grows.' },
      { title: 'Material Estimator', description: '"Paint a 12x14 room" → instant material list with quantities, brands, and costs across 21 trades. Housecall Pro has no built-in equivalent.' },
    ],
    faqs: [
      { question: 'Can I migrate from Housecall Pro?', answer: 'Yes! We offer free data migration assistance. Our team imports your customers, job history, and settings. Most migrations complete in under 48 hours.' },
      { question: 'Does Task Iguana have a mobile app?', answer: 'Yes — our Worker App (Pro and Elite) works on any phone (iOS/Android) and even works offline. Clock in/out, view jobs, take photos, and sync when you\'re back online.' },
      { question: 'Is there a contract?', answer: 'Never. Month-to-month, cancel anytime. No termination fees, no hidden charges. We earn your business every month.' },
      { question: 'What about the AI features?', answer: 'Jenny AI is included in every plan — auto-dispatch, lead follow-up, cash flow alerts, and job costing. No add-on fees, no premium tier required.' },
    ],
  },

  'servicetitan': {
    slug: 'servicetitan',
    name: 'ServiceTitan',
    tagline: 'Task Iguana vs ServiceTitan',
    heroSubtitle: 'Enterprise-grade features without the enterprise price tag. No contracts, no termination fees, no hidden costs.',
    painPoints: [
      'ServiceTitan is estimated at $245-$500 per technician per month',
      '12-month contracts, with early-termination fees that can exceed $15,000',
      'Hidden pricing — won\'t show costs until sales demo',
      'Implementation typically takes 12 to 16 weeks',
      'Often needs a dedicated admin to manage',
    ],
    plans: [
      { name: 'Starter', tooltime: planLabel('starter'), competitor: '~$245-$300/tech/mo (estimated, Starter)' },
      { name: 'Team', tooltime: planLabel('pro'), competitor: '~$300-$400/tech/mo (estimated, Essentials)' },
      { name: 'Business', tooltime: planLabel('elite'), competitor: '~$400-$500/tech/mo (estimated, The Works)' },
      { name: 'Contracts', tooltime: 'None — cancel anytime', competitor: '12-month minimum' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Atlas AI assistant', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Meal-break reminders only', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Pricebook (limited)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'Atlas included; AI Voice Agent $2.75/call', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Automated Review Requests', tooltime: availability('reviews'), competitor: 'Marketing Pro add-on', tooltimeIncluded: true, competitorIncluded: 'addon' },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Available', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'No Contracts', tooltime: 'Cancel anytime', competitor: '12-month lock-in', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Transparent Pricing', tooltime: 'Published online', competitor: 'Hidden until demo', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Same-Day Setup', tooltime: 'Sign up and go', competitor: '12-16 week implementation', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'Spanish in Field Mobile App', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Field app (with exceptions)', tooltimeIncluded: true, competitorIncluded: 'partial' },
    ],
    costExamples: [
      { scenario: '3 Technicians', tooltime: yearlyCost('pro'), competitor: 8820 },
      { scenario: '10 Technicians', tooltime: yearlyCost('pro'), competitor: 29400 },
      { scenario: '20 Technicians', tooltime: yearlyCost('elite'), competitor: 58800 },
    ],
    switchReasons: [
      { title: 'Stop Paying Per Technician', description: 'ServiceTitan is estimated at $245-$500 per tech per month. Task Iguana covers the core workflow for a flat $49-$129/mo. Do the math.' },
      { title: 'No Contracts. Ever.', description: 'ServiceTitan contracts typically run 12 months, with early-termination fees that can exceed $15,000. We earn your business every month. Cancel anytime, no questions asked.' },
      { title: 'Set Up Today, Not in Months', description: 'ServiceTitan says its implementation runs 12 to 16 weeks. Task Iguana: sign up, import your data, start working. Same day.' },
      { title: 'Transparent Pricing', description: 'ServiceTitan won\'t show you pricing until you sit through a sales demo. Our pricing is published online. No surprises.' },
    ],
    faqs: [
      { question: 'Can ServiceTitan really cost $15K+ to leave?', answer: 'It can. Contracts typically run 12 months, and customers have reported being billed the remaining contract balance when leaving early, in some cases more than $15,000. Task Iguana has zero contracts and zero termination fees.' },
      { question: 'Will I lose features switching from ServiceTitan?', answer: 'No. Task Iguana covers scheduling, dispatch, invoicing, quoting, payments, CRM, reporting, and more — plus features ServiceTitan doesn\'t have like worker-classification tools and a 21-trade material estimator.' },
      { question: 'Can you migrate my ServiceTitan data?', answer: 'Yes. We offer free migration assistance for ServiceTitan customers. Export your customer list and job history, and our team handles the import.' },
      { question: 'Is Task Iguana powerful enough for a large team?', answer: 'Absolutely. Our Elite plan has no user cap at $129/mo. Jenny AI handles dispatch, follow-ups, and cash flow automatically — reducing the admin overhead that ServiceTitan creates.' },
    ],
  },

  'fieldpulse': {
    slug: 'fieldpulse',
    name: 'FieldPulse',
    tagline: 'Task Iguana vs FieldPulse',
    heroSubtitle: 'More AI, more compliance tools, more trades support — at a comparable price with no hidden fees.',
    painPoints: [
      'FieldPulse hides pricing — requires sales demo',
      'AI call answering (Operator AI) is a separate paid plan',
      'No labor law compliance tools — timesheets only log breaks',
      'The pricebook is a separately priced add-on',
      'No material estimator built into the product',
    ],
    plans: [
      { name: 'Starter', tooltime: planLabel('starter'), competitor: 'Quote only (~$65-$99/user/mo reported)' },
      { name: 'Team', tooltime: planLabel('pro'), competitor: 'Quote only (~$90-$149/user/mo reported)' },
      { name: 'Business', tooltime: planLabel('elite'), competitor: 'Quote only (Enterprise)' },
      { name: 'Pricing Transparency', tooltime: 'Published online', competitor: 'Hidden — requires demo' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'CRM / Client Management', tooltime: availability('customers'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Maverick AI assistant', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'Maverick included; Operator AI extra', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Separate calculator app only', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Available', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Mobile app (some limits)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Transparent Pricing', tooltime: 'Published online', competitor: 'Hidden', tooltimeIncluded: true, competitorIncluded: false },
    ],
    costExamples: [
      { scenario: 'Solo Contractor', tooltime: yearlyCost('starter'), competitor: 780 },
      { scenario: '5-Person Team', tooltime: yearlyCost('pro'), competitor: 2868 },
      { scenario: '15-Person Team', tooltime: yearlyCost('pro'), competitor: 6468 },
    ],
    switchReasons: [
      { title: 'AI-Native Platform', description: 'FieldPulse includes an AI assistant (Maverick) but sells AI call answering as a separate plan. Task Iguana includes Jenny AI for auto-dispatch, lead follow-up, cash flow alerts, and job costing — all on autopilot.' },
      { title: 'Compliance Protection', description: 'FieldPulse has no labor law compliance tools. Shield Iguana covers worker classification, break tracking, and multi-state compliance across CA, TX, FL, NY, and IL.' },
      { title: 'Material Estimator', description: '21 trade-specific calculators with real Home Depot/Lowe\'s pricing. "Paint a 12x14 room" → instant material list. FieldPulse offers a separate calculator app, not a built-in estimator.' },
      { title: 'Transparent Pricing', description: 'FieldPulse hides their pricing behind a sales demo. Our pricing is published online — $49/mo starter, $79/mo pro, $129/mo elite. No surprises.' },
    ],
    faqs: [
      { question: 'Why does FieldPulse hide their pricing?', answer: 'Many FSM platforms hide pricing to qualify leads through sales calls. Task Iguana believes in transparency — our pricing is published online with no hidden fees.' },
      { question: 'Can I migrate from FieldPulse?', answer: 'Yes! Export your customer list as a CSV and our team handles the import. Most migrations complete in under 24 hours.' },
      { question: 'Does Task Iguana have GPS tracking?', answer: 'Yes — our Worker App (Pro and Elite) includes GPS clock-in/out and location tracking, and Elite adds route optimization.' },
      { question: 'What makes Task Iguana different from FieldPulse?', answer: 'Three things: (1) Jenny AI acts for you on every plan — dispatch, follow-ups and cash flow alerts, (2) Shield Iguana compliance tools for labor law, (3) a built-in Material Estimator covering 21 trades with real supplier pricing.' },
    ],
  },

  'jobber': {
    slug: 'jobber',
    name: 'Jobber',
    tagline: 'Task Iguana vs Jobber',
    heroSubtitle: 'Same features contractors love — scheduling, quoting, invoicing — plus autonomous AI, compliance tools, and a fully bilingual platform with flat team pricing.',
    painPoints: [
      'Jobber Core is $49/mo billed monthly for one user — Connect is $139/mo and Grow is $199/mo',
      'AI call answering (AI Receptionist) is a paid add-on on Core, Connect and Grow',
      'No compliance or labor law tools for worker classification',
      'Spanish is limited to the mobile app, and not for admins or owners',
      'Per-user pricing adds up fast for growing teams',
    ],
    plans: [
      { name: 'Starter / Solo', tooltime: planLabel('starter'), competitor: '$49/mo (Core, 1 user, billed monthly)' },
      { name: 'Small Team', tooltime: planLabel('pro'), competitor: '$149/mo (Connect, 2-5 users, billed annually)' },
      { name: 'Growing Team', tooltime: planLabel('elite'), competitor: '$299/mo (Grow, 6-10 users, billed annually)' },
      { name: 'Extra Users', tooltime: EXTRA_USER_LABEL, competitor: '$29/user/mo' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Quoting / Estimates', tooltime: availability('quoting'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Online Booking', tooltime: availability('booking'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Jobber AI drafts quotes', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'Jobber AI; AI Receptionist extra', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Automated Review Requests', tooltime: availability('reviews'), competitor: 'Marketing Suite add-on ($99/mo)', tooltimeIncluded: true, competitorIncluded: 'addon' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Client hub (some features Grow+)', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Limited', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'Mobile app only (not admins)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'QuickBooks Integration', tooltime: availability('quickbooks_sync'), competitor: 'Connect+ only', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Automated Follow-Ups', tooltime: 'All plans (Jenny AI)', competitor: 'Connect+ only', tooltimeIncluded: true, competitorIncluded: 'partial' },
    ],
    costExamples: [
      { scenario: '3-Person Team', tooltime: yearlyCost('starter'), competitor: 1788 },
      { scenario: '5-Person Team', tooltime: yearlyCost('pro'), competitor: 1788 },
      { scenario: '10-Person Team', tooltime: yearlyCost('pro'), competitor: 3588 },
    ],
    switchReasons: [
      { title: 'AI That Runs Your Back Office', description: 'Jobber AI can draft quotes and invoices when you ask, and its AI Receptionist is a paid add-on below the Plus plan. Jenny AI is included in every plan and acts for you: auto-dispatch, lead follow-up, cash flow alerts, and job costing — all on autopilot.' },
      { title: 'Compliance Protection', description: 'Jobber has no labor law tools. Shield Iguana covers worker classification, break tracking, and multi-state compliance across CA, TX, FL, NY, and IL.' },
      { title: '75% Less Per User', description: 'Add team members for $7/mo vs $29/mo. A 10-person team saves over $2,600/year on user fees alone.' },
      { title: 'Material Estimator', description: '"Tile a 10x12 bathroom" → instant material list with quantities, brands, and costs across 21 trades. Jobber has no built-in equivalent.' },
    ],
    faqs: [
      { question: 'Can I migrate from Jobber?', answer: 'Yes! We offer free data migration assistance. Our team imports your customers, job history, and settings. Most migrations complete in under 48 hours.' },
      { question: 'Does Task Iguana have a mobile app?', answer: 'Yes — our Worker App (Pro and Elite) works on any phone (iOS/Android) and even works offline. Clock in/out, view jobs, take photos, and sync when you\'re back online.' },
      { question: 'Is there a contract?', answer: 'Never. Month-to-month, cancel anytime. No termination fees, no hidden charges. We earn your business every month.' },
      { question: 'What about the AI features?', answer: 'Jenny AI is included in every plan — auto-dispatch, lead follow-up, cash flow alerts, and job costing. No add-on fees, no premium tier required.' },
    ],
  },

  'kickserv': {
    slug: 'kickserv',
    name: 'Kickserv',
    tagline: 'Task Iguana vs Kickserv',
    heroSubtitle: 'Kickserv keeps it simple — but simple means minimal AI, no compliance tools, and fewer of the features growing contractors need.',
    painPoints: [
      'Kickserv\'s AI is limited to predictive text in the mobile app',
      'No compliance or labor law tools',
      'No material estimator or trade-specific features',
      'The mobile app does not work offline',
    ],
    plans: [
      { name: 'Starter', tooltime: planLabel('starter'), competitor: 'From $60/mo (Start, up to 5 users)' },
      { name: 'Team', tooltime: planLabel('pro'), competitor: 'From $119/mo (Run, up to 10 users)' },
      { name: 'Business', tooltime: planLabel('elite'), competitor: 'From $199/mo (Scale, up to 20 users)' },
      { name: 'Extra Users', tooltime: EXTRA_USER_LABEL, competitor: 'Tier-based pricing' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'CRM / Client Management', tooltime: availability('customers'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Online Booking', tooltime: availability('booking'), competitor: 'Service requests via Customer Center', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'Predictive text only', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Customer Center', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'Not listed', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
    ],
    costExamples: [
      { scenario: '3-Person Team', tooltime: yearlyCost('starter'), competitor: 720 },
      { scenario: '10-Person Team', tooltime: yearlyCost('pro'), competitor: 1428 },
      { scenario: '15-Person Team', tooltime: yearlyCost('pro'), competitor: 2388 },
    ],
    switchReasons: [
      { title: 'AI-Powered Operations', description: 'Kickserv\'s only AI is predictive text for job notes. Jenny AI auto-dispatches crews, follows up leads, alerts on overdue invoices, and calculates profitability — zero extra effort.' },
      { title: 'Compliance Built In', description: 'Kickserv has no labor law tools. Shield Iguana covers worker classification, break compliance, and state-specific rules across CA, TX, FL, NY, and IL.' },
      { title: 'Trade-Specific Tools', description: 'Material estimator covers 21 trades with real supplier pricing. "Install 200 sq ft of hardwood" → instant material list. Kickserv has no equivalent.' },
      { title: 'Bilingual Support', description: 'Full Spanish language support throughout the platform. Over 30% of the trades workforce is Spanish-speaking — Task Iguana is built for them.' },
    ],
    faqs: [
      { question: 'Can I migrate from Kickserv?', answer: 'Yes! Export your customer data as CSV and our team handles the import. Most migrations complete in under 24 hours.' },
      { question: 'Is Task Iguana harder to use than Kickserv?', answer: 'No — we designed Task Iguana to be just as intuitive, with the added benefit of AI handling repetitive tasks automatically. Less clicking, more working.' },
      { question: 'Is there a contract?', answer: 'Never. Month-to-month, cancel anytime. No termination fees, no hidden charges.' },
      { question: 'Do I need the AI features?', answer: 'Jenny AI is included in every plan at no extra cost. Start with basic features and let AI gradually take over repetitive tasks as you get comfortable.' },
    ],
  },

  'gorilladesk': {
    slug: 'gorilladesk',
    name: 'GorillaDesk',
    tagline: 'Task Iguana vs GorillaDesk',
    heroSubtitle: 'GorillaDesk is built around route-based services like pest control and lawn care — Task Iguana covers all 21 trades with autonomous AI and compliance tools.',
    painPoints: [
      'GorillaDesk is built around route-based services like pest control, lawn care and pool',
      'AI agents and route optimization start on GorillaDesk Pro, at $99/mo',
      'No compliance or labor law tools',
      'No material estimator for broader trades',
      'Per-route pricing — each added route costs $30-$100/mo',
    ],
    plans: [
      { name: 'Starter', tooltime: planLabel('starter'), competitor: '$49/mo (Basic, 1 route)' },
      { name: 'Team', tooltime: planLabel('pro'), competitor: '$99/mo (Pro, 1 route; +$50 per added route)' },
      { name: 'Business', tooltime: planLabel('elite'), competitor: '$149/mo (Growth, 1 route; more per route)' },
      { name: 'Extra Routes/Users', tooltime: EXTRA_USER_LABEL, competitor: '+$30-$100/route/mo by plan' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Route Optimization', tooltime: availability('route_optimizer'), competitor: 'Pro and Growth', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'Maya AI agents (answering)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Area measurement only (Growth)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: '21 Trade Categories', tooltime: 'All plans', competitor: 'Route-based services focus', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Pro and Growth', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Limited (current week)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'English and Spanish app', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
    ],
    costExamples: [
      { scenario: 'Solo Contractor', tooltime: yearlyCost('starter'), competitor: 588 },
      { scenario: '3-Route Operation', tooltime: yearlyCost('pro'), competitor: 1788 },
      { scenario: '8-Route Operation', tooltime: yearlyCost('elite'), competitor: 3588 },
    ],
    switchReasons: [
      { title: 'Beyond Route-Based Services', description: 'GorillaDesk positions itself as pest control software and serves route-based trades. Task Iguana supports 21 trades — HVAC, plumbing, electrical, painting, roofing, and more. One platform for any service business.' },
      { title: 'AI-Powered Operations', description: 'GorillaDesk\'s AI agents answer calls and messages on its higher plans. Jenny AI is on every plan and goes further: it auto-dispatches, follows up on leads, sends payment reminders, and calculates job profitability automatically.' },
      { title: 'Compliance Protection', description: 'No labor law tools in GorillaDesk. Shield Iguana handles worker classification, break tracking, and multi-state compliance for CA, TX, FL, NY, and IL.' },
      { title: 'Better Per-User Economics', description: 'GorillaDesk charges per route ($49-$149 for the first, then $30-$100 for each added route). Task Iguana charges per user ($7/mo) so you can scale without route-based pricing surprises.' },
    ],
    faqs: [
      { question: 'Can I migrate from GorillaDesk?', answer: 'Yes! Export your customer and job data, and our team handles the import. Most migrations complete in under 24 hours with free assistance.' },
      { question: 'Does Task Iguana support recurring services?', answer: 'Absolutely. Set up recurring jobs with custom frequencies, auto-invoicing, and automatic crew assignment via Jenny AI.' },
      { question: 'I only do pest control — is Task Iguana overkill?', answer: 'Not at all. Use only the features you need. But you get autonomous AI dispatch and labor law compliance tools — at a comparable price.' },
      { question: 'Is there a contract?', answer: 'Never. Month-to-month, cancel anytime. No termination fees.' },
    ],
  },

  'workiz': {
    slug: 'workiz',
    name: 'Workiz',
    tagline: 'Task Iguana vs Workiz',
    heroSubtitle: 'Workiz has solid dispatching — but Task Iguana includes AI automation and compliance tools at a lower, published price.',
    painPoints: [
      'Workiz no longer publishes prices — Standard is reported at about $275/mo for 5 users',
      'Genius AI tools start on the Pro plan, with AI call answering reported as a separate add-on',
      'No compliance or labor law tools',
      'No material estimator or trade-specific calculators',
      'Extra users are reported at $55-$65 each per month',
    ],
    plans: [
      { name: 'Starter', tooltime: planLabel('starter'), competitor: '~$275/mo (Standard, 5 users; reported, quote only)' },
      { name: 'Team', tooltime: planLabel('pro'), competitor: '~$325/mo (Pro, 5 users; reported)' },
      { name: 'Business', tooltime: planLabel('elite'), competitor: 'Custom quote (Ultimate)' },
      { name: 'AI Features', tooltime: 'Included (Jenny AI)', competitor: 'Pro plan and up; AI answering extra (reported)' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Business Phone / Call Answering', tooltime: `AI receptionist (Jenny Pro, ${addonPrice('jenny_pro')})`, competitor: 'Built-in VoIP', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Genius AI (Pro plan and up)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'Genius AI (Pro+); answering extra', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Available (plan varies)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Mobile app', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'Spanish mobile app', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Lead Management', tooltime: availability('leads'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
    ],
    costExamples: [
      { scenario: 'Solo Contractor', tooltime: yearlyCost('starter'), competitor: 3300 },
      { scenario: '5-Person Team', tooltime: yearlyCost('pro'), competitor: 3300 },
      { scenario: '5-Person Team + AI Tools', tooltime: yearlyCost('pro'), competitor: 3900 },
    ],
    switchReasons: [
      { title: 'AI Included, Not Add-On', description: 'Workiz puts its Genius AI tools on the Pro plan and up. Task Iguana includes Jenny AI in every plan — auto-dispatch, lead follow-up, cash flow alerts, and job costing at no additional cost.' },
      { title: 'Compliance Protection', description: 'Workiz has no labor law tools. Shield Iguana handles worker classification, break tracking, and multi-state compliance to keep you protected.' },
      { title: 'A Much Lower Starting Price', description: 'Workiz Standard is reported at about $275/mo. Task Iguana starts at $49/mo. That\'s about $2,700/year in savings from day one.' },
      { title: 'Material Estimator', description: '21 trade-specific calculators with real supplier pricing. Get instant material lists for any job — a feature Workiz simply doesn\'t have.' },
    ],
    faqs: [
      { question: 'Can I migrate from Workiz?', answer: 'Yes! Export your customer and job data from Workiz, and our team handles the import. Most migrations complete in under 48 hours with free assistance.' },
      { question: 'Does Task Iguana have a phone system?', answer: 'Yes, through Jenny Pro ($49/mo). Jenny answers calls in English and Spanish on your own number or a new one, texts back missed calls, and books jobs by SMS. It is an AI receptionist rather than a full VoIP dialer for your team like Workiz has.' },
      { question: 'Is Workiz better for larger teams?', answer: 'Task Iguana scales better economically. Extra users cost $7/mo, and Elite is unlimited users at $129/mo. Workiz extra users are reported at $55-$65 each per month.' },
      { question: 'Is there a contract?', answer: 'Never. Month-to-month, cancel anytime. No termination fees, no hidden charges.' },
    ],
  },

  'service-fusion': {
    slug: 'service-fusion',
    name: 'Service Fusion',
    tagline: 'Task Iguana vs Service Fusion',
    heroSubtitle: 'Service Fusion offers flat-rate pricing with unlimited users — but Task Iguana starts far lower and adds autonomous AI and compliance tools.',
    painPoints: [
      'Service Fusion Starter is about $245-$259/mo — no low-cost entry for small teams',
      'AI is limited to add-on call answering (ZyraTalk) and note cleanup',
      'No compliance or labor law tools',
      'Customer portal is included only on the Pro plan',
      'Add-ons (GPS tracking, and inventory on Starter) push the real cost higher',
    ],
    plans: [
      { name: 'Starter', tooltime: planLabel('starter'), competitor: '$245-$259/mo (Starter, unlimited users)' },
      { name: 'Team', tooltime: planLabel('pro'), competitor: '$382-$399/mo (Plus)' },
      { name: 'Business', tooltime: planLabel('elite'), competitor: '$627-$649/mo (Pro)' },
      { name: 'GPS Tracking', tooltime: 'Included with worker app (Pro+)', competitor: 'Paid add-on (price not published)' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Estimates / Proposals', tooltime: availability('quoting'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Unlimited Users', tooltime: 'Elite plan', competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'ZyraTalk AI answering (add-on)', tooltimeIncluded: true, competitorIncluded: 'addon' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Customer Portal', tooltime: availability('customer_portal'), competitor: 'Pro plan (add-on below)', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'Worker app', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'Spanish listed for mobile app', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
    ],
    costExamples: [
      { scenario: 'Solo Contractor', tooltime: yearlyCost('starter'), competitor: 2940 },
      { scenario: '5-Person Team', tooltime: yearlyCost('pro'), competitor: 2940 },
      { scenario: '15-Person Team', tooltime: yearlyCost('pro'), competitor: 2940 },
    ],
    switchReasons: [
      { title: 'Right-Sized Pricing', description: 'Service Fusion starts at about $245/mo or more, even for a solo contractor. Task Iguana starts at $49/mo. Why pay for unlimited users when you only have 3?' },
      { title: 'AI-Native Platform', description: 'Service Fusion\'s AI is limited to add-on call answering and note cleanup. Jenny AI auto-dispatches crews, follows up leads, manages invoicing alerts, and calculates job profitability automatically.' },
      { title: 'Compliance Built In', description: 'Service Fusion offers no labor law compliance. Shield Iguana covers worker classification, break tracking, and state-specific rules across CA, TX, FL, NY, and IL.' },
      { title: 'No Nickel-and-Diming', description: 'Service Fusion sells GPS fleet tracking as an add-on, and inventory is an add-on on its Starter plan. Task Iguana includes GPS clock-in and offline mode with the worker app on Pro and Elite at no extra per-vehicle fee.' },
    ],
    faqs: [
      { question: 'Service Fusion has unlimited users — isn\'t that better?', answer: 'Only if you have a large team. Most contractors have 3-15 workers. At roughly $245/mo or more, you\'re overpaying if you\'re a small team. Task Iguana starts at $49/mo, and Elite is unlimited users at $129/mo.' },
      { question: 'Can I migrate from Service Fusion?', answer: 'Yes! Export your customer and job data, and our team handles the import free of charge. Most migrations complete in under 48 hours.' },
      { question: 'Does Task Iguana have inventory management?', answer: 'Not yet — we don\'t track stock levels. Our Material Estimator calculates the materials and quantities you need for any job across 21 trades, so you know what to buy before you roll.' },
      { question: 'Is there a contract?', answer: 'Never. Month-to-month, cancel anytime. No termination fees, no hidden charges.' },
    ],
  },

  'fieldedge': {
    slug: 'fieldedge',
    name: 'FieldEdge',
    tagline: 'Task Iguana vs FieldEdge',
    heroSubtitle: 'FieldEdge is built for HVAC and plumbing — Task Iguana covers all trades with AI, compliance, and transparent pricing.',
    painPoints: [
      'FieldEdge hides pricing — requires a sales demo to get a quote',
      'Estimated $100-$200 per user per month, plus a setup fee',
      '12-month auto-renewing contracts reported by customers',
      'Focused on HVAC, plumbing and electrical — limited for other trades',
      'No native AI — AI call answering only through a third-party integration',
    ],
    plans: [
      { name: 'Starter', tooltime: planLabel('starter'), competitor: '~$100-$125/user/mo (estimated, hidden pricing)' },
      { name: 'Team', tooltime: planLabel('pro'), competitor: '~$100-$200/user/mo (estimated)' },
      { name: 'Business', tooltime: planLabel('elite'), competitor: 'Custom quote, plus setup fee (reported)' },
      { name: 'Pricing Transparency', tooltime: 'Published online', competitor: 'Hidden — requires demo' },
    ],
    features: [
      { name: 'Scheduling & Dispatch', tooltime: schedulingLabel(), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Invoicing & Payments', tooltime: availability('invoicing'), competitor: 'All plans', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'Flat-Rate Pricing Book', tooltime: 'Material Estimator', competitor: 'Built-in pricebook', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'QuickBooks Integration', tooltime: availability('quickbooks_sync'), competitor: 'All plans (deep sync)', tooltimeIncluded: true, competitorIncluded: true },
      { name: 'AI Smart Quoting', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Jenny AI (Autonomous Actions)', tooltime: 'All plans', competitor: 'Third-party AI answering only', tooltimeIncluded: true, competitorIncluded: 'addon' },
      { name: 'Compliance Tools (Shield)', tooltime: 'All plans (state rules on Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Blended Workforce (W-2 + 1099)', tooltime: 'All plans', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Material Estimator (21 trades)', tooltime: 'All plans', competitor: 'Pricebook only', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: '21 Trade Categories', tooltime: 'All plans', competitor: 'HVAC, plumbing, electrical', tooltimeIncluded: true, competitorIncluded: 'partial' },
      { name: 'Offline Mode (PWA)', tooltime: `Worker app (${availability('worker_app')})`, competitor: 'In development', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Bilingual (English/Spanish)', tooltime: 'All plans', competitor: 'Not listed', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Multi-State Compliance', tooltime: 'CA, TX, FL, NY, IL (Pro+)', competitor: 'Not available', tooltimeIncluded: true, competitorIncluded: false },
      { name: 'Transparent Pricing', tooltime: 'Published online', competitor: 'Hidden — requires demo', tooltimeIncluded: true, competitorIncluded: false },
    ],
    costExamples: [
      { scenario: '3-Person Team', tooltime: yearlyCost('starter'), competitor: 3600 },
      { scenario: '8-Person Team', tooltime: yearlyCost('pro'), competitor: 9600 },
      { scenario: '20-Person Team', tooltime: yearlyCost('elite'), competitor: 24000 },
    ],
    switchReasons: [
      { title: 'Transparent Pricing', description: 'FieldEdge hides pricing behind sales demos. Task Iguana publishes pricing online — $49/mo starter, $79/mo pro, $129/mo elite. No surprises, no sales calls.' },
      { title: 'AI-Native Platform', description: 'FieldEdge has no native AI — only a third-party call answering integration. Jenny AI auto-dispatches, follows up on leads, sends payment reminders, and calculates job profitability — all on autopilot.' },
      { title: 'All 21 Trades, Not Just HVAC', description: 'FieldEdge is focused on HVAC, plumbing and electrical. Task Iguana supports landscaping, electrical, painting, roofing, and 16 more trades with specialized tools.' },
      { title: 'No Contracts', description: 'FieldEdge customers report 12-month auto-renewing contracts. Task Iguana is month-to-month. Cancel anytime, no termination fees.' },
    ],
    faqs: [
      { question: 'Why does FieldEdge hide their pricing?', answer: 'Many enterprise FSM platforms hide pricing to qualify leads through sales. Task Iguana believes in transparency — our pricing is published online with no hidden fees or sales calls required.' },
      { question: 'Can I migrate from FieldEdge?', answer: 'Yes! Export your customer list and job history, and our team handles the import free of charge. Most migrations complete in under 48 hours.' },
      { question: 'I\'m an HVAC contractor — is Task Iguana good enough?', answer: 'Absolutely. We support HVAC with a specialized material estimator and recurring maintenance scheduling. Plus you get autonomous AI and compliance tools that FieldEdge doesn\'t offer.' },
      { question: 'Is there a contract?', answer: 'Never. Month-to-month, cancel anytime. No termination fees, no hidden charges.' },
    ],
  },
};

export const COMPETITORS: Record<string, CompetitorData> = Object.fromEntries(
  Object.entries(COMPETITOR_SOURCE).map(([slug, source]) => [
    slug,
    { ...source, savingsRange: savingsRange(source.costExamples) },
  ])
);

export function getCompetitor(slug: string): CompetitorData | undefined {
  return COMPETITORS[slug];
}

export function getAllCompetitorSlugs(): string[] {
  return Object.keys(COMPETITORS);
}
